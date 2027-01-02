(function () {
    // =========================
    // EXTRACT CLEAN TITLE
    // =========================
    function getProblemTitle() {
        const h2 = document.querySelector('span.h2');
        if (!h2) {
            return 'problem';
        }
        const clone = h2.cloneNode(true);
        clone.querySelectorAll('a, button, .btn').forEach((el) => el.remove());
        const text = (clone.textContent || '').replace(/\s+/g, ' ').trim();
        return text || 'problem';
    }

    // =========================
    // SEND PROBLEM TO VSCODE (RUNS ON EVERY ICON CLICK)
    // =========================
    function contestTimes() {
        // Prefer AtCoder's original offset-aware ISO times over localized display text.
        const scripts = document.querySelectorAll('script:not([src])');
        let times;
        for (const script of scripts) {
            const match = script.textContent.match(/var\s+startTime\s*=\s*moment\(["']([^"']+)["']\);?\s*var\s+endTime\s*=\s*moment\(["']([^"']+)["']\)/);
            if (match) {
                times = match.slice(1);
                break;
            }
        }
        times ??= Array.from(document.querySelectorAll('.contest-duration time'),
            node => node.getAttribute('datetime') || node.textContent.trim());
        if (times.length !== 2 || !times.every(value => /(?:Z|[+-]\d\d:?\d\d)$/.test(value))) {
            return;
        }
        const [start, end] = times.map(value => Date.parse(value.replace(' ', 'T').replace(/([+-]\d\d)(\d\d)$/, '$1:$2')));
        return Number.isFinite(start) && Number.isFinite(end) && start < end ? { start, end } : undefined;
    }

    async function sendProblemToVSCode() {
        if (location.origin === 'https://cses.fi') {
            try {
                const cses = globalThis.companionCses;
                if (cses.page(location.href)?.route !== 'task') throw new Error('Open a CSES Problem Set task first.');
                const result = await chrome.runtime.sendMessage({ type: 'companionImport', ...cses.problem(document) });
                if (!result?.ok) throw new Error(result?.error || 'Reload the browser extension.');
            } catch (error) {
                alert('Universal CPH: ' + error.message);
            }
            return;
        }
        if (location.origin === 'https://www.codechef.com') {
            try {
                const chef = globalThis.companionCodechef;
                const info = chef.page(location.href);
                if (!info) throw new Error('Open a CodeChef problem or contest first.');
                const message = info.task
                    ? { type: 'companionImport', ...chef.problem(info, await chef.problemData(info)) }
                    : info.route === 'contest' && { type: 'companionContest', schedule: await chef.contestTimes(info) };
                if (!message) throw new Error('Open a CodeChef problem or contest first.');
                if (chef.page(location.href)?.task !== info.task || chef.page(location.href)?.contest !== info.contest) return;
                const result = await chrome.runtime.sendMessage(message);
                if (!result?.ok) throw new Error(result?.error || 'Reload the browser extension.');
            } catch (error) {
                alert('Universal CPH: ' + error.message);
            }
            return;
        }
        if (location.origin === 'https://codeforces.com') {
            try {
                const cf = globalThis.companionCodeforces;
                const page = cf.page(location.href);
                const message = page?.task ? { type: 'companionImport', ...cf.problem(document, page.contest) }
                    : page?.route === 'problems' ? { type: 'companionContest' } : undefined;
                if (!message) throw new Error('Open a Codeforces problem or contest first.');
                const result = await chrome.runtime.sendMessage(message);
                if (!result?.ok) throw new Error(result?.error || 'Reload the browser extension.');
            } catch (error) {
                alert('Universal CPH: ' + error.message);
            }
            return;
        }
        const task = /^\/contests\/[\w-]+\/tasks\/[\w-]+\/?$/.test(location.pathname);
        const overview = /^\/contests\/[\w-]+(?:\/tasks)?\/?$/.test(location.pathname);
        if (!task && !overview) {
            return;
        }

        try {
            const schedule = contestTimes();
            if (overview && !schedule) {
                alert('Could not read the contest schedule on this page.');
                return;
            }
            // The extension's worker sends this to VS Code; this page never calls localhost.
            const message = overview ? { type: 'companionContest', schedule } : {
                type: 'companionImport',
                title: getProblemTitle(),
                group: document.querySelector('.contest-title')?.textContent.replace(/\s+/g, ' ').trim(),
                schedule,
                samples: globalThis.atcoderSamples.getSamples(),
                timeLimitMs: globalThis.atcoderSamples.getTimeLimit()
            };
            const result = await chrome.runtime.sendMessage(message);
            if (!result?.ok) {
                alert('Universal CPH: ' + (result?.error || 'Reload the browser extension and try again.'));
            }
        } catch (err) {
            alert('Universal CPH could not send this page to VS Code. Reload the browser extension and try again.');
            console.log('FAILED TO SEND PROBLEM', err);
        }
    }

    sendProblemToVSCode();
})();
