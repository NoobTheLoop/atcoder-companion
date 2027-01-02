import * as assert from 'node:assert/strict';
import { resolveLimit } from '../timeLimit';
import { taskInfo } from '../platform';
import { problemName, SessionStore } from '../sessions';

const url = 'https://atcoder.jp/contests/demo/tasks/demo_a';
const original = [{ input: '1', output: '2' }];
const custom = [{ input: '3\n', output: '4\n' }];

function fail(error: unknown) { throw error; }

function workspace() {
    const data = new Map<string, string>();
    return {
        get(key: string, fallback?: unknown) {
            const item = data.get(key);
            return item ? JSON.parse(item) : fallback;
        },
        async update(key: string, value: unknown) {
            data.set(key, JSON.stringify(value));
        }
    };
}

suite('Contest problem names', () => {
    test('Gym archive imports reuse the direct solution and Gym submission links', () => {
        const archive = 'https://codeforces.com/problemset/gymProblem/742725/h/?locale=en#examples';
        const gym = 'https://codeforces.com/gym/742725';
        const task = taskInfo(archive);
        assert.equal(task?.url, gym + '/problem/H');
        assert.equal(task?.submit, gym + '/submit');
        assert.equal(task?.mine, gym + '/my');
        assert.equal(task?.detail('123'), gym + '/submission/123');
        const store = new SessionStore(workspace(), fail);
        const name = problemName(archive, 'H. The FIB Mole');
        assert.equal(name, 'CF Gym 742725 H');
        store.open(archive, 'H. The FIB Mole', name + '.cpp', original);
        assert.equal(store.get(gym + '/problem/H')?.filename, 'CF Gym 742725 H.cpp');
        assert.equal(store.get('https://codeforces.com/contest/742725/problem/H'), undefined);
    });

    test('Codeforces aliases share a file while Gym and group problems stay separate', () => {
        const contest = 'https://codeforces.com/contest/1234/problem/A1';
        const archive = 'https://codeforces.com/problemset/problem/1234/a1/?locale=en';
        const store = new SessionStore(workspace(), fail);
        const name = problemName(archive, 'A1. Title');
        assert.equal(name, 'CF 1234 A1');
        store.open(archive, 'A1. Title', name + '.cpp', original);
        assert.equal(store.get(contest)?.filename, 'CF 1234 A1.cpp');
        assert.equal(problemName('https://codeforces.com/gym/1234/problem/A1', ''), 'CF Gym 1234 A1');
        assert.equal(problemName('https://codeforces.com/group/G1/contest/1234/problem/A1', ''), 'CF Group 1234 A1');
    });
    for (const [contest, task, title, expected] of [
        ['abc534', 'abc534_a', 'A - Example', 'ABC 534 A'],
        ['arc001', 'arc001_1', 'A - Example', 'ARC 001 A'],
        ['agc042', 'agc042_f', 'F - Example', 'AGC 042 F'],
        ['ahc029', 'ahc029_a', 'A - Example', 'AHC 029 A'],
        ['abc250', 'abc250_h', 'Ex - Example', 'ABC 250 Ex'],
        ['typical90', 'typical90_a', '001 - Example', 'TYPICAL 90 001'],
        ['abc042', 'arc058_a', 'C - Example', 'ABC 042 C'],
        ['zone2021', 'zone2021_b', 'problem', 'ZONE 2021 B'],
        ['toyota2023summer-final', 'toyota_a', 'A1 - Example', 'TOYOTA 2023 SUMMER FINAL A1']
    ]) {
        test(expected, () => {
            const taskUrl = 'https://atcoder.jp/contests/' + contest + '/tasks/' + task + '/?lang=en';
            const name = problemName(taskUrl, title);
            assert.equal(name, expected);
            const store = new SessionStore(workspace(), fail);
            assert.equal(store.filenameFor(taskUrl, name), expected + '.cpp');
        });
    }
});

suite('Workspace sessions', () => {
    test('file lookups follow edits, renames and new ambiguous links', async () => {
        const store = new SessionStore(workspace(), fail);
        store.open(url, 'A', 'A.cpp', original);
        assert.equal(store.selectFile('root', 'root/A.cpp')?.samples, original);
        store.updateSamples(url, custom);
        assert.equal(store.selectFile('root', 'root/A.cpp')?.samples, custom);
        store.renameFile(url, 'A2.cpp');
        assert.equal(store.selectFile('root', 'root/A.cpp'), undefined);
        assert.equal(store.selectFile('root', 'root/A2.cpp')?.samples, custom);
        store.open(url + 'b', 'B', 'A2.cpp', original);
        assert.equal(store.selectFile('root', 'root/A2.cpp'), undefined);
        await store.flush();
    });

    test('queues only the latest snapshot behind a slow workspace write', async () => {
        const state = workspace();
        let release!: () => void;
        const first = new Promise<void>(resolve => { release = resolve; });
        let writes = 0;
        const store = new SessionStore({ ...state, async update(key, value) {
            if (++writes === 1) { await first; }
            await state.update(key, value);
        } }, fail);
        store.open(url, 'A', 'A.cpp', original);
        await Promise.resolve();
        for (let i = 1; i <= 20; i++) {
            store.updateLimit(url, 500 + i);
        }
        store.updateSamples(url, custom);
        release();
        await store.flush();
        assert.equal(writes, 2);
        const restored = new SessionStore(state, fail);
        assert.equal(restored.current?.timeLimitMs, 520);
        assert.deepEqual(restored.current?.samples, custom);
    });

    test('restores C++ and Python files, cases and limits independently for the same task', async () => {
        const state = workspace();
        const store = new SessionStore(state, fail);
        store.open(url, 'A', 'A.cpp', original);
        store.updateLimit(url, 500);
        assert.equal(store.filenameFor(url, 'A', 'python'), 'A.py');
        store.open(url, 'A', 'A.py', original);
        store.updateSamples(url, custom, 'python');
        store.updateLimit(url, 1500, 'python');
        assert.equal(store.filenameFor(url + 'b', 'A', 'python'), 'A_2.py');
        await store.flush();
        const restored = new SessionStore(state, fail);
        assert.equal(restored.current?.filename, 'A.py');
        assert.deepEqual(restored.current?.samples, custom);
        assert.equal(restored.selectFile('root', 'root/A.cpp')?.timeLimitMs, 500);
        assert.deepEqual(restored.current?.samples, original);
        assert.equal(restored.selectFile('root', 'root/A.py')?.timeLimitMs, 1500);
        assert.deepEqual(restored.resetSamples(url, 'python')?.samples, original);
        await restored.flush();
    });

    test('validates time limits and falls back to configuration or 2 seconds', () => {
        assert.equal(resolveLimit(750, 5000), 750);
        for (const bad of [0, -1, 1.2, NaN, Infinity, 600001, '2000', undefined]) {
            assert.equal(resolveLimit(bad, 5000), 5000);
            assert.equal(resolveLimit(bad, bad), 2000);
        }
    });

    test('a user override beats the imported limit, which beats the configured default', () => {
        assert.equal(resolveLimit(750, 3000, 5000), 750);
        assert.equal(resolveLimit(undefined, 3000, 5000), 3000);
        assert.equal(resolveLimit(undefined, undefined, 5000), 5000);
        assert.equal(resolveLimit(0, 'x', 5000), 5000);
        assert.equal(resolveLimit(undefined, undefined, undefined), 2000);
    });

    test('keeps the imported time limit apart from the override', async () => {
        const state = workspace();
        const store = new SessionStore(state, fail);
        assert.equal(store.open(url, 'A', 'A.cpp', original, 3000).importedTimeLimitMs, 3000);
        store.updateLimit(url, 750);
        assert.equal(store.open(url, 'A', 'A.cpp', original).importedTimeLimitMs, 3000, 'kept when a reimport finds none');
        const session = store.open(url, 'A', 'A.cpp', original, 2500);
        assert.equal(session.importedTimeLimitMs, 2500);
        assert.equal(session.timeLimitMs, 750);
        await store.flush();
        assert.equal(new SessionStore(state, fail).current?.importedTimeLimitMs, 2500);
        assert.equal(store.open(url + 'b', 'B', 'B.cpp', original, 0).importedTimeLimitMs, undefined, 'invalid limits are ignored');
        await store.flush();
    });

    test('overrides survive reopening and reset independently of other tasks', async () => {
        const state = workspace();
        const store = new SessionStore(state, fail);
        store.open(url, 'A', 'A.cpp', original);
        store.updateLimit(url, 750);
        store.updateSamples(url, custom);
        store.open(url + 'b', 'B', 'B.cpp', original);
        assert.equal(store.current?.timeLimitMs, undefined);
        await store.flush();
        const restored = new SessionStore(state, fail);
        assert.equal(restored.open(url + '?lang=en', 'A', 'A.cpp', original).timeLimitMs, 750);
        restored.updateLimit(url, undefined);
        await restored.flush();
        assert.equal(new SessionStore(state, fail).current?.timeLimitMs, undefined);
        assert.deepEqual(restored.current?.samples, custom);
    });

    test('selects by full path and remembers the last linked tab', async () => {
        const state = workspace();
        const store = new SessionStore(state, fail);
        store.open(url, 'A', 'A.cpp', original);
        store.open(url + 'b', 'B', 'B.cpp', custom);
        assert.equal(store.selectFile('root', 'root/sub/A.cpp'), undefined);
        assert.equal(store.selectFile('root', 'other/A.cpp'), undefined);
        assert.deepEqual(store.selectFile('root', 'root/A.cpp')?.samples, original);
        store.updateSamples(url, []);
        assert.deepEqual(store.selectFile('root', 'root/B.cpp')?.samples, custom);
        assert.deepEqual(store.selectFile('root', 'root/A.cpp')?.samples, []);
        await store.flush();
        assert.equal(new SessionStore(state, fail).current?.title, 'A');
    });

    test('separates identical titles and declines ambiguous legacy links', async () => {
        const store = new SessionStore(workspace(), fail);
        store.open(url, 'A', 'A.cpp', original);
        assert.equal(store.filenameFor(url + 'b', 'A'), 'A_2.cpp');
        assert.equal(store.filenameFor(url, 'Translated'), 'A.cpp');
        store.open(url + 'b', 'A', 'A.cpp', custom);
        assert.equal(store.selectFile('root', 'root/A.cpp'), undefined);
        await store.flush();
    });

    test('flushes the last edit and restores filename across language changes', async () => {
        const state = workspace();
        const store = new SessionStore(state, fail);
        store.open(url + '?lang=en', 'A', 'A.cpp', original);
        store.updateSamples(url, custom);
        await store.flush();
        const restored = new SessionStore(state, fail);
        assert.deepEqual(restored.current?.samples, custom);
        const session = restored.open(url + '/?lang=ja#sample', 'Other', 'Other.cpp', original);
        assert.equal(session.filename, 'A.cpp');
        assert.deepEqual(session.samples, custom);
        await restored.flush();
    });

    test('preserves deletions, active task and workspace isolation', async () => {
        const state = workspace();
        const store = new SessionStore(state, fail);
        store.open(url, 'A', 'A.cpp', original);
        store.updateSamples(url, []);
        store.open(url + 'b', 'B', 'B.cpp', custom);
        await store.flush();
        const restored = new SessionStore(state, fail);
        assert.equal(restored.current?.title, 'B');
        assert.deepEqual(restored.get(url)?.samples, []);
        assert.deepEqual(restored.open(url, 'A', 'A.cpp', original).samples, []);
        assert.equal(new SessionStore(workspace(), fail).current, undefined);
        await restored.flush();
    });

    test('reimport refreshes samples the user has not edited', async () => {
        const state = workspace();
        const store = new SessionStore(state, fail);
        store.open(url, 'A', 'A.cpp', original);
        assert.deepEqual(store.open(url, 'A', 'A.cpp', custom).samples, custom);
        // Editing back to the imported cases counts as unedited.
        store.updateSamples(url, original);
        store.updateSamples(url, custom);
        assert.deepEqual(store.open(url, 'A', 'A.cpp', original).samples, original);
        await store.flush();
    });

    test('a first import without samples is filled on reimport, but deleting every case is kept', async () => {
        const store = new SessionStore(workspace(), fail);
        store.open(url, 'A', 'A.cpp', []);
        assert.deepEqual(store.open(url, 'A', 'A.cpp', original).samples, original);
        store.updateSamples(url, []);
        assert.deepEqual(store.open(url, 'A', 'A.cpp', original).samples, []);
        await store.flush();
    });

    test('edits survive reimport and reset restores the latest import', async () => {
        const state = workspace();
        const store = new SessionStore(state, fail);
        const newer = [{ input: '5', output: '6' }];
        store.open(url, 'A', 'A.cpp', original);
        store.updateSamples(url, custom);
        assert.deepEqual(store.open(url, 'A', 'A.cpp', newer).samples, custom);
        await store.flush();
        const restored = new SessionStore(state, fail);
        assert.deepEqual(restored.resetSamples(url)?.samples, newer);
        await restored.flush();
        assert.deepEqual(new SessionStore(state, fail).get(url)?.samples, newer);
        assert.equal(restored.resetSamples(url + 'b'), undefined);
    });

    test('sessions saved by earlier versions keep loading', async () => {
        for (const [samples, expected] of [[custom, custom], [[], original]]) {
            const state = workspace();
            await state.update('looptoac.sessions.v1', {
                active: url, problems: [{ url, title: 'A', filename: 'A.cpp', samples }]
            });
            const store = new SessionStore(state, fail);
            assert.deepEqual(store.current?.samples, samples);
            assert.equal(store.resetSamples(url), undefined, 'nothing imported to reset to yet');
            // Without a record of the import, only an empty list is refreshed.
            assert.deepEqual(store.open(url, 'A', 'A.cpp', original).samples, expected);
            assert.deepEqual(store.resetSamples(url)?.samples, original);
            await store.flush();
        }
    });

    test('coalesces typing and saves without waiting for shutdown', async () => {
        const state = workspace();
        const store = new SessionStore(state, fail);
        store.open(url, 'A', 'A.cpp', original);
        store.updateSamples(url, []);
        store.updateSamples(url, custom);
        await new Promise(resolve => setTimeout(resolve, 350));
        assert.deepEqual(new SessionStore(state, fail).current?.samples, custom);
    });
});
