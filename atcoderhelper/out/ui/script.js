"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.script = void 0;
exports.script = `
(function () {
    const vscode = acquireVsCodeApi();

    const casesList = document.getElementById('casesList');
    const emptyState = document.getElementById('emptyState');
    const addBtn = document.getElementById('addBtn');
    const emptyAddBtn = document.getElementById('emptyAddBtn');
    const runAllBtn = document.getElementById('runAllBtn');
    const submitBtn = document.getElementById('submitBtn');
    const toggleAllBtn = document.getElementById('toggleAllBtn');
    const toggleAllLabel = document.getElementById('toggleAllLabel');
    const openProblemBtn = document.getElementById('openProblemBtn');
    const progressTrack = document.getElementById('progressTrack');
    const progressFill = document.getElementById('progressFill');
    const toastEl = document.getElementById('toast');

    const summaryTotalEl = document.getElementById('summaryTotal');
    const summaryAcEl = document.getElementById('summaryAc');
    const summaryFailEl = document.getElementById('summaryFail');
    const summaryPendingEl = document.getElementById('summaryPending');

    const PLAY_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>';
    const SPINNER_ICON = '<svg class="spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"></path></svg>';
    const CHEVRON_ICON = '<svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>';
    const TRASH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>';
    const COPY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';

    let nextIndex = casesList.querySelectorAll('.card').length;
    let toastTimer = null;
    const pendingRuns = new Map();

    function showToast(text, kind) {
        if (!toastEl) {
            return;
        }
        toastEl.textContent = text;
        toastEl.className = 'toast show' + (kind ? ' toast-' + kind : '');
        if (toastTimer) {
            clearTimeout(toastTimer);
        }
        toastTimer = setTimeout(() => {
            toastEl.classList.remove('show');
        }, 2400);
    }

    function updateSummary() {
        const cards = casesList.querySelectorAll('.card');
        let ac = 0;
        let fail = 0;
        let pending = 0;
        let openCount = 0;

        cards.forEach((card) => {
            const status = card.getAttribute('data-status') || 'waiting';
            if (status === 'ac') {
                ac++;
            } else if (status === 'wa' || status === 'tle' || status === 'ce' || status === 're') {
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

        if (cards.length === 0) {
            emptyState.classList.add('visible');
        } else {
            emptyState.classList.remove('visible');
        }

        if (toggleAllLabel) {
            toggleAllLabel.textContent = (cards.length > 0 && openCount === cards.length) ? 'Collapse All' : 'Expand All';
        }

        // Persist current testcases to session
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
        vscode.postMessage({ type: 'samples_updated', samples: snapshot });
    }

    function refreshNumbers() {
        const cards = casesList.querySelectorAll('.card');
        cards.forEach((card, pos) => {
            const title = card.querySelector('.card-title');
            if (title) {
                title.textContent = 'TC ' + (pos + 1);
            }
        });
        updateSummary();
    }

    function setCardState(index, opts) {
        const card = casesList.querySelector('.card[data-index="' + index + '"]');
        if (!card) {
            return;
        }
        const mini = document.getElementById('miniVerdict' + index);
        const verdictText = document.getElementById('verdictText' + index);
        const verdictMeta = document.getElementById('verdictMeta' + index);
        const timeBadge = document.getElementById('timeBadge' + index);
        const runBtn = document.getElementById('runBtn' + index);
        const errorBox = document.getElementById('errorBox' + index);
        const errorTitle = document.getElementById('errorTitle' + index);
        const errorPre = document.getElementById('errorPre' + index);

        card.setAttribute('data-status', opts.status);

        if (mini) {
            mini.textContent = opts.badge;
        }
        if (verdictText) {
            verdictText.textContent = opts.verdict;
        }
        if (verdictMeta) {
            verdictMeta.textContent = opts.durationText || '';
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
        const card = document.createElement('div');
        card.className = 'card open';
        card.setAttribute('data-index', String(index));
        card.setAttribute('data-status', 'waiting');

        card.innerHTML =
            '<div class="card-header">' +
                '<div class="card-title-group">' +
                    CHEVRON_ICON +
                    '<h2 class="card-title">TC ' + (casesList.querySelectorAll('.card').length + 1) + '</h2>' +
                '</div>' +
                '<div class="card-controls">' +
                    '<span class="time-badge" id="timeBadge' + index + '"></span>' +
                    '<span class="status-badge" id="miniVerdict' + index + '">Wait</span>' +
                    '<button type="button" class="btn-run-case" id="runBtn' + index + '" title="Run testcase">' +
                        PLAY_ICON +
                    '</button>' +
                    '<button type="button" class="btn-delete-case" id="deleteBtn' + index + '" title="Delete testcase" aria-label="Delete testcase">' +
                        TRASH_ICON +
                    '</button>' +
                '</div>' +
            '</div>' +
            '<div class="card-body">' +
                '<div class="io-block">' +
                    '<div class="io-header">' +
                        '<span class="io-label">Input</span>' +
                        '<button type="button" class="copy-btn" data-copy-target="input' + index + '">' +
                            COPY_ICON + '<span>Copy</span>' +
                        '</button>' +
                    '</div>' +
                    '<textarea id="input' + index + '" spellcheck="false" placeholder="Enter sample input..."></textarea>' +
                '</div>' +
                '<div class="io-grid">' +
                    '<div class="io-block">' +
                        '<div class="io-header">' +
                            '<span class="io-label">Expected Output</span>' +
                            '<button type="button" class="copy-btn" data-copy-target="expected' + index + '">' +
                                COPY_ICON + '<span>Copy</span>' +
                            '</button>' +
                        '</div>' +
                        '<textarea id="expected' + index + '" spellcheck="false" placeholder="Enter expected output..."></textarea>' +
                    '</div>' +
                    '<div class="io-block">' +
                        '<div class="io-header">' +
                            '<span class="io-label">Your Output</span>' +
                            '<button type="button" class="copy-btn" data-copy-target="actual' + index + '">' +
                                COPY_ICON + '<span>Copy</span>' +
                            '</button>' +
                        '</div>' +
                        '<textarea class="actual-box" id="actual' + index + '" readonly spellcheck="false" placeholder="Run testcase to see output..."></textarea>' +
                    '</div>' +
                '</div>' +
                '<div class="error-box" id="errorBox' + index + '">' +
                    '<div class="error-title" id="errorTitle' + index + '">Diagnostics</div>' +
                    '<pre class="error-pre" id="errorPre' + index + '"></pre>' +
                '</div>' +
                '<div class="verdict-banner" id="verdict' + index + '">' +
                    '<span class="verdict-text" id="verdictText' + index + '">Waiting to run</span>' +
                    '<span class="verdict-meta" id="verdictMeta' + index + '"></span>' +
                '</div>' +
            '</div>';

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

    function runSingle(index, skipCompile) {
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

            setCardState(index, {
                status: 'running',
                badge: 'Running…',
                verdict: skipCompile ? 'Executing…' : 'Compiling & executing…',
                running: true
            });

            pendingRuns.set(index, resolve);

            vscode.postMessage({
                type: 'run',
                input: inputBox.value,
                expected: expectedBox.value,
                index: index,
                skipCompile: Boolean(skipCompile)
            });
        });
    }

    async function runAll() {
        const cards = Array.from(casesList.querySelectorAll('.card'));
        if (cards.length === 0) {
            showToast('Add a testcase first', 'error');
            return;
        }

        runAllBtn.disabled = true;
        runAllBtn.innerHTML = SPINNER_ICON + '<span>Running…</span>';
        progressTrack.classList.add('active');
        progressFill.style.width = '4%';

        let compiled = false;

        for (let i = 0; i < cards.length; i++) {
            const idxAttr = cards[i].getAttribute('data-index');
            if (idxAttr === null) {
                continue;
            }
            const idx = Number(idxAttr);
            if (!document.body.contains(cards[i])) {
                continue;
            }
            const outcome = await runSingle(idx, compiled);
            if (outcome === 'compile_error') {
                showToast('Compilation error', 'error');
                break;
            }
            if (outcome !== 'cancelled' && outcome !== 'skipped') {
                compiled = true;
            }
            const pct = Math.round(((i + 1) / cards.length) * 100);
            progressFill.style.width = pct + '%';
        }

        runAllBtn.disabled = false;
        runAllBtn.innerHTML = PLAY_ICON + '<span>Run All</span>';
        setTimeout(() => {
            progressTrack.classList.remove('active');
            progressFill.style.width = '0%';
        }, 650);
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

    // Global message listener from VS Code extension host
    window.addEventListener('message', (event) => {
        const message = event.data;
        if (!message || typeof message !== 'object') {
            return;
        }

        if (message.type === 'submit_sent') {
            submitBtn.disabled = false;
            showToast('Submission queued for browser!', 'success');
            return;
        }

        if (message.type === 'submit_error') {
            submitBtn.disabled = false;
            showToast(message.error || 'Submission failed', 'error');
            return;
        }

        const index = message.index;
        if (typeof index !== 'number') {
            return;
        }

        const durationText = typeof message.durationMs === 'number'
            ? message.durationMs + ' ms'
            : '';

        if (message.type === 'result') {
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
                    open: false
                });
            } else {
                setCardState(index, {
                    status: 'wa',
                    badge: 'WA',
                    verdict: 'Wrong Answer — Output differs from expected',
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
                errorTitle: 'Standard Error / Exit Status',
                errorText: message.error || 'Program terminated abnormally.',
                running: false,
                open: true
            });
        } else if (message.type === 'tle') {
            setCardState(index, {
                status: 'tle',
                badge: 'TLE',
                verdict: 'Time Limit Exceeded (> 2000 ms)',
                durationText: durationText || '> 2000 ms',
                running: false,
                open: true
            });
        }

        const resolver = pendingRuns.get(index);
        if (resolver) {
            pendingRuns.delete(index);
            resolver(message.type);
        }
    });

    // Persist textarea edits (input / expected) to problem session
    let inputSyncTimer = null;
    casesList.addEventListener('input', (e) => {
        const target = e.target;
        if (!(target instanceof HTMLTextAreaElement) || target.readOnly) {
            return;
        }
        if (inputSyncTimer) {
            clearTimeout(inputSyncTimer);
        }
        inputSyncTimer = setTimeout(() => {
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
            vscode.postMessage({ type: 'samples_updated', samples: snapshot });
        }, 250);
    });

    // Event delegation for testcase cards
    casesList.addEventListener('click', (e) => {
        const target = e.target;
        if (!(target instanceof Element)) {
            return;
        }

        const copyBtn = target.closest('.copy-btn');
        if (copyBtn) {
            e.stopPropagation();
            const targetId = copyBtn.getAttribute('data-copy-target');
            const box = targetId ? document.getElementById(targetId) : null;
            if (box) {
                copyText(box.value || '').then(() => {
                    showToast('Copied to clipboard', 'success');
                });
            }
            return;
        }

        const runBtn = target.closest('.btn-run-case');
        if (runBtn) {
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
                const idx = Number(card.getAttribute('data-index'));
                const resolver = pendingRuns.get(idx);
                if (resolver) {
                    pendingRuns.delete(idx);
                    resolver();
                }
                card.remove();
                refreshNumbers();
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
        runAllBtn.addEventListener('click', runAll);
    }
    if (submitBtn) {
        submitBtn.addEventListener('click', () => {
            submitBtn.disabled = true;
            vscode.postMessage({ type: 'submit' });
            setTimeout(() => {
                submitBtn.disabled = false;
            }, 3000);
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
                vscode.postMessage({ type: 'open_url', url: url });
            }
        });
    }

    updateSummary();
})();
`;
//# sourceMappingURL=script.js.map