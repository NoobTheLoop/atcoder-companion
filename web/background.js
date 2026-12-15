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
            justification: 'Read the AtCoder results table while submitted solutions are being judged.'
        }).finally(() => { creating = undefined; });
        await creating;
    }
    return await chrome.runtime.sendMessage({ type: 'trackVerdict', ...message }) === true;
}

async function relayVerdict(base, message) {
    const { url, token, id, status, sent, before } = message;
    const res = await fetch(base + 'verdict', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(message), signal: AbortSignal.timeout(6000)
    });
    if (!res.ok) return res.status === 409 ? 'expired' : 'offline';
    if (status === 'waiting') return 'ok';
    const pending = status === 'confirming' || /^(WJ|WR|Judging|\d+ \/ \d+)$/.test(status);
    const active = await forwardTracking({ token, url, id, status, sent, before, stop: !pending })
        .catch(() => false);
    return active && pending ? 'tracking' : 'ok';
}

chrome.action.onClicked.addListener(async (tab) => {
    console.log('ICON CLICKED');

    if (!tab.id || !tab.url || !tab.url.startsWith('https://atcoder.jp/')) {
        console.log('Not an AtCoder tab; ignoring click.');
        return;
    }

    try {
        await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: ['content.js']
        });
    } catch (err) {
        console.log('Failed to inject content script:', err);
    }
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (!sender.url?.startsWith('https://atcoder.jp/contests/')) return;
    const base = 'http://localhost:10043/';
    if (message.type === 'companionClaim') {
        fetch(base + 'claim', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: message.token, url: message.page }),
            signal: AbortSignal.timeout(8000)
        })
            .then(r => r.json()).then(respond).catch(() => respond(null));
    } else if (message.type === 'companionDetail') {
        const page = new URL(sender.url);
        const match = page.pathname.match(/^\/contests\/([\w-]+)\/submissions\/(\d{1,16})\/?$/);
        if (!match || message.id !== match[2] || !message.task?.startsWith('/contests/' + match[1] + '/tasks/')) return;
        const { id, status, time, memory } = message;
        fetch(base + 'verdict/detail', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: page.origin + message.task, id, status, time, memory }),
            signal: AbortSignal.timeout(6000)
        }).then(r => respond(r.ok ? 'ok' : r.status === 409 ? 'expired' : 'offline'))
            .catch(() => respond('offline'));
    } else if (message.type === 'companionVerdict') {
        relayVerdict(base, message).then(respond).catch(() => respond('offline'));
    } else {
        return;
    }
    return true;
});
