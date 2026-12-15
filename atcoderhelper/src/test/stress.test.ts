import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { clearBuildCache } from '../buildCache';
import { stressTest, validateStress, StressConfig } from '../stress';

suite('Stress testing', function () {
    this.timeout(45000);
    let dir: string;
    let config: StressConfig;
    const noop = () => {};
    setup(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stress demo '));
        const copy = (name: string) => {
            const dest = path.join(dir, name);
            fs.copyFileSync(path.join(__dirname, '../../../examples/stress', name), dest);
            return dest;
        };
        config = {
            generator: copy('generator.cpp'), reference: copy('brute.cpp'),
            solution: copy('buggy.cpp'), seed: 1, count: 12
        };
    });
    teardown(() => {
        clearBuildCache();
        fs.rmSync(dir, { recursive: true, force: true });
    });

    test('finds the first counterexample, replays it and accepts the fix', async () => {
        const failure = await stressTest(config, {}, noop);
        assert.equal(failure.status, 'mismatch');
        assert.equal(failure.passed, 8);
        assert.equal(failure.seed, 9);
        assert.equal(failure.actual, '0');
        assert.ok(Number(failure.expected) < 0);
        assert.ok(failure.input?.endsWith('\n'));
        const replay = await stressTest({ ...config, seed: 9, count: 1 }, {}, noop);
        assert.equal(replay.input, failure.input);
        assert.equal(replay.expected, failure.expected);
        fs.writeFileSync(config.solution, fs.readFileSync(config.solution, 'utf8').replace('best = 0', 'best = INT_MIN'));
        assert.equal((await stressTest(config, {}, noop)).status, 'passed');
    });

    test('reports helper errors separately', async () => {
        fs.writeFileSync(config.generator, 'int main(){}');
        assert.match((await stressTest(config, {}, noop)).reason!, /Generator produced no input/);
        fs.writeFileSync(config.generator, '#include <cstdio>\nint main(){puts("1");}');
        fs.writeFileSync(config.reference, '#error bad');
        const result = await stressTest(config, {}, noop);
        assert.match(result.reason!, /Brute force.*Compilation failed/);
        assert.equal(result.expected, undefined);
    });

    test('honors stop and rejects invalid seeds, counts and duplicate files', async () => {
        const stopped = await stressTest(config, { signal: AbortSignal.abort() }, noop);
        assert.equal(stopped.status, 'cancelled');
        for (const change of [{ seed: -1 }, { count: 0 }, { seed: 2147483647 }, { reference: config.solution }]) {
            assert.throws(() => validateStress({ ...config, ...change }));
        }
    });
});
