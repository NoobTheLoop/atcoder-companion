import { analyticsScript } from './analytics';
import { stressScript } from './stress';
export const script = `
(function () {
    const vscode = acquireVsCodeApi();
    function send(message) {
        vscode.postMessage({ ...message, revision: document.body.dataset.revision, problemUrl: document.body.dataset.problemUrl });
    }

    const casesList = document.getElementById('casesList');
    const emptyState = document.getElementById('emptyState');
    const addBtn = document.getElementById('addBtn');
    const emptyAddBtn = document.getElementById('emptyAddBtn');
    const runAllBtn = document.getElementById('runAllBtn');
    const submitBtn = document.getElementById('submitBtn');
    const toggleAllBtn = document.getElementById('toggleAllBtn');
    const openProblemBtn = document.getElementById('openProblemBtn');
    const limitBtn = document.getElementById('limitBtn');
    const onlineJudgeBtn = document.getElementById('onlineJudgeBtn');
    let savingJudge = false;
    onlineJudgeBtn.addEventListener('click', () => {
        if (savingJudge) return;
        savingJudge = true;
        updateSummary();
        send({ type: 'set_online_judge', enabled: onlineJudgeBtn.getAttribute('aria-checked') !== 'true' });
    });
    const contestClock = document.getElementById('contestClock');
    contestClock.addEventListener('click', () => send({ type: 'timer_menu' }));
    let timeLimitMs = Number(limitBtn.dataset.ms);
    limitBtn.addEventListener('click', () => send({ type: 'edit_limit' }));
    const segments = document.getElementById('segments');
    let batching = false;
    let stopping = false;
    let progress = '';
    let runId = 0;
    const STOP_ICON = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="10" height="10" rx="1.5"/></svg>';

    ${stressScript}

    function requestStop() {
        if (stopping || (!stressRunning && !pendingRuns.size)) return;
        stopping = true;
        updateSummary();
        send({ type: 'stop', runId });
    }
    const toastEl = document.getElementById('toast');

    const summaryTotalEl = document.getElementById('summaryTotal');
    const summaryAcEl = document.getElementById('summaryAc');
    const summaryFailEl = document.getElementById('summaryFail');
    const summaryPendingEl = document.getElementById('summaryPending');

    const PLAY_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>';
    const SPINNER_ICON = '<svg class="spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"></path></svg>';
    let nextIndex = casesList.querySelectorAll('.card').length;
    let toastTimer = null;
    const pendingRuns = new Map();

    function showToast(text, kind, undo) {
        if (!toastEl) {
            return;
        }
        toastEl.querySelector('span').textContent = text;
        const button = toastEl.querySelector('button');
        button.hidden = !undo;
        button.onclick = undo ? () => {
            undo();
            toastEl.classList.remove('show');
            button.onclick = null;
        } : null;
        toastEl.className = 'toast show' + (kind ? ' toast-' + kind : '');
        if (toastTimer) {
            clearTimeout(toastTimer);
        }
        toastTimer = setTimeout(() => {
            toastEl.classList.remove('show');
            button.onclick = null;
        }, undo ? 6000 : 2400);
    }

    function updateSummary() {
        const cards = casesList.querySelectorAll('.card');
        let ac = 0;
        let fail = 0;
        let pending = 0;
        let cancelled = 0;
        let openCount = 0;
        segments.replaceChildren();
        const busy = stressRunning || batching || pendingRuns.size > 0;
        const runDisabled = busy || savingJudge;
        stressControls(runDisabled);
        onlineJudgeBtn.disabled = busy;
        onlineJudgeBtn.setAttribute('aria-busy', String(savingJudge));

        cards.forEach((card) => {
            const status = card.getAttribute('data-status') || 'waiting';
            const segment = document.createElement('i');
            segment.dataset.status = status;
            segments.appendChild(segment);
            card.querySelector('.case-toggle').setAttribute('aria-expanded', String(card.classList.contains('open')));
            card.querySelector('.btn-run-case').disabled = runDisabled;
            card.querySelector('.btn-delete-case').disabled = status === 'running';
            if (status === 'ac') {
                ac++;
            } else if (status === 'cancelled') {
                cancelled++;
            } else if (['wa', 'tle', 'ole', 'ce', 're'].includes(status)) {
                fail++;
            } else {
                pending++;
            }
            if (card.classList.contains('open')) {
                openCount++;
            }
        });

        summaryTotalEl.textContent = String(cards.length);
        summaryAcEl.textContent = String(ac);
        summaryFailEl.textContent = String(fail);
        summaryPendingEl.textContent = String(pending);
        document.getElementById('summaryCancelled').hidden = cancelled === 0;
        document.getElementById('cancelledCount').textContent = String(cancelled);

        if (cards.length === 0) {
            emptyState.classList.add('visible');
        } else {
            emptyState.classList.remove('visible');
        }

        const expanded = openCount === cards.length;
        toggleAllBtn.title = expanded ? 'Collapse all' : 'Expand all';
        toggleAllBtn.setAttribute('aria-label', toggleAllBtn.title);
        toggleAllBtn.classList.toggle('expanded', expanded);
        document.getElementById('tools').hidden = !cards.length;
        limitBtn.disabled = busy;
        runAllBtn.disabled = savingJudge || stopping || (!busy && !cards.length);
        runAllBtn.classList.toggle('stop', busy);
        runAllBtn.title = busy ? 'Stop execution (Ctrl+Alt+.)' : 'Run all test cases';
        runAllBtn.innerHTML = stopping ? SPINNER_ICON + '<span>Stopping...</span>'
            : busy ? STOP_ICON + '<span>Stop' + progress + '</span>' : PLAY_ICON + '<span>Run All</span>';

    }

    function syncSamples() {
        const cards = casesList.querySelectorAll('.card');
        const snapshot = [];
        cards.forEach((card) => {
            const idx = card.getAttribute('data-index');
            const inp = document.getElementById('input' + idx);
            const exp = document.getElementById('expected' + idx);
            snapshot.push({
                input: inp ? inp.value : '',
                output: exp ? exp.value : ''
            });
        });
        send({ type: 'samples_updated', samples: snapshot });
    }

    function refreshNumbers() {
        const cards = casesList.querySelectorAll('.card');
        cards.forEach((card, pos) => {
            const title = card.querySelector('.card-title');
            if (title) {
                title.textContent = 'Case ' + (pos + 1);
            }
        });
        updateSummary();
        syncSamples();
    }

    function setCardState(index, opts) {
        const card = casesList.querySelector('.card[data-index="' + index + '"]');
        if (!card) {
            return;
        }
        const mini = document.getElementById('miniVerdict' + index);
        const verdictText = document.getElementById('verdictText' + index);
        const timeBadge = document.getElementById('timeBadge' + index);
        const runBtn = document.getElementById('runBtn' + index);
        const errorBox = document.getElementById('errorBox' + index);
        const errorTitle = document.getElementById('errorTitle' + index);
        const errorPre = document.getElementById('errorPre' + index);

        card.setAttribute('data-status', opts.status);
        card.querySelectorAll('textarea:not([id^="actual"])').forEach(el => {
            el.readOnly = Boolean(opts.running);
        });

        if (mini) {
            mini.textContent = opts.badge;
        }
        if (verdictText) {
            verdictText.textContent = opts.verdict;
        }

        if (timeBadge) {
            if (opts.durationText) {
                timeBadge.textContent = opts.durationText;
                timeBadge.classList.add('visible');
            } else {
                timeBadge.textContent = '';
                timeBadge.classList.remove('visible');
            }
        }
        if (runBtn) {
            runBtn.disabled = Boolean(opts.running);
            runBtn.innerHTML = opts.running ? SPINNER_ICON : PLAY_ICON;
        }
        if (errorBox && errorTitle && errorPre) {
            if (opts.errorText) {
                errorTitle.textContent = opts.errorTitle || 'Diagnostics';
                errorPre.textContent = opts.errorText;
                errorBox.classList.add('visible');
            } else {
                errorPre.textContent = '';
                errorBox.classList.remove('visible');
            }
        }
        if (opts.open === true) {
            card.classList.add('open');
        } else if (opts.open === false) {
            card.classList.remove('open');
        }

        updateSummary();
    }

    function createCardElement(index) {
        const template = document.getElementById('caseTemplate');
        const card = template.content.firstElementChild.cloneNode(true);
        for (const el of [card, ...card.querySelectorAll('*')]) {
            for (const attr of el.attributes) {
                if (attr.value.includes('__INDEX__')) {
                    attr.value = attr.value.replaceAll('__INDEX__', String(index));
                }
            }
        }
        card.classList.add('open');
        return card;
    }

    function addTestcase() {
        const index = nextIndex++;
        const card = createCardElement(index);
        casesList.appendChild(card);
        refreshNumbers();
        const inputEl = document.getElementById('input' + index);
        if (inputEl) {
            inputEl.focus();
        }
    }

    function resetDebug(index) {
        const panel = document.getElementById('debug' + index);
        panel.hidden = true;
        panel.querySelector('pre').replaceChildren();
        panel.querySelector('pre').hidden = false;
        panel.querySelector('.debug-toggle').setAttribute('aria-expanded', 'true');
        panel.querySelector('.debug-limit').hidden = true;
    }

    function appendDebug(index, message) {
        const panel = document.getElementById('debug' + index);
        if (!panel || !pendingRuns.has(index)) return;
        const log = panel.querySelector('pre');
        if (panel.hidden) {
            panel.hidden = false;
            panel.closest('.card').classList.add('open');
            updateSummary();
        }
        const follow = log.scrollHeight - log.scrollTop - log.clientHeight < 6;
        log.append(document.createTextNode(message.text));
        if (message.truncated) panel.querySelector('.debug-limit').hidden = false;
        if (follow) log.scrollTop = log.scrollHeight;
    }

    function runSingle(index, limit = timeLimitMs, batchId) {
        return new Promise((resolve) => {
            const inputBox = document.getElementById('input' + index);
            const expectedBox = document.getElementById('expected' + index);
            const actualBox = document.getElementById('actual' + index);

            if (!inputBox || !expectedBox || !actualBox) {
                resolve('skipped');
                return;
            }

            const existingResolver = pendingRuns.get(index);
            if (existingResolver) {
                pendingRuns.delete(index);
                existingResolver('cancelled');
            }

            resetDebug(index);
            actualBox.value = '';
            runId++;
            pendingRuns.set(index, resolve);
            setCardState(index, {
                status: 'running',
                badge: 'Running',
                verdict: 'Preparing & executing...',
                running: true
            });

            send({
                type: 'run', runId, batchId,
                input: inputBox.value,
                expected: expectedBox.value,
                index: index,
                timeLimitMs: limit
            });
        });
    }

    async function runAll() {
        const cards = Array.from(casesList.querySelectorAll('.card'));
        if (cards.length === 0) {
            showToast('Add a testcase first', 'error');
            return;
        }

        batching = true;

        const batchLimit = timeLimitMs;
        const batchId = runId + 1;

        for (let i = 0; i < cards.length; i++) {
            const idxAttr = cards[i].getAttribute('data-index');
            if (idxAttr === null) {
                continue;
            }
            const idx = Number(idxAttr);
            if (!document.body.contains(cards[i])) {
                continue;
            }
            progress = ' ' + (i + 1) + '/' + cards.length;
            const outcome = await runSingle(idx, batchLimit, batchId);
            if (stopping || outcome === 'cancelled') break;
            if (outcome === 'compile_error') {
                showToast('Compilation error', 'error');
                break;
            }
        }

        progress = '';
        stopping = false;
        batching = false;
        updateSummary();
    }

    function difference(index, actual) {
        const expected = document.getElementById('expected' + index)?.value || '';
        const lines = text => text.split(/\\n/).map(line => line.trim().replace(/\\s+/g, ' ')).filter(Boolean);
        const left = lines(expected);
        const right = lines(actual);
        if (!right.length) return 'No output received';
        if (!left.length) return 'Expected empty output';
        for (let i = 0; i < Math.max(left.length, right.length); i++) {
            if (left[i] !== right[i]) {
                return 'First mismatch on non-empty line ' + (i + 1);
            }
        }
        return 'Output differs from expected';
    }

    function copyText(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
        }
        return Promise.resolve(fallbackCopy(text));
    }

    function fallbackCopy(text) {
        const temp = document.createElement('textarea');
        temp.value = text;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        temp.remove();
    }

    const official = document.getElementById('official');
    const link = document.getElementById('officialLink');
    const labels = {
        queued: 'Opening browser', preparing: 'Preparing submission',
        waiting: 'Waiting for AtCoder. Complete any verification there', submitting: 'Submitting on AtCoder', confirming: 'Confirming submission', WJ: 'Waiting for judge', WR: 'Waiting for rejudge',
        AC: 'Accepted', WA: 'Wrong answer', RE: 'Runtime error', CE: 'Compilation error',
        TLE: 'Time limit exceeded', MLE: 'Memory limit exceeded', OLE: 'Output limit exceeded',
        IE: 'Internal error', CLE: 'Code length exceeded', PE: 'Presentation error',
        QLE: 'Query limit exceeded', FAIL: 'Judge failure'
    };
    const notices = {
        unclaimed: 'Check that the browser extension is updated and you are signed in.',
        blocked: 'Check the AtCoder form and your sign-in before trying again.',
        changed: 'The task, language or code was changed before Submit, so it was not tracked. Check My Submissions.',
        unknown: 'Check My Submissions before trying again.',
        cancelled: 'Tracking cancelled. If you clicked Submit on AtCoder, check My Submissions before submitting again.',
        timeout: 'Tracking stopped. Check AtCoder for the latest result.'
    };
    let tracking = false;
    let details = '';
    link.addEventListener('click', () => send({ type: 'open_url', url: details }));
    const cancelTracking = document.getElementById('cancelTracking');
    cancelTracking.addEventListener('click', () => send({ type: 'cancel_tracking' }));

    function displayVerdict(value) {
        if (!value) return;
        tracking = value.pending;
        submitBtn.disabled = tracking;
        cancelTracking.hidden = !tracking;
        official.hidden = false;
        const status = value.status;
        const notice = notices[status];
        const progress = status.includes('/');
        official.dataset.tone = tracking ? 'pending' : notice ? 'notice' : status === 'AC' ? 'pass' : 'fail';
        details = value.link;
        link.firstChild.textContent = value.id ? '#' + value.id + ' ' : 'View ';
        link.title = value.id ? 'Open submission on AtCoder' : 'Open My Submissions';
        document.getElementById('officialMark').textContent = tracking ? '' : notice ? '?' : status;
        document.getElementById('officialStatus').textContent = notice ? 'Result unconfirmed'
            : progress ? 'Judging' : labels[status] || status;
        document.getElementById('officialProgress').textContent = progress ? status : '';
        const note = document.getElementById('officialNote');
        const recover = value.id && (tracking || notice);
        note.textContent = recover ? 'Open #' + value.id + ' to refresh the verdict from AtCoder.'
            : notice || [value.time, value.memory].filter(Boolean).join('  /  ');
        note.hidden = !note.textContent;
    }

    const historyPanel = document.getElementById('history');
    const historyList = document.getElementById('historyList');
    const historyTask = document.getElementById('historyTask');
    const historyAll = document.getElementById('historyAll');
    const historyEmpty = document.getElementById('historyEmpty');
    const contestHistory = document.getElementById('contestHistory');
    const dateFormat = new Intl.DateTimeFormat(undefined, {
        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    let submissions = [];
    let currentTask = '';
    let workspaceScope = !document.body.dataset.problemUrl;

    ${analyticsScript}

    function renderHistory() {
        const scope = workspaceScope ? submissions : submissions.filter(row => row.task === currentTask);
        const stats = report?.[workspaceScope ? 'workspace' : 'problem'][period.value];
        const ranged = stats ? scope.filter(row => row.recordedAt >= stats.from && row.recordedAt <= stats.now) : scope;
        if (!ranged.some(row => row.group === filter)) filter = '';
        const rows = filter ? ranged.filter(row => row.group === filter) : ranged;
        historyPanel.hidden = !currentTask && !submissions.length;
        historyTask.parentElement.hidden = !currentTask;
        contestHistory.hidden = workspaceScope || !currentTask;
        historyTask.setAttribute('aria-pressed', String(!workspaceScope));
        historyAll.setAttribute('aria-pressed', String(workspaceScope));
        document.getElementById('historyCount').textContent = rows.length;
        if (!historyPanel.open) return;
        statsPanel.hidden = !stats || !scope.length;
        if (!statsPanel.hidden) drawStats(stats);
        historyEmpty.hidden = rows.length > 0;
        historyEmpty.textContent = scope.length ? 'No submissions in this period.' : submissions.length
            ? 'No submissions for this problem yet.'
            : 'Submissions made with Companion will appear here once AtCoder assigns an ID.';
        const focus = document.activeElement?.dataset.submission;
        const fragment = document.createDocumentFragment();
        for (const row of rows) {
            const button = document.getElementById('submissionRow').content.firstElementChild.cloneNode(true);
            const unknown = Boolean(notices[row.status]);
            const label = unknown ? 'Unconfirmed' : labels[row.status] || row.status;
            button.dataset.submission = row.id;
            button.dataset.tone = row.pending ? 'pending' : unknown ? 'notice' : row.status === 'AC' ? 'pass' : 'fail';
            button.querySelector('.submission-badge').textContent = unknown ? '?' : row.status;
            button.querySelector('.submission-name').textContent = workspaceScope ? row.name : '#' + row.id;
            const stamp = new Date(row.recordedAt);
            const time = button.querySelector('time');
            time.textContent = dateFormat.format(stamp);
            time.dateTime = stamp.toISOString();
            const meta = [workspaceScope ? '#' + row.id : '', row.time, row.memory].filter(Boolean);
            if (unknown || !meta.length) meta.push(label);
            button.querySelector('.submission-meta').textContent = meta.join('  ·  ');
            button.title = row.name + ' · #' + row.id + ' · ' + label + ' · ' + stamp.toLocaleString() + ' · Open on AtCoder';
            button.setAttribute('aria-label', button.title);
            button.addEventListener('click', () => send({ type: 'open_url', url: row.link }));
            fragment.appendChild(button);
        }
        historyList.replaceChildren(fragment);
        if (focus) {
            Array.from(historyList.children).find(el => el.dataset.submission === focus)?.focus({ preventScroll: true });
        }
    }
    historyPanel.addEventListener('toggle', () => {
        renderHistory();
        if (historyPanel.open) send({ type: 'history_ready' });
    });
    contestHistory.addEventListener('click', () => {
        if (currentTask) send({ type: 'open_url', url: currentTask.split('/tasks/')[0] + '/submissions/me' });
    });
    historyTask.addEventListener('click', () => { workspaceScope = false; resetFilter(); renderHistory(); });
    historyAll.addEventListener('click', () => { workspaceScope = true; resetFilter(); renderHistory(); });

    // Global message listener from VS Code extension host
    window.addEventListener('message', (event) => {
        const message = event.data;
        if (!message || message.revision !== document.body.dataset.revision) {
            return;
        }

        if (message.type === 'timer') {
            const timer = message.timer;
            contestClock.hidden = !timer;
            if (timer) {
                contestClock.title = timer.tooltip;
                contestClock.dataset.phase = timer.phase;
                contestClock.classList.toggle('urgent', timer.urgent);
                document.getElementById('clockName').textContent = timer.name;
                document.getElementById('clockPhase').textContent = timer.label;
                document.getElementById('clockTime').textContent = timer.text;
                document.querySelector('#clockTrack i').style.width = (timer.progress * 100) + '%';
            }
            return;
        }
        if (message.type?.startsWith('stress_')) {
            stressMessage(message);
            return;
        }
        if (message.type === 'stopping') {
            if (message.runId === runId && (stressRunning || pendingRuns.size)) {
                stopping = true;
                updateSummary();
            }
            return;
        }
        if (message.type === 'history') {
            report = message.report;
            submissions = message.entries;
            currentTask = message.task;
            renderHistory();
            return;
        }
        if (message.type === 'online_judge') {
            if (message.settled) savingJudge = false;
            onlineJudgeBtn.setAttribute('aria-checked', String(message.enabled));
            onlineJudgeBtn.querySelector('span').textContent = message.enabled ? 'On' : 'Off';
            updateSummary();
            return;
        }
        if (message.type === 'limit') {
            if (timeLimitMs !== message.timeLimitMs) {
                timeLimitMs = message.timeLimitMs;
                limitBtn.dataset.ms = String(timeLimitMs);
                limitBtn.querySelector('span').textContent = timeLimitMs / 1000 + ' s';
                showToast('Next run: ' + timeLimitMs + ' ms per case', 'success');
            }
            return;
        }
        if (message.type === 'verdict') {
            displayVerdict(message.verdict);
            return;
        }
        if (message.type === 'submit_error') {
            submitBtn.disabled = tracking;
            showToast(message.error || 'Submission failed', 'error');
            return;
        }

        const index = message.index;
        if (typeof index !== 'number') {
            return;
        }

        // Intermediate chunks must never resolve the promise driving Run All.
        if (message.type === 'stderr') {
            appendDebug(index, message);
            return;
        }

        const durationText = typeof message.durationMs === 'number'
            ? (message.cached ? 'Cached \u00b7 ' : '') + message.durationMs + ' ms'
            : '';

        if (message.type === 'cancelled') {
            document.getElementById('actual' + index).value = message.actual ?? '';
            setCardState(index, {
                status: 'cancelled', badge: 'Cancelled', verdict: 'Stopped by user',
                durationText, running: false, open: true
            });
        } else if (message.type === 'result') {
            const actualBox = document.getElementById('actual' + index);
            if (actualBox) {
                actualBox.value = message.actual ?? '';
            }

            if (message.ok) {
                setCardState(index, {
                    status: 'ac',
                    badge: 'AC',
                    verdict: 'Accepted — Output matches expected',
                    durationText: durationText,
                    running: false,
                    open: document.getElementById('debug' + index).hidden ? false : undefined
                });
            } else {
                setCardState(index, {
                    status: 'wa',
                    badge: 'WA',
                    verdict: difference(index, message.actual ?? ''),
                    durationText: durationText,
                    running: false,
                    open: true
                });
            }
        } else if (message.type === 'compile_error') {
            setCardState(index, {
                status: 'ce',
                badge: 'CE',
                verdict: 'Compilation Error',
                errorTitle: 'Compiler Output (g++)',
                errorText: message.error || 'Compilation failed.',
                running: false,
                open: true
            });
        } else if (message.type === 'runtime_error') {
            const actualBox = document.getElementById('actual' + index);
            if (actualBox && typeof message.actual === 'string') {
                actualBox.value = message.actual;
            }
            setCardState(index, {
                status: 're',
                badge: 'RE',
                verdict: 'Runtime Error',
                durationText: durationText,
                errorTitle: 'Exit status',
                errorText: message.error || 'Program terminated abnormally.',
                running: false,
                open: true
            });
        } else if (message.type === 'ole') {
            document.getElementById('actual' + index).value = message.actual ?? '';
            setCardState(index, {
                status: 'ole',
                badge: 'OLE',
                verdict: 'Output limit exceeded (' + message.limitMiB + ' MiB). Showing the first 64 KiB.',
                durationText,
                running: false,
                open: true
            });
        } else if (message.type === 'tle') {
            setCardState(index, {
                status: 'tle',
                badge: 'TLE',
                verdict: 'Time limit exceeded (' + message.timeLimitMs + ' ms)',
                durationText: durationText || message.timeLimitMs + ' ms',
                running: false,
                open: true
            });
        }

        const resolver = pendingRuns.get(index);
        if (resolver) {
            pendingRuns.delete(index);
            if (!batching) stopping = false;
            resolver(message.type);
            updateSummary();
        }
    });

    // Persist textarea edits (input / expected) to problem session
    casesList.addEventListener('input', (e) => {
        if (e.target instanceof HTMLTextAreaElement && !e.target.readOnly) {
            const card = e.target.closest('.card');
            if (card.dataset.status !== 'waiting') {
                const index = Number(card.dataset.index);
                resetDebug(index);
                document.getElementById('actual' + index).value = '';
                setCardState(index, { status: 'waiting', badge: 'Ready', verdict: '' });
            }
            syncSamples();
        }
    });

    // Event delegation for testcase cards
    casesList.addEventListener('click', (e) => {
        const target = e.target;
        if (!(target instanceof Element)) {
            return;
        }

        const debug = target.closest('.debug');
        if (debug && target.closest('.debug-toggle')) {
            const log = debug.querySelector('pre');
            log.hidden = !log.hidden;
            debug.querySelector('.debug-toggle').setAttribute('aria-expanded', String(!log.hidden));
            return;
        }
        if (debug && target.closest('.debug-clear')) {
            debug.querySelector('pre').replaceChildren();
            return;
        }

        const copyBtn = target.closest('.copy-btn');
        if (copyBtn) {
            e.stopPropagation();
            const targetId = copyBtn.getAttribute('data-copy-target');
            const box = targetId ? document.getElementById(targetId) : null;
            if (box) {
                copyText(box.value ?? box.textContent ?? '').then(() => {
                    showToast('Copied to clipboard', 'success');
                });
            }
            return;
        }

        const runBtn = target.closest('.btn-run-case');
        if (runBtn && !runBtn.disabled) {
            e.stopPropagation();
            const card = runBtn.closest('.card');
            const idx = card ? Number(card.getAttribute('data-index')) : NaN;
            if (!Number.isNaN(idx)) {
                runSingle(idx);
            }
            return;
        }

        const deleteBtn = target.closest('.btn-delete-case');
        if (deleteBtn) {
            e.stopPropagation();
            const card = deleteBtn.closest('.card');
            if (card) {
                const next = card.nextElementSibling;
                card.remove();
                refreshNumbers();
                showToast('Case deleted', '', () => {
                    casesList.insertBefore(card, next && next.isConnected ? next : null);
                    refreshNumbers();
                    card.querySelector('.case-toggle').focus();
                });
            }
            return;
        }

        const header = target.closest('.card-header');
        if (header) {
            const card = header.closest('.card');
            if (card) {
                card.classList.toggle('open');
                updateSummary();
            }
        }
    });

    if (addBtn) {
        addBtn.addEventListener('click', addTestcase);
    }
    if (emptyAddBtn) {
        emptyAddBtn.addEventListener('click', addTestcase);
    }
    if (runAllBtn) {
        runAllBtn.addEventListener('click', () => {
            if (stressRunning || pendingRuns.size) requestStop();
            else if (!batching) runAll();
        });
    }
    if (submitBtn) {
        submitBtn.addEventListener('click', () => {
            submitBtn.disabled = true;
            send({ type: 'submit' });

        });
    }
    if (toggleAllBtn) {
        toggleAllBtn.addEventListener('click', () => {
            const cards = Array.from(casesList.querySelectorAll('.card'));
            const allOpen = cards.length > 0 && cards.every((c) => c.classList.contains('open'));
            cards.forEach((c) => {
                if (allOpen) {
                    c.classList.remove('open');
                } else {
                    c.classList.add('open');
                }
            });
            updateSummary();
        });
    }
    if (openProblemBtn) {
        openProblemBtn.addEventListener('click', () => {
            const url = openProblemBtn.getAttribute('data-url');
            if (url) {
                send({ type: 'open_url', url: url });
            }
        });
    }

    updateSummary();
    send({ type: 'timer_ready' });
    send({ type: 'stress_ready' });
    send({ type: 'history_ready' });
    if (document.body.dataset.problemUrl) send({ type: 'verdict_ready' });
})();
`;
