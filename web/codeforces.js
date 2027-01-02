// No persistent state or page globals. Used by the worker, page scripts and offscreen document.
globalThis.companionCodeforces = (() => {
    const origin = 'https://codeforces.com';
    function page(url) {
        if (typeof url !== 'string' || !url.startsWith(origin + '/')) return;
        const path = url.slice(origin.length).split(/[?#]/, 1)[0].replace(/\/$/, '')
            .replace(/^\/problemset\/problem\/([1-9]\d*)\//, '/contest/$1/problem/')
            .replace(/^\/problemset\/gymProblem\/([1-9]\d*)\//, '/gym/$1/problem/')
            .replace(/^\/problemset\/submission\/([1-9]\d*)\//, '/contest/$1/submission/');
        const match = /^(\/(?:contest|gym|group\/[a-zA-Z0-9]+\/contest)\/([1-9]\d{0,9}))(?:\/(problem\/([A-Za-z][A-Za-z0-9]{0,9})|submission\/(\d{1,16})|submit|my|problems))?$/.exec(path);
        if (!match) return;
        const [, contest, number, route, problem, id] = match;
        const index = problem?.toUpperCase();
        const task = index && contest + '/problem/' + index;
        return { contest, number, index, task, id, route: route || 'problems' };
    }

    const text = el => (el?.textContent || '').replace(/\s+/g, ' ').trim();

    function sampleText(pre) {
        const clone = pre.cloneNode(true);
        clone.querySelectorAll('button, .input-output-copier').forEach(node => node.remove());
        clone.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
        // Modern inputs wrap each line in a div. Old statements use text or <br>.
        const lines = [...clone.children].filter(el => el.tagName === 'DIV');
        const value = lines.length ? lines.map(el => el.textContent.replace(/\n$/, '')).join('\n') : clone.textContent;
        return value.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');
    }

    function problem(doc, contest) {
        const root = doc.querySelector('.problem-statement');
        const title = text(root?.querySelector('.header .title'));
        if (!title) throw new Error('Open a Codeforces problem and wait for the statement to load.');
        const samples = [];
        for (const group of root.querySelectorAll('.sample-test')) {
            const inputs = group.querySelectorAll('.input pre');
            const outputs = group.querySelectorAll('.output pre');
            if (outputs.length && outputs.length !== inputs.length) {
                throw new Error('The sample inputs and outputs do not match. Reload the problem and try again.');
            }
            inputs.forEach((input, i) => samples.push({
                input: sampleText(input), output: outputs[i] ? sampleText(outputs[i]) : ''
            }));
        }
        const limit = text(root.querySelector('.time-limit')).match(/(\d+(?:[.,]\d+)?)\s*(milliseconds?|ms|мс|seconds?|s|сек|с)/i);
        const ms = limit && Math.round(Number(limit[1].replace(',', '.')) * (/^(m|м)/i.test(limit[2]) ? 1 : 1000));
        const group = text([...doc.querySelectorAll('#sidebar a[href]')].find(link => {
            const href = link.getAttribute('href').split(/[?#]/, 1)[0].replace(/\/$/, '');
            return href === contest || href === origin + contest;
        }));
        return { title, group: group || undefined, samples, timeLimitMs: ms >= 1 && ms <= 600000 ? ms : undefined };
    }

    const verdicts = new Map(Object.entries({
        OK: 'AC', ACCEPTED: 'AC', WRONG_ANSWER: 'WA', TIME_LIMIT_EXCEEDED: 'TLE',
        MEMORY_LIMIT_EXCEEDED: 'MLE', RUNTIME_ERROR: 'RE', COMPILATION_ERROR: 'CE',
        OUTPUT_LIMIT_EXCEEDED: 'OLE', PRESENTATION_ERROR: 'PE', IDLENESS_LIMIT_EXCEEDED: 'ILE',
        FAILED: 'FAIL', CRASHED: 'FAIL', INPUT_PREPARATION_CRASHED: 'FAIL', PARTIAL: 'PARTIAL',
        CHALLENGED: 'CHALLENGED', HACKED: 'HACKED', SKIPPED: 'SKIPPED', REJECTED: 'REJECTED',
        IN_QUEUE: 'WJ', PRETESTS_PASSED: 'Pretests passed'
    }));

    function verdict(cell) {
        const label = text(cell);
        // A green pretest result can still fail during system testing.
        if (/pretests passed|претесты пройдены/i.test(label)) return 'Pretests passed';
        const key = cell.getAttribute('submissionVerdict') || cell.dataset?.verdict || '';
        const name = label.replace(/\s+on (?:pre)?test\s+\d+.*$/i, '').replace(/ /g, '_').toUpperCase();
        const test = label.match(/(?:running|testing) on (?:pre)?test\s+(\d{1,6})/i);
        return verdicts.get(key) || verdicts.get(name) || (test ? 'Testing on test ' + test[1] : 'Judging');
    }

    function readRows(doc, contest, detailId, pinnedId) {
        const rows = [];
        const selector = detailId ? 'tr[data-submission-id], table.status-frame-datatable tr, .datatable tr' : 'tr[data-submission-id]';
        for (const row of doc.querySelectorAll(selector)) {
            const id = row.getAttribute('data-submission-id') || (text(row.cells[0]) === detailId ? detailId : '');
            if (!/^\d{1,16}$/.test(id) || (detailId && id !== detailId) || (pinnedId && id !== pinnedId)) continue;
            const link = row.querySelector('a[href*="/problem/"], a[href*="/problemset/gymProblem/"]');
            if (!link) continue;
            const info = page(new URL(link.getAttribute('href'), origin + contest + '/').href);
            if (!info?.task || info.contest !== contest) continue;
            const cells = Array.from(row.cells);
            const problemColumn = link.closest('td')?.cellIndex;
            if (problemColumn === undefined) continue;
            const lang = text(cells[problemColumn + 1]);
            const language = /[CG]\+\+/i.test(lang) ? 'cpp' : /^(?:Python|CPython|PyPy)\s*3/i.test(lang) ? 'python' : undefined;
            // Detail pages can show only the verdict text, without live-update attributes.
            const result = row.querySelector('[submissionVerdict], .submissionVerdictWrapper, [data-verdict]')
                || row.querySelector('.verdict-cell, .status-cell') || cells[problemColumn + 2];
            if (!result) continue;
            const time = text(row.querySelector('.time-consumed-cell') || cells[problemColumn + 3]).match(/^(\d+)\s*(?:ms|мс)$/i);
            const memory = text(row.querySelector('.memory-consumed-cell') || cells[problemColumn + 4]).match(/^(\d+)\s*([kmкм])i?[bб]$/i);
            rows.push({
                id, task: info.task, language, status: verdict(result),
                time: time ? time[1] + ' ms' : undefined,
                memory: memory ? memory[1] + (/[mм]/i.test(memory[2]) ? ' MB' : ' KB') : undefined
            });
        }
        return rows;
    }

    async function list(contest) {
        const url = origin + contest + '/my';
        if (page(url)?.route !== 'my') throw new Error('Invalid contest');
        const response = await fetch(url + '?locale=en', {
            credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(10000)
        });
        if (!response.ok || response.url.split('?')[0] !== url) throw new Error('Cannot open My Submissions');
        const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
        const rows = readRows(doc, contest);
        // Never take a login page, a verification page or an unreadable table as an empty baseline.
        if (!rows.length && (!doc.querySelector('table.status-frame-datatable, .status-frame-datatable table, .no-submissions')
            || doc.querySelector('tr[data-submission-id], a[href*="/submission/"]'))) {
            throw new Error('Unrecognized Codeforces submissions page');
        }
        return rows;
    }

    return { origin, page, problem, readRows, list };
})();
