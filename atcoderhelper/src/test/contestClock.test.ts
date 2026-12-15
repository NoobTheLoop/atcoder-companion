import * as assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { clockReading, contestId, isSchedule, practiceTimer, togglePause } from '../contestClock';

suite('Contest timer', () => {
    const start = Date.parse('2024-04-20T12:00:00Z');
    const end = start + 6000000;
    const timer = { start, end };
    test('counts down to the start, then to the deadline', () => {
        assert.equal(clockReading(timer, start - 86401000).text, '1d 00:00:01');
        assert.equal(clockReading(timer, start - 1).phase, 'upcoming');
        assert.equal(clockReading(timer, start).text, '01:40:00');
        assert.equal(clockReading(timer, start).phase, 'live');
        assert.equal(clockReading(timer, start + 3000000).progress, 0.5);
        assert.equal(clockReading(timer, end - 300001).urgent, false);
        assert.equal(clockReading(timer, end - 300000).urgent, true);
        assert.equal(clockReading(timer, end - 1).text, '00:00:01');
        assert.equal(clockReading(timer, end).phase, 'ended');
        assert.equal(clockReading(timer, end + 10000).text, '00:00:00');
    });
    test('practice pauses beyond its original end and resumes with the same time left', () => {
        const paused = togglePause(practiceTimer(1, start), start + 5000);
        assert.equal(clockReading(paused, end).phase, 'paused');
        assert.equal(clockReading(paused, end).text, '00:00:55');
        assert.equal(togglePause(paused, end).end, end + 55000);
        for (const m of [0, 1.5, 1441, NaN]) {
            assert.throws(() => practiceTimer(m));
        }
    });
    test('validates contest URLs and schedule bounds', () => {
        assert.equal(contestId('https://atcoder.jp/contests/foo-1/tasks/foo_a?lang=en'), 'foo-1');
        assert.equal(contestId('https://example.org/contests/abc350'), undefined);
        assert.ok(isSchedule(timer));
        for (const s of [null, { start, end: start }, { start, end: Infinity }, { start: '1', end }]) {
            assert.ok(!isSchedule(s));
        }
    });
    function click(pathname: string, script = '', dates: string[] = []) {
        let sent: { url: string; data: { schedule?: unknown; samples?: unknown } } | undefined;
        const source = readFileSync(join(__dirname, '../../../web/content.js'), 'utf8');
        runInNewContext(source, {
            location: { pathname, href: 'https://atcoder.jp' + pathname },
            document: {
                getElementById: () => null, querySelector: () => null,
                querySelectorAll: (q: string) => q.startsWith('script') ? [{ textContent: script }]
                    : q === '.contest-duration time' ? dates.map(textContent => ({ textContent, getAttribute: () => null })) : []
            },
            alert: () => {},
            fetch: async (url: string, init: { body: string }) => {
                sent = { url, data: JSON.parse(init.body) };
                return { ok: true, json: () => ({}) };
            }
        });
        return sent;
    }
    test('overview sends only a schedule with the correct UTC offset', () => {
        const sent = click('/contests/abc350', 'var startTime = moment("2024-04-20T21:00:00+09:00"); var endTime = moment("2024-04-20T22:40:00+09:00");');
        assert.equal(sent?.url, 'http://localhost:10043/contest');
        assert.deepEqual(sent?.data.schedule, timer);
        assert.equal(sent?.data.samples, undefined);
        assert.equal(click('/contests/abc350/tasks', '', ['2024-04-20 21:00:00', '2024-04-20 22:40:00']), undefined);
    });
    test('tasks use visible dates as fallback and still import without a schedule', () => {
        const path = '/contests/abc350/tasks/abc350_a';
        const sent = click(path, '', ['2024-04-20 21:00:00+0900', '2024-04-20 22:40:00+0900']);
        assert.equal(sent?.url, 'http://localhost:10043/');
        assert.deepEqual(sent?.data.schedule, timer);
        assert.deepEqual(click(path)?.data.samples, []);
    });
});
