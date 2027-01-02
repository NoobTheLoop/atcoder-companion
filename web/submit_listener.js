(async function () {
    // Time for AtCoder's verification to finish before giving up. Keep in sync with src/verdicts.ts.
    const CLICK_WINDOW_MS = 300000;
    const tracker = globalThis.loopToACVerdicts;
    const token = location.hash.match(/^#companion-([\da-f-]{36})$/)?.[1];
    if (!token || !location.pathname.endsWith('/submit')) {
        await tracker.follow();
        return;
    }
    // A submission before Universal CPH has filled the form is not ours.
    let interrupted = false;
    const interrupt = () => { interrupted = true; };
    document.addEventListener('submit', interrupt, true);
    window.addEventListener('pagehide', interrupt, { once: true });
    const data = await chrome.runtime.sendMessage({ type: 'companionClaim', token, page: location.href, supportsPython: true });
    if (data?.type !== 'submit') {
        await tracker.follow();
        return;
    }
    const task = new URL(data.url).pathname;
    const contest = location.pathname.slice(0, -'/submit'.length);
    const cf = globalThis.companionCodeforces?.page(data.url);
    const job = { token, url: data.url, contest, task, language: data.language ?? 'cpp' };
    let submitted = false;
    let ready = false;
    let changed = false;
    let watchdog;
    const finish = status => {
        if (submitted) return;
        submitted = true;
        clearTimeout(watchdog);
        void tracker.report(job, status);
    };
    const blocked = () => finish('blocked');
    // Leaving or closing the page before the submission frees Submit in VS Code. The click
    // itself also navigates away, but by then the attempt is already marked submitted.
    window.addEventListener('pagehide', blocked, { once: true });
    try {
        if (cf && (!cf.index || cf.contest !== contest || location.origin !== globalThis.companionCodeforces.origin)) {
            return blocked();
        }
        const before = await tracker.list(contest);
        if (interrupted) return blocked();
        job.before = Math.max(0, ...before.map(row => Number(row.id)));
        const script = document.createElement('script');
        document.removeEventListener('submit', interrupt, true);
        document.addEventListener('submit', event => {
            if (submitted) return;
            if (script.isConnected) script.dataset.cancelled = 'true';
            const selected = event.target.querySelector(cf ? '[name="submittedProblemIndex"]' : '[name="data.TaskScreenName"]');
            if (!ready) return blocked();
            // inject.js flags a click after the task, language or source was changed.
            if (changed || !selected || task !== contest + (cf ? '/problem/' : '/tasks/') + selected.value) return finish('changed');
            submitted = true;
            clearTimeout(watchdog);
            job.sent = Date.now();
            job.until = job.sent + tracker.TRACK_WINDOW_MS;
            sessionStorage.setItem(tracker.storageKey, JSON.stringify(job));
            void tracker.report(job, 'confirming');
        }, true);
        const deadline = Date.now() + CLICK_WINDOW_MS;
        script.dataset.deadline = String(deadline);
        document.addEventListener('companion-waiting', () => {
            ready = true;
            if (!submitted) void tracker.report(job, 'waiting');
        }, { once: true });
        document.addEventListener('companion-mismatch', () => { changed = true; });
        // inject.js asks before clicking Submit for you; VS Code must still want this attempt.
        document.addEventListener('companion-request-click', async () => {
            if (submitted) return;
            const response = await tracker.report(job, 'submitting').catch(() => 'offline');
            if (submitted) return;
            if (response === 'ok') return void document.dispatchEvent(new Event('companion-click'));
            if (response === 'expired') {
                // Cancelled in VS Code: stop quietly, the attempt is already closed there.
                submitted = true;
                clearTimeout(watchdog);
                return;
            }
            blocked();
        });
        script.dataset.code = data.code;
        script.dataset.language = job.language;
        script.dataset.url = data.url;
        script.src = chrome.runtime.getURL('inject.js');
        script.onload = () => script.remove();
        script.onerror = blocked;
        document.addEventListener('companion-blocked', blocked, { once: true });
        watchdog = setTimeout(blocked, deadline - Date.now());
        (document.head || document.documentElement).appendChild(script);
    } catch {
        blocked();
    }
})();
