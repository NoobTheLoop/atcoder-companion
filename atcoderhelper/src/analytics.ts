import type { Submission } from './history';
import { terminal } from './verdicts';

const dayMs = 86400000;

// Convert local calendar dates into consecutive integers, including across DST.
function dayIndex(time: number) {
    const date = new Date(time);
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / dayMs;
}

export function verdictGroup(row: Submission) {
    return row.pending ? 'Pending' : terminal.has(row.status) ? row.status : 'Unconfirmed';
}

export function summarize(rows: readonly Submission[], days: 0 | 7 | 30, now: number) {
    const today = dayIndex(now);
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - days + 1);
    const from = days ? start.getTime() : 0;
    const activity = Array.from({ length: days || 30 }, () => ({ total: 0, ac: 0 }));
    const problems = new Set<string>();
    const solved = new Set<string>();
    const activeDays = new Set<number>();
    const counts = new Map<string, number>();
    let judged = 0;
    let total = 0;
    let fastest: number | undefined;
    let smallest = Infinity;
    let memory: string | undefined;
    for (const row of rows) {
        if (row.recordedAt < from || row.recordedAt > now) {
            continue;
        }
        total++;
        const day = dayIndex(row.recordedAt);
        const bin = activity[activity.length - 1 - (today - day)];
        if (bin) {
            bin.total++;
        }
        activeDays.add(day);
        problems.add(row.task);
        const status = verdictGroup(row);
        counts.set(status, (counts.get(status) ?? 0) + 1);
        if (terminal.has(status)) {
            judged++;
        }
        if (status !== 'AC') {
            continue;
        }
        if (bin) {
            bin.ac++;
        }
        solved.add(row.task);
        const time = /^(\d+) ms$/.exec(row.time ?? '');
        if (time) {
            fastest = Math.min(fastest ?? Infinity, Number(time[1]));
        }
        const size = /^(\d+) ([KM])i?B$/.exec(row.memory ?? '');
        if (size) {
            const kib = Number(size[1]) * (size[2] === 'M' ? 1024 : 1);
            if (kib < smallest) {
                smallest = kib;
                memory = row.memory;
            }
        }
    }
    const accepted = counts.get('AC') ?? 0;
    const breakdown = [...counts].sort(([a, x], [b, y]) =>
        a === 'AC' ? -1 : b === 'AC' ? 1 : y - x || a.localeCompare(b));
    return {
        from, now, total, accepted, judged, breakdown, activity, fastest, memory,
        rate: judged ? Math.round(accepted * 1000 / judged) / 10 : null,
        solved: solved.size, attempted: problems.size, activeDays: activeDays.size
    };
}

export function submissionReport(entries: readonly Submission[], task: string, now = Date.now()) {
    const windows = (rows: readonly Submission[]) => ({
        all: summarize(rows, 0, now), week: summarize(rows, 7, now), month: summarize(rows, 30, now)
    });
    return { workspace: windows(entries), problem: windows(entries.filter(row => row.task === task)) };
}
