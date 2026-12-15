// Shared by the submit page and My Submissions in the same browser tab.
globalThis.atcoderVerdicts = (() => {
    const storageKey = 'atcoder-companion:attempt';
    // How long judging is followed after the click. Keep in sync with src/verdicts.ts.
    const TRACK_WINDOW_MS = 210000;
    const finals = /^(AC|WA|TLE|MLE|RE|CE|OLE|IE|CLE|PE|QLE|FAIL)$/;
    const text = el => (el?.textContent || '').replace(/\s+/g, ' ').trim();

    function readRows(doc, contest) {
        const rows = [];
        for (const row of doc.querySelectorAll('table tbody tr')) {
            const links = [...row.querySelectorAll('a[href]')].map(a => new URL(a.getAttribute('href'), 'https://atcoder.jp').pathname);
            const detail = links.find(p => p.startsWith(contest + '/submissions/') && /\/\d+$/.test(p));
            const task = links.find(p => p.startsWith(contest + '/tasks/'));
            if (!detail || !task) continue;
            const offset = Array.from(row.cells).findIndex(td => td.querySelector('a[href*="/tasks/"]')) - 1;
            if (offset < 0) continue;
            const cells = Array.from(row.cells, text).slice(offset);
            // A partially judged row can already contain a WA badge.
            const result = cells[6] || '';
            const progress = result.match(/(\d+)\s*\/\s*(\d+)/);
            const status = progress ? progress[1] + ' / ' + progress[2]
                : finals.test(result) || /^(WJ|WR)$/.test(result) ? result : 'Judging';
            rows.push({
                id: detail.split('/').pop(), task, status,
                cpp: /C\+\+/i.test(cells[3]),
                time: cells.find(v => /^\d+ ms$/.test(v)),
                memory: cells.find(v => /^\d+ [KM]i?B$/.test(v))
            });
        }
        return rows;
    }

    function select(rows, job) {
        const matches = rows.filter(row => row.task === job.task && row.cpp &&
            (job.id ? row.id === job.id : Number(row.id) > job.before));
        if (matches.length > 1) throw new Error('Ambiguous submission');
        return matches[0];
    }

    async function list(contest) {
        const response = await fetch('https://atcoder.jp' + contest + '/submissions/me', {
            credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(10000)
        });
        if (!response.ok || new URL(response.url).pathname !== contest + '/submissions/me') {
            throw new Error('Cannot open My Submissions');
        }
        const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
        const rows = readRows(doc, contest);
        const empty = doc.querySelector('table thead, .alert-info, .alert-warning, #main-container h2');
        const hasEntries = doc.querySelector('table tbody a[href*="/tasks/"], table tbody a[href*="/submissions/"]');
        if (!rows.length && (!empty || hasEntries)) {
            throw new Error('Unrecognized results table');
        }
        return rows;
    }

    function report(job, status, row = {}) {
        return chrome.runtime.sendMessage({
            type: 'companionVerdict', token: job.token, url: job.url, status,
            id: row.id, time: row.time, memory: row.memory, before: job.before, sent: job.sent
        });
    }

    function readDetail(doc, contest, id) {
        const cell = doc.querySelector('#judge-status');
        const table = cell?.closest('table');
        const status = text(cell);
        if (!table || !finals.test(status)) return;
        const href = table.querySelector('a[href*="/tasks/"]')?.getAttribute('href');
        if (!href) return;
        const task = new URL(href, 'https://atcoder.jp').pathname;
        if (!task.startsWith(contest + '/tasks/')) return;
        const cells = Array.from(table.querySelectorAll('td'), text);
        return {
            id, task, status,
            time: cells.find(v => /^\d+ ms$/.test(v)),
            memory: cells.find(v => /^\d+ [KM]i?B$/.test(v))
        };
    }

    // The detail link opens a fresh tab with no original handoff. Read only
    // the submission summary, never the source or individual test verdicts.
    async function followDetail(match) {
        const [, contest, id] = match;
        const until = Date.now() + TRACK_WINDOW_MS;
        let nextFetch = Date.now() + 8000;
        let retries = 0;
        while (Date.now() < until) {
            try {
                let row = readDetail(document, contest, id);
                if (!row && Date.now() >= nextFetch) {
                    nextFetch = Date.now() + 8000;
                    const response = await fetch(location.pathname, {
                        cache: 'no-store', signal: AbortSignal.timeout(8000)
                    });
                    if (!response.ok || new URL(response.url).pathname !== location.pathname) return;
                    row = readDetail(new DOMParser().parseFromString(await response.text(), 'text/html'), contest, id);
                }
                if (row) {
                    const response = await chrome.runtime.sendMessage({ type: 'companionDetail', ...row });
                    if (response === 'ok' || response === 'expired') return;
                    if (++retries >= 4) return;
                }
            } catch {
                if (++retries >= 4) return;
            }
            await new Promise(resolve => setTimeout(resolve, 1500));
        }
    }

    async function follow() {
        const detail = location.pathname.match(/^(\/contests\/[\w-]+)\/submissions\/(\d{1,16})\/?$/);
        if (detail) void followDetail(detail);
        const raw = sessionStorage.getItem(storageKey);
        if (!raw) return;
        let job;
        try { job = JSON.parse(raw); } catch { return; }
        if (!/^\/contests\/[\w-]+$/.test(job.contest) ||
            !location.pathname.startsWith(job.contest + '/')) return;
        if (Date.now() > job.until) {
            sessionStorage.removeItem(storageKey);
            return;
        }
        if (location.pathname === job.contest + '/submit') {
            sessionStorage.removeItem(storageKey);
            await report(job, 'unknown');
            return;
        }
        const myPage = location.pathname === job.contest + '/submissions/me';
        const clear = () => sessionStorage.removeItem(storageKey);
        let last = '';
        let nextFetch = myPage ? Date.now() + 4000 : 0;
        let errors = 0;
        while (Date.now() < job.until) {
            try {
                let row = myPage ? select(readRows(document, job.contest), job) : undefined;
                if (Date.now() >= nextFetch && !finals.test(row?.status)) {
                    row = select(await list(job.contest), job) || row;
                    nextFetch = Date.now() + 8000;
                }
                if (row) {
                    if (!job.id) {
                        job.id = row.id;
                        sessionStorage.setItem(storageKey, JSON.stringify(job));
                    }
                    if (row.status !== last) {
                        const response = await report(job, row.status, row);
                        if (response === 'expired') return clear();
                        // Once pinned, the background reader owns network refreshes.
                        // Keep this tab's faster DOM updates while it remains open.
                        if (response === 'tracking') nextFetch = Infinity;
                        else if (response !== 'ok') throw new Error('Bridge offline');
                        last = row.status;
                        if (finals.test(last)) return clear();
                    }
                } else if (!job.id && Date.now() - job.sent > 30000) {
                    break;
                }
                errors = 0;
            } catch (error) {
                nextFetch = Date.now() + 8000;
                if (error.message === 'Ambiguous submission' || ++errors >= 4) break;
            }
            await new Promise(resolve => setTimeout(resolve, 1500));
        }
        clear();
        await report(job, job.id ? 'timeout' : 'unknown');
    }

    return { storageKey, TRACK_WINDOW_MS, list, report, follow, readRows, select, readDetail, finals };
})();
