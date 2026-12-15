import * as assert from 'node:assert/strict';
import { VerdictTracker } from '../verdicts';

const url = 'https://atcoder.jp/contests/demo/tasks/demo_a';

suite('Official verdicts', () => {
    let tracker: VerdictTracker;
    setup(() => { tracker = new VerdictTracker(() => {}); });
    teardown(() => tracker.dispose());

    test('only the opened page claims a job, once', () => {
        const { token, page } = tracker.begin(url + '?lang=en', 'hello');
        assert.throws(() => tracker.begin(url, 'second'));
        assert.equal(tracker.claim(token, page.replace('demo_a', 'demo_b')), undefined);
        assert.equal(tracker.claim(token, page)?.code, 'hello');
        assert.equal(tracker.claim(token, page), undefined);
        assert.equal(tracker.get(url)?.status, 'preparing');
    });

    test('rejects mismatched tasks, IDs and late updates after completion', () => {
        const { token, page } = tracker.begin(url, 'example');
        const row = { token, url, id: '789', status: 'WJ' };
        assert.equal(tracker.report(row), false);
        tracker.claim(token, page);
        assert.equal(tracker.report({ ...row, url: url + 'b' }), false);
        assert.ok(tracker.report(row));
        assert.ok(tracker.report({ ...row, status: '3 / 7' }));
        assert.equal(tracker.report({ ...row, status: 'AC', id: '790' }), false);
        assert.ok(tracker.report({ ...row, status: 'WA', time: '14 ms', memory: '40 KB' }));
        assert.equal(tracker.report(row), false);
        assert.deepEqual(tracker.get(url), {
            status: 'WA', id: '789', pending: false, time: '14 ms', memory: '40 KB',
            link: 'https://atcoder.jp/contests/demo/submissions/789'
        });
    });

    test('keeps simultaneous tasks separate and expires abandoned handoffs', () => {
        const a = tracker.begin(url, 'A');
        const b = tracker.begin(url + 'b', 'B');
        tracker.stop(a.token, 'unclaimed');
        assert.equal(tracker.claim(a.token, a.page), undefined);
        assert.equal(tracker.get(url)?.pending, false);
        assert.equal(tracker.claim(b.token, b.page)?.code, 'B');
        assert.ok(tracker.report({ token: b.token, url: url + 'b', id: '1', status: 'AC' }));
        assert.equal(tracker.get(url)?.status, 'unclaimed');
        assert.equal(tracker.get(url + 'b')?.status, 'AC');
    });
});
