(async function () {
    const tracker = globalThis.atcoderVerdicts;
    const token = location.hash.match(/^#companion-([\da-f-]{36})$/)?.[1];
    if (!token || !location.pathname.endsWith('/submit')) {
        await tracker.follow();
        return;
    }
    // A manual submission during the asynchronous handoff supersedes auto-submit.
    let interrupted = false;
    const interrupt = () => { interrupted = true; };
    document.addEventListener('submit', interrupt, true);
    window.addEventListener('pagehide', interrupt, { once: true });
    const data = await chrome.runtime.sendMessage({ type: 'companionClaim', token, page: location.href });
    if (data?.type !== 'submit') {
        await tracker.follow();
        return;
    }
    const task = new URL(data.url).pathname;
    const contest = location.pathname.slice(0, -'/submit'.length);
    const job = { token, url: data.url, contest, task };
    let submitted = false;
    let watchdog;
    const blocked = () => {
        if (submitted) return;
        submitted = true;
        clearTimeout(watchdog);
        void tracker.report(job, 'blocked');
    };
    try {
        const before = await tracker.list(contest);
        if (interrupted) return blocked();
        job.before = Math.max(0, ...before.map(row => Number(row.id)));
        const script = document.createElement('script');
        document.removeEventListener('submit', interrupt, true);
        document.addEventListener('submit', event => {
            if (submitted) return;
            if (script.isConnected) script.dataset.cancelled = 'true';
            const selected = event.target.querySelector('[name="data.TaskScreenName"]');
            if (!selected || task !== contest + '/tasks/' + selected.value) return blocked();
            submitted = true;
            clearTimeout(watchdog);
            job.sent = Date.now();
            job.until = job.sent + 210000;
            sessionStorage.setItem(tracker.storageKey, JSON.stringify(job));
            void tracker.report(job, 'confirming');
        }, true);
        script.dataset.deadline = String(Date.now() + 60000);
        document.addEventListener('companion-waiting', () => {
            if (!submitted) void tracker.report(job, 'waiting');
        }, { once: true });
        script.dataset.code = data.code;
        script.dataset.url = data.url;
        script.src = chrome.runtime.getURL('inject.js');
        script.onload = () => script.remove();
        script.onerror = blocked;
        document.addEventListener('companion-blocked', blocked, { once: true });
        watchdog = setTimeout(blocked, 65000);
        (document.head || document.documentElement).appendChild(script);
    } catch {
        blocked();
    }
})();
