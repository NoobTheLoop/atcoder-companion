import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { clearBuildCache } from '../buildCache';
import { compilerArgs, CompilerSettings } from '../compiler';
import { runCpp } from '../runner';
import { stressTest } from '../stress';

suite('Compiler configuration', function () {
    this.timeout(30000);
    let dir: string;
    let source: string;
    setup(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compiler options '));
        source = path.join(dir, 'A.cpp');
        fs.writeFileSync(source, [
            '#include <cstdio>',
            '#ifndef VALUE',
            '#define VALUE 1',
            '#endif',
            'int main(){ int unused;',
            '#ifdef LOCAL',
            'std::printf("debug ");',
            '#elif defined(NDEBUG)',
            'std::printf("release ");',
            '#endif',
            'std::printf("%ld %d", __cplusplus, VALUE); }'
        ].join('\n'));
    });
    teardown(() => {
        clearBuildCache();
        fs.rmSync(dir, { recursive: true, force: true });
    });
    const run = (compiler: CompilerSettings = {}): Promise<any> => runCpp(dir, '', source, { compiler });

    test('defaults to O2 and offers GNU standards, matching the settings', async () => {
        const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../../package.json'), 'utf8'));
        const props = manifest.contributes.configuration.properties;
        assert.equal(props['atcoderhelper.onlineJudge'].default, false);
        assert.equal(props['atcoderhelper.optimization'].default, 'O2');
        assert.match(props['atcoderhelper.optimization'].description, /default/i);
        assert.deepEqual(props['atcoderhelper.cppStandard'].enum,
            ['c++17', 'c++20', 'c++23', 'gnu++17', 'gnu++20', 'gnu++23']);
        for (const cppStandard of props['atcoderhelper.cppStandard'].enum) {
            assert.equal(compilerArgs({ cppStandard })[0], '-std=' + cppStandard);
        }
        for (const optimization of props['atcoderhelper.optimization'].enum) {
            assert.equal(compilerArgs({ optimization })[1], '-' + optimization);
        }
        assert.equal(compilerArgs({ optimization: props['atcoderhelper.optimization'].default })[1], compilerArgs()[1]);
        assert.match((await run({ cppStandard: 'gnu++17' })).output, /^20\d{4} 1$/);
    });

    test('maps presets and keeps arguments separate', () => {
        assert.deepEqual(compilerArgs().slice(0, 2), ['-std=c++17', '-O2']);
        assert.deepEqual(compilerArgs({ buildPreset: 'Debug' }).slice(1, 4), ['-O0', '-g', '-DLOCAL']);
        assert.deepEqual(compilerArgs({ buildPreset: 'Release' }).slice(1, 3), ['-O2', '-DNDEBUG']);
        assert.deepEqual(compilerArgs({ optimization: 'O3', compilerFlags: ['-I', dir] }).slice(1, 4), ['-O3', '-I', dir]);
        // Documented for deep recursion with MinGW: one item, passed through unchanged.
        assert.equal(compilerArgs({ compilerFlags: ['-Wl,--stack,268435456'] })[2], '-Wl,--stack,268435456');
        for (const flag of ['-o', '-c', '-M', '-E', '-std=c++17', '-O2', '@options', '-I']) {
            assert.throws(() => compilerArgs({ compilerFlags: [flag] }));
        }
    });

    test('switches standards, macros, optimization and presets without stale cache hits', async () => {
        const first = await run();
        assert.equal(first.output, '201703 1');
        assert.equal((await run()).cached, true);
        const debug = await run({ buildPreset: 'Debug', cppStandard: 'c++20' });
        assert.equal(debug.output, 'debug 202002 1');
        assert.equal(debug.cached, false);
        const release = await run({ buildPreset: 'Release' });
        assert.equal(release.output, 'release 201703 1');
        const custom = { optimization: 'O3', compilerFlags: ['-DVALUE=44'] };
        assert.equal((await run(custom)).output, '201703 44');
        assert.equal((await run(custom)).cached, true);
        assert.equal((await run({ ...custom, optimization: 'O2' })).cached, false);
        assert.equal((await run({ optimization: 'O2', compilerFlags: ['-DVALUE=45'] })).output, '201703 45');
    });

    test('Online Judge switches macro branches and caches only matching builds', async () => {
        fs.writeFileSync(source, [
            '#include <cstdio>',
            'int main() {',
            '#ifdef LOCAL',
            'printf("local ");',
            '#endif',
            '#ifndef ONLINE_JUDGE',
            'puts("debug");',
            '#else',
            'puts("judge");',
            '#endif',
            '}'
        ].join('\n'));
        const normal = { buildPreset: 'Debug', compilerFlags: ['-UONLINE_JUDGE'] };
        const judge = { ...normal, onlineJudge: true };
        assert.equal((await run(normal)).output, 'local debug');
        const enabled = await run(judge);
        assert.equal(enabled.cached, false);
        assert.equal(enabled.output, 'judge');
        assert.equal((await run(judge)).cached, true);
        const restored = await run(normal);
        assert.equal(restored.cached, false);
        assert.equal(restored.output, 'local debug');
    });

    test('reports warnings and refuses to run stale output after compiler errors', async () => {
        let warnings = '';
        const result = await run({ compilerFlags: ['-Wall', '-Wextra'], diagnostics: (_, text) => { warnings += text; } });
        assert.equal(result.success, true);
        assert.match(warnings, /unused/);
        assert.equal((await run({ compilerPath: path.join(dir, 'missing') })).type, 'compile');
        assert.equal((await run({ compilerFlags: ['-fno-such-flag-123'] })).type, 'compile');
        assert.equal((await run({ compilerFlags: ['-dumpversion'] })).type, 'compile');
        assert.equal((await run()).cached, false);
        assert.ok(!fs.readdirSync(dir).some(file => file.startsWith('.atcoder-')));
    });

    test('passes flags to every stress program', async () => {
        const generator = path.join(dir, 'generator.cpp');
        const reference = path.join(dir, 'brute.cpp');
        for (const file of [source, generator, reference]) {
            fs.writeFileSync(file, '#include <cstdio>\nint main(){printf("%d", VALUE);}\n');
        }
        const result = await stressTest({ generator, reference, solution: source, count: 2, seed: 1 },
            { compiler: { compilerFlags: ['-DVALUE=15'] } }, () => {});
        assert.equal(result.status, 'passed');
    });

    test('Online Judge affects only the solution during stress tests', async () => {
        const generator = path.join(dir, 'generator.cpp');
        const reference = path.join(dir, 'brute.cpp');
        const program = '#include <cstdio>\nint main(){puts("42");}';
        for (const file of [generator, reference]) {
            fs.writeFileSync(file, '#if defined(ONLINE_JUDGE) || !defined(LOCAL)\n#error helper flags\n#endif\n' + program);
        }
        fs.writeFileSync(source, '#if !defined(ONLINE_JUDGE) || defined(LOCAL)\n#error solution flags\n#endif\n' + program);
        const result = await stressTest({ generator, reference, solution: source, count: 1, seed: 1 },
            { compiler: { onlineJudge: true, compilerFlags: ['-DLOCAL'] } }, () => {});
        assert.equal(result.status, 'passed', result.debug);
    });
});
