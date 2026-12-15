// Jobs exist only in this document's memory. Never receive solution text.
const jobs = new Map();
const tracker = globalThis.atcoderVerdicts;
// How long judging is followed after the click. Keep in sync with src/verdicts.ts.
const TRACK_WINDOW_MS = 210000;
const requests = new Map();
let idle;

function closeWhenIdle() {
    clearTimeout(idle);
    if (!jobs.size) idle = setTimeout(() => window.close(), 15000);
}

function remove(job) {
    clearTimeout(job.timer);
    jobs.delete(job.token);
    closeWhenIdle();
}

// Share one request among simultaneous tasks in the same contest.
function results(contest) {
    const cached = requests.get(contest);
    if (cached && Date.now() < cached.until) return cached.promise;
    const promise = tracker.list(contest);
    requests.set(contest, { promise, until: Date.now() + 3500 });
    return promise;
}

function schedule(job, delay) {
    clearTimeout(job.timer);
    job.timer = setTimeout(() => poll(job), Math.max(0, Math.min(delay, job.until - Date.now())));
}

async function publish(job, status, row = {}) {
    const response = await fetch('http://localhost:10043/verdict', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: job.token, url: job.url, status,
            id: row.id, time: row.time, memory: row.memory }),
        signal: AbortSignal.timeout(6000)
    });
    if (response.status === 409) return false;
    if (!response.ok) throw new Error('Companion unavailable');
    return true;
}

async function poll(job) {
    const current = () => jobs.get(job.token) === job;
    if (!current()) return;
    try {
        if (Date.now() >= job.until || (!job.id && Date.now() - job.sent >= 30000)) {
            remove(job);
            await publish(job, job.id ? 'timeout' : 'unknown');
            return;
        }
        const rows = await results(job.contest);
        if (!current()) return; // The original tab delivered a fresher update.
        const row = tracker.select(rows, job);
        if (row && row.status !== job.status) {
            job.id = row.id;
            const accepted = await publish(job, row.status, row);
            if (!current()) return;
            if (!accepted || tracker.finals.test(row.status)) return remove(job);
            job.status = row.status;
        }
        schedule(job, 4000);
    } catch (error) {
        if (!current()) return;
        if (error.message === 'Ambiguous submission') {
            remove(job);
            await publish(job, 'unknown').catch(() => {});
        } else {
            schedule(job, 8000);
        }
    }
}

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
    if (msg.type !== 'trackVerdict' || sender.id !== chrome.runtime.id || sender.tab) return;
    const { token, url, id, status, before, sent } = msg;
    const old = jobs.get(token);
    if (msg.stop) {
        if (old) remove(old);
        respond(true);
        return;
    }
    const match = /^https:\/\/atcoder\.jp(\/contests\/[\w-]+)\/tasks\/[\w-]+$/.exec(url);
    if (!match || !Number.isSafeInteger(before) || !Number.isSafeInteger(sent) ||
        sent > Date.now() || sent + TRACK_WINDOW_MS <= Date.now() || (id && !/^\d{1,16}$/.test(id))) {
        respond(false);
        return;
    }
    if (old?.id && !id) return respond(true);
    clearTimeout(idle);
    clearTimeout(old?.timer);
    const job = { token, url, id, status, before, sent, until: sent + TRACK_WINDOW_MS,
        contest: match[1], task: new URL(url).pathname };
    jobs.set(token, job);
    schedule(job, 4000);
    respond(true);
});
closeWhenIdle();
