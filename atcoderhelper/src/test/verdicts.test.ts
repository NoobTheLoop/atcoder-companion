import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { mock } from 'node:test';
import * as verdicts from '../verdicts';
import { VerdictTracker } from '../verdicts';

const web = (file: string) => fs.readFileSync(path.join(__dirname, '../../../web', file), 'utf8');
const constant = (source: string, name: string) => Number(source.match(new RegExp('\\b' + name + ' = (\\d+)'))?.[1]);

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

    test('a form changed before the manual click is not tracked as ours', () => {
        const { token, page } = tracker.begin(url, 'example');
        tracker.claim(token, page);
        assert.ok(tracker.report({ token, url, status: 'waiting' }));
        assert.ok(tracker.report({ token, url, status: 'changed' }));
        assert.equal(tracker.get(url)?.status, 'changed');
        assert.equal(tracker.get(url)?.pending, false);
        assert.equal(tracker.report({ token, url, status: 'confirming' }), false);
    });

    test('auto-submit is confirmed before the click and refused after Cancel tracking', () => {
        const first = tracker.begin(url, 'example');
        tracker.claim(first.token, first.page);
        assert.ok(tracker.report({ token: first.token, url, status: 'waiting' }));
        assert.ok(tracker.report({ token: first.token, url, status: 'submitting' }));
        assert.equal(tracker.get(url)?.status, 'submitting');
        assert.equal(tracker.get(url)?.pending, true);
        assert.ok(tracker.report({ token: first.token, url, status: 'submitting' }), 'asked again after the form changed state');
        assert.ok(tracker.report({ token: first.token, url, status: 'confirming' }));
        assert.equal(tracker.report({ token: first.token, url, status: 'submitting' }), false, 'never after confirmation');
        tracker.stop(first.token, 'timeout');

        const second = tracker.begin(url, 'example');
        tracker.claim(second.token, second.page);
        tracker.report({ token: second.token, url, status: 'waiting' });
        assert.ok((tracker as any).cancel(url));
        assert.equal(tracker.report({ token: second.token, url, status: 'submitting' }), false);
        assert.equal(tracker.get(url)?.status, 'cancelled');
    });

    test('cancelling frees Submit and rejects late reports for that token', () => {
        const t = tracker as any;
        const first = tracker.begin(url, 'example');
        assert.equal(t.mayHaveSubmitted(url), false);
        assert.ok(t.cancel(url));
        assert.equal(tracker.get(url)?.status, 'cancelled');
        assert.equal(tracker.get(url)?.pending, false);
        assert.equal(tracker.claim(first.token, first.page), undefined, 'a tab opened late gets no code');
        assert.equal(t.cancel(url), false);

        const second = tracker.begin(url, 'example');
        tracker.claim(second.token, second.page);
        assert.equal(t.mayHaveSubmitted(url), false);
        assert.ok(tracker.report({ token: second.token, url, status: 'waiting' }));
        assert.equal(t.mayHaveSubmitted(url), true, 'the user may click Submit any time after the form is filled');
        assert.ok(tracker.report({ token: second.token, url, status: 'confirming' }));
        assert.ok(t.cancel(url));
        for (const status of ['confirming', 'WJ', 'AC', 'blocked']) {
            assert.equal(tracker.report({ token: second.token, url, status, id: '5' }), false, status);
        }
        assert.equal(tracker.get(url)?.status, 'cancelled');
        assert.doesNotThrow(() => tracker.begin(url, 'example'));
    });

    suite('deadlines', () => {
        setup(() => mock.timers.enable({ apis: ['setTimeout'] }));
        teardown(() => mock.timers.reset());

        test('allows at least 5 minutes for the manual click, then the full tracking window', () => {
            const { token, page } = tracker.begin(url, 'example');
            tracker.claim(token, page);
            tracker.report({ token, url, status: 'waiting' });
            mock.timers.tick(5 * 60000);
            assert.equal(tracker.get(url)?.pending, true, 'still waiting for the click after 5 minutes');
            assert.ok(tracker.report({ token, url, status: 'confirming' }));
            mock.timers.tick(210000);
            assert.equal(tracker.get(url)?.pending, true, 'the browser follows judging for 210 s after the click');
            mock.timers.tick(60000);
            assert.equal(tracker.get(url)?.status, 'timeout');
        });
    });

    test('browser and extension deadlines agree', () => {
        const { CLICK_WINDOW_MS, TRACK_WINDOW_MS } = verdicts as any;
        assert.ok(CLICK_WINDOW_MS >= 5 * 60000);
        assert.equal(constant(web('submit_listener.js'), 'CLICK_WINDOW_MS'), CLICK_WINDOW_MS);
        for (const file of ['verdict.js', 'tracking.js']) {
            assert.equal(constant(web(file), 'TRACK_WINDOW_MS'), TRACK_WINDOW_MS, file);
        }
        for (const file of ['submit_listener.js', 'verdict.js', 'tracking.js']) {
            // Deadlines appear only in their named definitions, e.g. `TRACK_WINDOW_MS = 210000`.
            assert.doesNotMatch(web(file), /[^=] (60000|65000|210000|300000)\b/, file);
        }
    });
});
