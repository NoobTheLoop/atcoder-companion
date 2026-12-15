import * as assert from 'node:assert/strict';
import { SubmissionHistory } from '../history';
import { VerdictTracker } from '../verdicts';

const a = 'https://atcoder.jp/contests/abc488/tasks/abc488_a';
const b = 'https://atcoder.jp/contests/abc488/tasks/abc488_b';
const result = { status: 'AC', id: '321', pending: false, link: '' };

function storage() {
    let json = 'null';
    return {
        get: () => JSON.parse(json),
        update: async (_key: string, records: unknown) => { json = JSON.stringify(records); }
    };
}
const fail = (err: unknown) => { throw err; };

suite('Submission history', () => {
    test('a new detail tab finalizes the same ID and stops stale updates', async () => {
        const db = storage();
        const history = new SubmissionHistory(db, fail);
        const tracker = new VerdictTracker((key, verdict) => history.record(key, 'A', verdict));
        try {
            const { token, page } = tracker.begin(a, 'source');
            tracker.claim(token, page);
            const wj = { token, url: a, status: 'WJ', id: result.id };
            tracker.report(wj);
            assert.equal(tracker.reconcile(a, history.latest(a), { ...result, id: '999' }), false);
            assert.equal(tracker.reconcile(a, history.latest(a), wj), false);
            assert.ok(tracker.reconcile(a, history.latest(a), { ...result, time: '1 ms' }));
            assert.equal(tracker.report(wj), false);
            assert.equal(tracker.get(a)?.pending, false);
            assert.equal(history.entries.length, 1);
            assert.equal(tracker.reconcile(a, history.latest(a), { ...result, status: 'WA' }), false);
            await history.flush();
            assert.equal(new SubmissionHistory(db, fail).latest(a)?.status, 'AC');
        } finally {
            tracker.dispose();
        }
    });

    test('recovers an interrupted ID after restart without overwriting a newer attempt', async () => {
        const db = storage();
        const history = new SubmissionHistory(db, fail);
        history.record(a, 'A', { ...result, status: 'WJ', pending: true });
        await history.flush();
        const restored = new SubmissionHistory(db, fail);
        const tracker = new VerdictTracker((key, verdict) => restored.record(key, 'A', verdict));
        try {
            assert.equal(tracker.reconcile(b, restored.latest(b), result), false);
            const saved = restored.latest(a);
            assert.ok(tracker.reconcile(a, saved, result));
            assert.equal(restored.latest(a)?.status, 'AC');
            tracker.begin(a, 'new source');
            assert.equal(tracker.reconcile(a, saved, result), false);
            assert.equal(tracker.get(a)?.status, 'queued');
        } finally {
            tracker.dispose();
        }
    });

    test('records confirmed IDs only and updates a single row through judging', async () => {
        const db = storage();
        const history = new SubmissionHistory(db, fail);
        const tracker = new VerdictTracker((key, verdict) => history.record(key, 'A - Demo', verdict));
        try {
            const { token, page } = tracker.begin(a, 'source text');
            tracker.claim(token, page);
            tracker.report({ token, url: a, status: 'confirming' });
            assert.equal(history.entries.length, 0);
            for (const status of ['WJ', '3 / 7', 'AC']) {
                assert.ok(tracker.report({ token, url: a, status, id: '123', time: '8 ms', memory: '256 KB' }));
                assert.equal(history.entries.length, 1);
                assert.equal(history.latest(a)?.status, status);
            }
            await history.flush();
            const restored = new SubmissionHistory(db, fail);
            assert.deepEqual(restored.entries, history.entries);
            const row = restored.latest(a + '?lang=ja')!;
            assert.equal(row.link, 'https://atcoder.jp/contests/abc488/submissions/123');
            assert.equal(row.name, 'ABC 488 A');
            assert.equal(row.memory, '256 KB');
            assert.equal(row.time, '8 ms');
            assert.ok(!JSON.stringify(db.get()).includes(token));
            assert.ok(!JSON.stringify(db.get()).includes('source text'));
        } finally {
            tracker.dispose();
        }
    });

    test('orders by first confirmation and separates tasks and workspaces', async () => {
        const db = storage();
        const history = new SubmissionHistory(db, fail);
        history.record(a, 'A', { ...result, status: 'WJ', pending: true });
        history.record(b, 'B', { ...result, id: '322' });
        history.record(a, 'A', result);
        history.record(a, 'A', { ...result, status: 'WA', id: '323' });
        await history.flush();
        const restored = new SubmissionHistory(db, fail);
        assert.deepEqual(restored.entries.map(row => row.id), ['323', '322', '321']);
        assert.equal(restored.latest(a)?.status, 'WA');
        assert.equal(restored.latest(b)?.status, 'AC');
        assert.equal(new SubmissionHistory(storage(), fail).entries.length, 0);
    });

    test('interrupted jobs reopen as unconfirmed without locking Submit', async () => {
        const db = storage();
        const history = new SubmissionHistory(db, fail);
        history.record(a, 'A', { ...result, status: 'WJ', pending: true });
        await history.flush();
        const row = new SubmissionHistory(db, fail).latest(a);
        assert.equal(row?.status, 'unknown');
        assert.equal(row?.pending, false);
        assert.equal(row?.id, '321');
    });

    test('bounds history and ignores handoffs without a confirmed ID', async () => {
        const db = storage();
        const history = new SubmissionHistory(db, fail);
        assert.equal(history.record(a, 'A', { ...result, status: 'blocked', id: undefined }), false);
        for (let i = 1; i <= 201; i++) {
            history.record(a, 'A', { ...result, id: String(i) });
        }
        await history.flush();
        const restored = new SubmissionHistory(db, fail);
        assert.equal(restored.entries.length, 200);
        assert.equal(restored.entries[199].id, '2');
    });
});
