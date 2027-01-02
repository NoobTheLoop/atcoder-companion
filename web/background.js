importScripts('codeforces.js');
importScripts('codechef.js');
importScripts('cses.js');
importScripts('codechef_editor.js');
const cf = globalThis.companionCodeforces;
const chef = globalThis.companionCodechef;
const cses = globalThis.companionCses;
// The worker owns this value. Never accept a version or download URL from a page.
const bridgeHeaders = {
    'Content-Type': 'application/json',
    'X-LoopToAC-Browser-Version': chrome.runtime.getManifest().version
};

// MV3 workers have no DOM and can be suspended. Keep bounded polling and
// DOMParser in an extension document independent of the originating tab.
let creating;
async function forwardTracking(message) {
    if (!chrome.offscreen || !chrome.runtime.getContexts) return false;
    const path = 'tracking.html';
    const contexts = await chrome.runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT'], documentUrls: [chrome.runtime.getURL(path)]
    });
    if (!contexts.length) {
        if (message.stop) return false;
        creating ??= chrome.offscreen.createDocument({
            url: path, reasons: ['DOM_PARSER'],
            justification: 'Read AtCoder, Codeforces, CodeChef and CSES results while submitted solutions are being judged.'
        }).finally(() => { creating = undefined; });
        await creating;
    }
    return await chrome.runtime.sendMessage({ type: 'trackVerdict', ...message }) === true;
}

async function relayVerdict(base, message) {
    const { url, token, id, status, sent, before, language } = message;
    const res = await fetch(base + 'verdict', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(message), signal: AbortSignal.timeout(6000)
    });
    if (!res.ok) return res.status === 409 ? 'expired' : 'offline';
    if (status === 'waiting' || status === 'submitting') return 'ok';
    const pending = status === 'confirming' || /^(WJ|WR|Judging|Pretests passed|Testing on test \d+|\d+ \/ \d+)$/.test(status);
    const active = await forwardTracking({ token, url, id, status, sent, before, language, stop: !pending })
        .catch(() => false);
    return active && pending ? 'tracking' : 'ok';
}

// Imports reach VS Code only through this worker, so the local server can accept
// nothing but this extension's origin. Endpoints are fixed and the task URL comes
// from the sending tab, not from the message.
async function sendToVSCode(base, endpoint, body) {
    try {
        const res = await fetch(base + endpoint, {
            method: 'POST', headers: bridgeHeaders,
            body: JSON.stringify(body), signal: AbortSignal.timeout(15000)
        });
        if (res.ok) return { ok: true };
        const data = await res.json().catch(() => ({}));
        return { ok: false, error: typeof data.error === 'string' ? data.error : 'VS Code rejected the request (' + res.status + ').' };
    } catch {
        return { ok: false, error: 'Could not reach VS Code. Open a folder in VS Code with Universal CPH installed, then try again.' };
    }
}

// Reuse the public contest list for both schedules and missing round names.
let contestCache;
async function contestFor(page) {
    if (!page.contest.startsWith('/contest/')) return;
    if (!contestCache || Date.now() >= contestCache.until) {
        const promise = fetch(cf.origin + '/api/contest.list?gym=false', {
            credentials: 'omit', signal: AbortSignal.timeout(3500)
        }).then(r => r.ok ? r.json() : null).then(data => {
            const contests = new Map();
            for (const contest of data?.result ?? []) {
                const start = contest.startTimeSeconds * 1000;
                const end = start + contest.durationSeconds * 1000;
                if (Number.isSafeInteger(start) && Number.isSafeInteger(end) && start > 0 && end > start) {
                    contests.set(String(contest.id), { name: contest.name, schedule: { start, end } });
                }
            }
            return contests;
        }).catch(() => new Map());
        contestCache = { promise, until: Date.now() + 60000 };
    }
    return (await contestCache.promise).get(page.number);
}

chrome.action.onClicked.addListener(async (tab) => {
    const codeforces = tab.url?.startsWith(cf.origin + '/');
    const codechef = tab.url?.startsWith(chef.origin + '/');
    const isCses = tab.url?.startsWith(cses.origin + '/');
    if (!tab.id || (!isCses && !codechef && !codeforces && !tab.url?.startsWith('https://atcoder.jp/'))) return;

    try {
        await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: [isCses ? 'cses.js' : codechef ? 'codechef.js' : codeforces ? 'codeforces.js' : 'samples.js', 'content.js']
        });
    } catch (err) {
        console.log('Failed to inject content script:', err);
    }
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id || sender.frameId > 0) return;
    const cfPage = cf.page(sender.url);
    const chefPage = chef.page(sender.url);
    const csesPage = cses.page(sender.url);
    if (!csesPage && !cfPage && !chefPage && !sender.url?.startsWith('https://atcoder.jp/contests/')) return;
    const base = 'http://localhost:10043/';
    if (message.type === 'companionImport' || message.type === 'companionContest') {
        const page = new URL(sender.url).pathname;
        if (csesPage) {
            if (message.type !== 'companionImport' || csesPage.route !== 'task') return;
            const { title, samples, timeLimitMs } = message;
            sendToVSCode(base, '', { url: cses.origin + csesPage.task, title, group: 'CSES Problem Set', samples, timeLimitMs }).then(respond);
        } else if (chefPage) {
            const { title, group, samples, timeLimitMs, schedule } = message;
            if (message.type === 'companionImport' && chefPage.task) {
                sendToVSCode(base, '', { url: chef.origin + chefPage.task, title, group, samples, timeLimitMs, schedule }).then(respond);
            } else if (message.type === 'companionContest' && chefPage.route === 'contest') {
                sendToVSCode(base, 'contest', { url: chef.origin + '/' + chefPage.contest, schedule }).then(respond);
            } else return;
        } else if (cfPage) {
            const importing = message.type === 'companionImport';
            if (importing ? !cfPage.task : cfPage.route !== 'problems') return;
            const { title, samples, timeLimitMs } = message;
            contestFor(cfPage).then(contest => {
                const schedule = contest?.schedule;
                if (importing) return sendToVSCode(base, '', {
                    url: cf.origin + cfPage.task, title, group: message.group || contest?.name, samples, timeLimitMs, schedule
                });
                if (schedule) return sendToVSCode(base, 'contest', { url: cf.origin + cfPage.contest, schedule });
                return { ok: false, error: 'No public schedule available. Use the practice countdown in VS Code.' };
            }).then(respond);
        } else if (message.type === 'companionImport' && /^\/contests\/[\w-]+\/tasks\/[\w-]+\/?$/.test(page)) {
            const { title, group, samples, schedule, timeLimitMs } = message;
            sendToVSCode(base, '', { url: sender.url, title, group, samples, schedule, timeLimitMs }).then(respond);
        } else if (message.type === 'companionContest' && /^\/contests\/[\w-]+(?:\/tasks)?\/?$/.test(page)) {
            sendToVSCode(base, 'contest', { url: sender.url, schedule: message.schedule }).then(respond);
        } else {
            return;
        }
    } else if (message.type === 'companionClaim') {
        // Chromium may omit the fragment from MessageSender.url. VS Code checks the full token.
        if (message.page?.split('#')[0] !== sender.url.split('#')[0] || (cfPage && cfPage.route !== 'submit') ||
            (chefPage && chefPage.route !== 'submit') || (csesPage && csesPage.route !== 'submit')) return;
        fetch(base + 'claim', {
            method: 'POST', headers: bridgeHeaders,
            body: JSON.stringify({ token: message.token, url: message.page, supportsPython: message.supportsPython === true }),
            signal: AbortSignal.timeout(8000)
        })
            .then(r => r.json()).then(respond).catch(() => respond(null));
    } else if (message.type === 'companionChefEditor') {
        const { page, code, language, phase } = message;
        if (chefPage?.route !== 'submit' || !sender.tab?.id || !sender.documentId ||
            page?.split('#')[0] !== sender.url.split('#')[0] || !/#companion-[\da-f-]{36}$/.test(page) ||
            !['prepare', 'submit'].includes(phase) || !['cpp', 'python'].includes(language) ||
            typeof code !== 'string' || !code.trim()) return;
        // Ace belongs to the page's JS world. Pin both calls to the original
        // document so navigation cannot transfer a solution to another tab or site.
        chrome.scripting.executeScript({
            target: { tabId: sender.tab.id, documentIds: [sender.documentId] },
            world: 'MAIN', func: globalThis.companionChefEditor, args: [page, language, code, phase]
        }).then(results => respond(results[0]?.result || 'blocked')).catch(() => respond('blocked'));
    } else if (message.type === 'companionDetail') {
        const page = new URL(sender.url);
        const match = page.pathname.match(/^\/contests\/([\w-]+)\/submissions\/(\d{1,16})\/?$/);
        if (csesPage) {
            const info = cses.page(cses.origin + message.task);
            if (csesPage.route !== 'result' || csesPage.id !== message.id ||
                info?.route !== 'task' || info.task !== message.task) return;
        } else if (chefPage) {
            const info = chef.page(chef.origin + message.task);
            if (!chefPage.id || chefPage.id !== message.id || !info?.task || info.task !== message.task) return;
        } else if (cfPage) {
            const info = cf.page(cf.origin + message.task);
            if (!cfPage.id || cfPage.id !== message.id || !info?.task || info.contest !== cfPage.contest) return;
        } else if (!match || message.id !== match[2] || !message.task?.startsWith('/contests/' + match[1] + '/tasks/')) return;
        const { id, status, time, memory } = message;
        fetch(base + 'verdict/detail', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: page.origin + message.task, id, status, time, memory }),
            signal: AbortSignal.timeout(6000)
        }).then(r => respond(r.ok ? 'ok' : r.status === 409 ? 'expired' : 'offline'))
            .catch(() => respond('offline'));
    } else if (message.type === 'companionVerdict') {
        if (csesPage) {
            if (csesPage.route !== 'submit' || message.url !== cses.origin + csesPage.task) return;
        } else if (chefPage) {
            if (chefPage.route !== 'submit' || message.url !== chef.origin + chefPage.task) return;
        } else if (cfPage) {
            const info = cf.page(message.url);
            if (!info?.task || info.contest !== cfPage.contest || !['submit', 'my'].includes(cfPage.route)) return;
        } else if (!message.url?.startsWith('https://atcoder.jp/contests/')) return;
        relayVerdict(base, message).then(respond).catch(() => respond('offline'));
    } else {
        return;
    }
    return true;
});
