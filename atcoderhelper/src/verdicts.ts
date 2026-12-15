import { randomUUID } from 'node:crypto';
import { normalizeTaskUrl } from './sessions';

// Keep in sync with CLICK_WINDOW_MS in web/submit_listener.js and TRACK_WINDOW_MS in
// web/verdict.js and web/tracking.js. The user has CLICK_WINDOW_MS to review the filled
// form and click Submit; the browser then follows judging for TRACK_WINDOW_MS.
export const CLICK_WINDOW_MS = 300000;
export const TRACK_WINDOW_MS = 210000;
// Covers loading My Submissions before the form is filled, and the final report.
const SLACK_MS = 30000;

export const terminal = new Set(['AC', 'WA', 'TLE', 'MLE', 'RE', 'CE', 'OLE', 'IE', 'CLE', 'PE', 'QLE', 'FAIL']);
export interface Verdict {
    status: string;
    pending: boolean;
    link: string;
    id?: string;
    time?: string;
    memory?: string;
}

interface Attempt {
    key: string;
    page: string;
    code?: string;
    timer: NodeJS.Timeout;
    verdict: Verdict;
}

// One active attempt per task. The history store handles confirmed IDs separately.
export class VerdictTracker {
    private active = new Map<string, Attempt>();
    private latest = new Map<string, Verdict>();

    constructor(private notify: (key: string, value: Verdict) => void) {}

    get(url: string) {
        return this.latest.get(normalizeTaskUrl(url));
    }

    // A result page can be opened in another tab, even after the host restarted.
    // Only reconcile a known, unresolved ID. Never replace a newer active attempt.
    reconcile(key: string, saved: Verdict | undefined, data: Record<string, unknown>) {
        if (!saved?.id || saved.id !== data.id || terminal.has(saved.status)
            || typeof data.status !== 'string' || !terminal.has(data.status)) {
            return false;
        }
        const current = this.latest.get(key);
        if (current && (current.id !== saved.id || terminal.has(current.status))) {
            return false;
        }
        for (const [token, attempt] of this.active) {
            if (attempt.key === key && attempt.verdict.id === saved.id) {
                return this.report({ ...data, token, url: key });
            }
        }
        const result = { id: saved.id, status: data.status, pending: false, link: saved.link, ...metrics(data) };
        this.latest.set(key, result);
        this.notify(key, result);
        return true;
    }

    begin(url: string, code: string) {
        const key = normalizeTaskUrl(url);
        const task = key.match(/^https:\/\/atcoder\.jp\/contests\/([\w-]+)\/tasks\/([\w-]+)$/);
        if (!task || !code.trim()) {
            throw new Error('Open an AtCoder task and add your solution first.');
        }
        if (this.latest.get(key)?.pending) {
            throw new Error('Already tracking this task.');
        }
        const token = randomUUID();
        const base = 'https://atcoder.jp/contests/' + task[1];
        const page = base + '/submit?taskScreenName=' + task[2] + '#companion-' + token;
        const verdict = { status: 'queued', pending: true, link: base + '/submissions/me' };
        this.active.set(token, {
            key, page, code, verdict,
            timer: setTimeout(() => this.stop(token, 'unclaimed'), 45000)
        });
        this.latest.set(key, verdict);
        this.notify(key, verdict);
        return { token, page };
    }

    claim(token: string, page: string) {
        const attempt = this.active.get(token);
        if (!attempt?.code || attempt.page !== page) {
            return;
        }
        const code = attempt.code;
        delete attempt.code;
        this.expireAfter(token, CLICK_WINDOW_MS + SLACK_MS);
        this.publish(token, { ...attempt.verdict, status: 'preparing' });
        return { type: 'submit', code, url: attempt.key };
    }

    report(data: Record<string, unknown>) {
        const { token, status, id } = data;
        if (typeof token !== 'string' || typeof status !== 'string') {
            return false;
        }
        const attempt = this.active.get(token);
        if (!attempt || attempt.code || data.url !== attempt.key) {
            return false;
        }
        const previous = attempt.verdict;
        if (['unknown', 'blocked', 'timeout', 'changed'].includes(status)) {
            return this.stop(token, status);
        }
        if (status === 'waiting') {
            return previous.status === 'preparing' && this.publish(token, { ...previous, status });
        }
        // Asked just before the automatic click, so Cancel tracking can still stop it.
        if (status === 'submitting') {
            return ['preparing', 'waiting', 'submitting'].includes(previous.status) && this.publish(token, { ...previous, status });
        }
        if (status === 'confirming' && !previous.id) {
            if (previous.status !== 'confirming') {
                this.expireAfter(token, TRACK_WINDOW_MS + SLACK_MS);
            }
            return this.publish(token, { ...previous, status });
        }
        if (typeof id !== 'string' || !/^\d{1,16}$/.test(id) || (previous.id && previous.id !== id)) {
            return false;
        }
        const final = terminal.has(status);
        if (!final && !/^(WJ|WR|Judging|\d{1,6} \/ \d{1,6})$/.test(status)) {
            return false;
        }
        return this.publish(token, {
            id, status, pending: !final,
            link: previous.link.replace(/\/[^/]+$/, '/' + id),
            ...metrics(data)
        });
    }

    private activeToken(url: string) {
        const key = normalizeTaskUrl(url);
        for (const [token, attempt] of this.active) {
            if (attempt.key === key) {
                return token;
            }
        }
    }

    /** True once the user could have clicked Submit on the filled form. */
    mayHaveSubmitted(url: string) {
        const token = this.activeToken(url);
        const verdict = token && this.active.get(token)!.verdict;
        return !!verdict && !['queued', 'preparing'].includes(verdict.status);
    }

    /** Stops tracking this task's attempt. Later claims and reports for its token are rejected. */
    cancel(url: string) {
        const token = this.activeToken(url);
        return !!token && this.stop(token, 'cancelled');
    }

    private expireAfter(token: string, ms: number) {
        const attempt = this.active.get(token)!;
        clearTimeout(attempt.timer);
        attempt.timer = setTimeout(() => this.stop(token, 'timeout'), ms);
    }

    stop(token: string, status: string) {
        const attempt = this.active.get(token);
        return !!attempt && this.publish(token, { ...attempt.verdict, pending: false, status });
    }

    private publish(token: string, value: Verdict) {
        const attempt = this.active.get(token)!;
        if (!value.pending) {
            clearTimeout(attempt.timer);
            this.active.delete(token);
        }
        attempt.verdict = value;
        this.latest.set(attempt.key, value);
        this.notify(attempt.key, value);
        return true;
    }

    dispose() {
        for (const attempt of this.active.values()) {
            clearTimeout(attempt.timer);
        }
        this.active.clear();
    }
}

function metrics({ time, memory }: Record<string, unknown>) {
    return {
        time: typeof time === 'string' && /^\d{1,10} ms$/.test(time) ? time : undefined,
        memory: typeof memory === 'string' && /^\d{1,12} [KM]i?B$/.test(memory) ? memory : undefined
    };
}
