import type { Memento } from 'vscode';
import { normalizeTaskUrl, problemName } from './sessions';
import type { Verdict } from './verdicts';

export interface Submission extends Verdict {
    id: string;
    task: string;
    name: string;
    recordedAt: number;
}

const storageKey = 'atcoderhelper.submissions.v1';
const maxEntries = 200;

function makeEntry(task: string, name: string, recordedAt: number, verdict: Verdict): Submission | undefined {
    const contest = /^https:\/\/atcoder\.jp\/contests\/([\w-]+)\/tasks\/[\w-]+$/.exec(task);
    const { id, status, pending, time, memory } = verdict;
    if (!contest || typeof id !== 'string' || !/^\d{1,16}$/.test(id)
        || typeof name !== 'string' || typeof status !== 'string' || !Number.isFinite(recordedAt)) {
        return;
    }
    return {
        task, name, recordedAt, status, pending, id, time, memory,
        link: 'https://atcoder.jp/contests/' + contest[1] + '/submissions/' + id
    };
}

export class SubmissionHistory {
    private rows: Submission[] = [];
    private pending = Promise.resolve();

    constructor(private state: Pick<Memento, 'get' | 'update'>, private onError: (err: unknown) => void) {
        const saved = state.get<Submission[]>(storageKey);
        if (Array.isArray(saved)) {
            for (const row of saved.slice(0, maxEntries)) {
                if (!row) {
                    continue;
                }
                const entry = makeEntry(row.task, row.name, row.recordedAt, row);
                if (entry) {
                    // The browser handoff is transient. Never restore an active job.
                    this.rows.push(entry.pending ? { ...entry, pending: false, status: 'unknown' } : entry);
                }
            }
        }
    }

    get entries(): readonly Submission[] {
        return this.rows;
    }

    latest(url: string) {
        const task = normalizeTaskUrl(url);
        return this.rows.find(row => row.task === task);
    }

    record(url: string, title: string, verdict: Verdict) {
        if (!verdict.id) {
            return false;
        }
        const task = normalizeTaskUrl(url);
        const index = this.rows.findIndex(row => row.id === verdict.id && row.task === task);
        const previous = this.rows[index];
        const entry = makeEntry(task, previous?.name ?? problemName(task, title),
            previous?.recordedAt ?? Date.now(), verdict);
        if (!entry) {
            return false;
        }
        if (previous) {
            this.rows[index] = entry;
        } else {
            this.rows.unshift(entry);
            this.rows.length = Math.min(this.rows.length, maxEntries);
        }
        // Persist the first confirmed ID and the final state, not every progress tick.
        if (!previous || !entry.pending) {
            const snapshot = this.rows.slice();
            this.pending = this.pending.then(() => this.state.update(storageKey, snapshot)).catch(this.onError);
        }
        return true;
    }

    flush() {
        return this.pending;
    }
}
