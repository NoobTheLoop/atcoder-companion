// Jobs exist only in this document's memory. Never receive solution text.
const jobs = new Map();
const tracker = globalThis.loopToACVerdicts;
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
    if (![...jobs.values()].some(other => other.listKey === job.listKey)) {
        requests.delete(job.listKey);
    }
    closeWhenIdle();
}

// CSES gives us an exact result ID. Never infer it from a list of submissions.
function results(job) {
    if (job.cses) return globalThis.companionCses.results(job.id);
    const key = job.listKey;
    const cached = requests.get(key);
    if (cached && (cached.pending || Date.now() < cached.until)) return cached.promise;
    const promise = job.chef ? globalThis.companionCodechef.list(job.chef) : tracker.list(job.contest);
    // Share slow reads until they finish. Never extend freshness by the network latency.
    const request = { promise, pending: true, until: Date.now() + 3500 };
    requests.set(key, request);
    promise.then(() => { request.pending = false; }, () => {
        if (requests.get(key) === request) requests.delete(key);
    });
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
    if (!response.ok) throw new Error('Universal CPH unavailable');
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
        const rows = await results(job);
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
    const page = globalThis.companionCodeforces?.page(url);
    const chef = globalThis.companionCodechef?.page(url);
    const cses = globalThis.companionCses?.page(url);
    const pinnedCses = cses?.route === 'task' && id && url === globalThis.companionCses.origin + cses.task;
    if ((!match && !page?.task && chef?.route !== 'problems' && !pinnedCses) || !Number.isSafeInteger(before) || !Number.isSafeInteger(sent) ||
        sent > Date.now() || sent + TRACK_WINDOW_MS <= Date.now() || (id && !/^\d{1,16}$/.test(id))) {
        respond(false);
        return;
    }
    if (old?.id && !id) return respond(true);
    clearTimeout(idle);
    clearTimeout(old?.timer);
    const job = { token, url, id, status, before, sent, language: msg.language, until: sent + TRACK_WINDOW_MS,
        chef, cses, contest: chef?.contest ?? page?.contest ?? match?.[1], task: page?.task ?? new URL(url).pathname };
    job.listKey = chef || cses ? url : job.contest;
    jobs.set(token, job);
    schedule(job, 4000);
    respond(true);
});
closeWhenIdle();
