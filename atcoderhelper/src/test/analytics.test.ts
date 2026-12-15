import * as assert from 'node:assert/strict';
import { submissionReport, summarize, verdictGroup } from '../analytics';
import type { Submission } from '../history';

const now = new Date(2026, 11, 15, 13, 30).getTime();
const task = 'https://atcoder.jp/contests/abc488/tasks/abc488_a';
function row(status: string, overrides: Partial<Submission> = {}): Submission {
    return { task, recordedAt: now, id: '1', name: 'ABC 488 A', status, pending: false, link: '', ...overrides };
}

suite('Submission analytics', () => {
    test('counts repeat ACs once for solved tasks and excludes unfinished attempts from the rate', () => {
        const entries = [row('AC'), row('AC'), row('WA', { task: task + 'b' }),
            row('3 / 7', { pending: true }), row('timeout')];
        const report = submissionReport(entries, task, now);
        const all = report.workspace.all;
        assert.equal(all.total, 5);
        assert.equal(all.accepted, 2);
        assert.equal(all.judged, 3);
        assert.equal(all.rate, 66.7);
        assert.equal(all.attempted, 2);
        assert.equal(all.solved, 1);
        assert.equal(report.problem.all.rate, 100);
        assert.equal(report.problem.all.total, 4);
        assert.equal(all.activeDays, 1);
        assert.deepEqual(all.activity.at(-1), { total: 5, ac: 2 });
        assert.deepEqual(Object.fromEntries(all.breakdown), { AC: 2, WA: 1, Pending: 1, Unconfirmed: 1 });
    });

    test('keeps zero separate from missing data and compares memory units', () => {
        const stats = summarize([
            row('WA', { time: '1 ms', memory: '1 KB' }),
            row('AC', { time: '12 ms', memory: '1536 KiB' }),
            row('AC', { time: '0 ms', memory: '1 MB' }), row('AC')
        ], 0, now);
        assert.equal(stats.fastest, 0);
        assert.equal(stats.memory, '1 MB');
        assert.equal(summarize([row('WA')], 7, now).rate, 0);
        assert.equal(summarize([row('AC')], 7, now).fastest, undefined);
    });

    test('aggregates by calendar day and includes midnight at the exact cutoff', () => {
        const cutoff = new Date(2026, 11, 9).getTime();
        const entries = [row('AC', { recordedAt: cutoff }), row('WA', { recordedAt: cutoff - 1 }),
            row('TLE', { recordedAt: new Date(2026, 10, 15).getTime() }), row('AC')];
        const { week, month, all } = submissionReport(entries, task, now).workspace;
        assert.equal(week.total, 2);
        assert.equal(week.activity.length, 7);
        assert.deepEqual(week.activity[0], { total: 1, ac: 1 });
        assert.equal(month.total, 3);
        assert.equal(month.activeDays, 3);
        assert.equal(all.total, 4);
        assert.equal(all.activity.reduce((sum, bin) => sum + bin.total, 0), 3);
    });

    test('no history and pending-only histories have no estimated AC rate', () => {
        assert.equal(summarize([], 0, now).rate, null);
        assert.equal(summarize([row('WJ', { pending: true }), row('unknown')], 30, now).rate, null);
        assert.equal(verdictGroup(row('WA', { pending: true })), 'Pending');
        assert.equal(verdictGroup(row('unknown')), 'Unconfirmed');
    });
});
