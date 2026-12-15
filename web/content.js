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
                schedule,
                samples: globalThis.atcoderSamples.getSamples(),
                timeLimitMs: globalThis.atcoderSamples.getTimeLimit()
            };
            const result = await chrome.runtime.sendMessage(message);
            if (!result?.ok) {
                alert('AtCoder Companion: ' + (result?.error || 'Reload the browser extension and try again.'));
            }
        } catch (err) {
            alert('AtCoder Companion could not send this page to VS Code. Reload the browser extension and try again.');
            console.log('FAILED TO SEND PROBLEM', err);
        }
    }

    sendProblemToVSCode();
})();
