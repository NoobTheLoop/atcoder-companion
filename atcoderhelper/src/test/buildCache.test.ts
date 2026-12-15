import * as assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { clearBuildCache, dependencies, replaceFile, withBuild } from '../buildCache';

suite('C++ build cache', function () {
    this.timeout(30000);
    let dir: string;
    let source: string;
    let header: string;
    const code = '#include "my header.h"\n#include <cstdio>\nint main(){std::printf("%d", VALUE);}\n';

    setup(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atcoder cache '));
        source = path.join(dir, 'ABC 488 A.cpp');
        header = path.join(dir, 'my header.h');
        fs.writeFileSync(header, '#define VALUE 1\n');
        fs.writeFileSync(source, code);
    });
    teardown(() => {
        clearBuildCache();
        fs.rmSync(dir, { recursive: true, force: true });
    });

    const run = () => withBuild(source, async (exe, cached) => ({
        cached, output: execFileSync(exe, { encoding: 'utf8' })
    }));

    test('parses escaped spaces and continuations, rejects unknown formats', () => {
        const escape = (name: string) => name.replace(/ /g, '\\ ');
        const list = 'solution: ' + escape(source) + ' \\\r\n ' + escape(header);
        assert.deepEqual(dependencies(list, source), [source, header]);
        assert.deepEqual(dependencies('unexpected format', source), []);
    });

    test('uses one compilation for concurrent runs and supports manual clearing', async () => {
        const results = await Promise.all([run(), run()]);
        assert.deepEqual(results, [{ cached: false, output: '1' }, { cached: true, output: '1' }]);
        clearBuildCache();
        assert.equal((await run()).cached, false);
    });

    test('detects same-length header edits, source edits and broken builds', async () => {
        await run();
        fs.writeFileSync(header, '#define VALUE 2\n');
        assert.deepEqual(await run(), { cached: false, output: '2' });
        fs.writeFileSync(source, code.replace('VALUE', 'VALUE + 1'));
        assert.deepEqual(await run(), { cached: false, output: '3' });
        fs.writeFileSync(source, '#error broken');
        await assert.rejects(run(), /broken/);
        fs.writeFileSync(source, code);
        assert.deepEqual(await run(), { cached: false, output: '2' });
    });

    test('rebuilds missing and modified executables', async () => {
        const exe = source.replace(/\.cpp$/, '.exe');
        await run();
        fs.unlinkSync(exe);
        assert.equal((await run()).cached, false);
        fs.appendFileSync(exe, 'changed');
        assert.deepEqual(await run(), { cached: false, output: '1' });
    });

    test('replacing an executable briefly locked by Windows (antivirus, an exiting run) is retried', async () => {
        const locked = (code: string) => Object.assign(new Error(code), { code });
        let calls = 0;
        await replaceFile('new.exe', 'old.exe', async () => {
            if (++calls < 3) { throw locked('EPERM'); }
        });
        assert.equal(calls, 3);

        calls = 0;
        await assert.rejects(replaceFile('new.exe', 'old.exe', async () => { calls++; throw locked('EBUSY'); }), /EBUSY/);
        assert.ok(calls > 3 && calls < 20, 'gives up after a bounded number of tries');

        calls = 0;
        await assert.rejects(replaceFile('new.exe', 'old.exe', async () => { calls++; throw locked('ENOENT'); }), /ENOENT/);
        assert.equal(calls, 1, 'other errors are not retried');
    });
});
