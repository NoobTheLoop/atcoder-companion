import { styles } from './styles';
import { script } from './script';

export interface HtmlMeta {
    title?: string;
    url?: string;
    hasProblem?: boolean;
}

function escapeHtml(value: unknown): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

const ICONS = {
    chevron: `<svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>`,
    play: `<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>`,
    trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>`,
    plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`,
    send: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>`,
    copy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`,
    external: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>`,
    expand: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>`
};

function renderCard(index: number, input: string, output: string): string {
    return `
        <div class="card${index === 0 ? ' open' : ''}" data-index="${index}" data-status="waiting">
            <div class="card-header">
                <div class="card-title-group">
                    ${ICONS.chevron}
                    <h2 class="card-title">TC ${index + 1}</h2>
                </div>
                <div class="card-controls">
                    <span class="time-badge" id="timeBadge${index}"></span>
                    <span class="status-badge" id="miniVerdict${index}">Wait</span>
                    <button type="button" class="btn-run-case" id="runBtn${index}" title="Run testcase">
                        ${ICONS.play}
                    </button>
                    <button type="button" class="btn-delete-case" id="deleteBtn${index}" title="Delete testcase" aria-label="Delete testcase">
                        ${ICONS.trash}
                    </button>
                </div>
            </div>
            <div class="card-body">
                <div class="io-block">
                    <div class="io-header">
                        <span class="io-label">Input</span>
                        <button type="button" class="copy-btn" data-copy-target="input${index}">
                            ${ICONS.copy}
                            <span>Copy</span>
                        </button>
                    </div>
                    <textarea id="input${index}" spellcheck="false">${escapeHtml(input)}</textarea>
                </div>
                <div class="io-grid">
                    <div class="io-block">
                        <div class="io-header">
                            <span class="io-label">Expected Output</span>
                            <button type="button" class="copy-btn" data-copy-target="expected${index}">
                                ${ICONS.copy}
                                <span>Copy</span>
                            </button>
                        </div>
                        <textarea id="expected${index}" spellcheck="false">${escapeHtml(output)}</textarea>
                    </div>
                    <div class="io-block">
                        <div class="io-header">
                            <span class="io-label">Your Output</span>
                            <button type="button" class="copy-btn" data-copy-target="actual${index}">
                                ${ICONS.copy}
                                <span>Copy</span>
                            </button>
                        </div>
                        <textarea class="actual-box" id="actual${index}" readonly spellcheck="false" placeholder="Run to see output..."></textarea>
                    </div>
                </div>
                <div class="error-box" id="errorBox${index}">
                    <div class="error-title" id="errorTitle${index}">Diagnostics</div>
                    <pre class="error-pre" id="errorPre${index}"></pre>
                </div>
                <div class="verdict-banner" id="verdict${index}">
                    <span class="verdict-text" id="verdictText${index}">Waiting to run</span>
                    <span class="verdict-meta" id="verdictMeta${index}"></span>
                </div>
            </div>
        </div>
    `;
}

export function getHtml(
    samples: any[],
    meta?: HtmlMeta
): string {
    const safeSamples = Array.isArray(samples) ? samples : [];
    const hasProblem = meta?.hasProblem ?? safeSamples.length > 0;
    const title = meta?.title?.trim() || (hasProblem ? 'Testcases' : 'AtCoder Companion');
    const url = meta?.url?.trim() || '';

    let cards = '';
    for (let i = 0; i < safeSamples.length; i++) {
        cards += renderCard(i, safeSamples[i]?.input ?? '', safeSamples[i]?.output ?? '');
    }

    const urlHtml = url
        ? `<button type="button" class="problem-link" id="openProblemBtn" data-url="${escapeHtml(url)}" title="Open problem on AtCoder">
                <span>AtCoder</span>
                ${ICONS.external}
           </button>`
        : '';

    const emptyHeading = hasProblem ? 'No testcases yet' : 'Ready for AtCoder';
    const emptyBody = hasProblem
        ? 'Add a custom testcase to test your C++ code.'
        : 'Open any AtCoder problem in your browser and click the extension icon, or add a custom testcase below.';

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>${styles}</style>
</head>
<body>
    <div class="app">
        <header class="topbar">
            <div class="topbar-head">
                <div class="brand-block">
                    <div class="brand-icon">AC</div>
                    <h1 class="problem-title" title="${escapeHtml(title)}">${escapeHtml(title)}</h1>
                </div>
                ${urlHtml}
            </div>

            <div class="actions-primary">
                <button type="button" class="btn-primary" id="runAllBtn">
                    ${ICONS.play}
                    <span>Run All</span>
                </button>
                <button type="button" class="btn-submit" id="submitBtn">
                    ${ICONS.send}
                    <span>Submit</span>
                </button>
            </div>

            <div class="actions-secondary">
                <div class="actions-secondary-left">
                    <button type="button" class="btn-compact" id="addBtn">
                        ${ICONS.plus}
                        <span>New Case</span>
                    </button>
                    <button type="button" class="btn-ghost-compact" id="toggleAllBtn" title="Expand or collapse all testcases">
                        ${ICONS.expand}
                        <span id="toggleAllLabel">Expand All</span>
                    </button>
                </div>

                <div class="summary-pills">
                    <span class="summary-pill"><strong id="summaryTotal">${safeSamples.length}</strong></span>
                    <span class="summary-pill"><span class="dot dot-ac"></span><strong id="summaryAc">0</strong></span>
                    <span class="summary-pill"><span class="dot dot-fail"></span><strong id="summaryFail">0</strong></span>
                    <span class="summary-pill"><span class="dot dot-pending"></span><strong id="summaryPending">${safeSamples.length}</strong></span>
                </div>
            </div>

            <div class="progress-track" id="progressTrack">
                <div class="progress-fill" id="progressFill"></div>
            </div>
        </header>

        <main class="cases-list" id="casesList">
            ${cards}
        </main>

        <div class="empty-state${safeSamples.length === 0 ? ' visible' : ''}" id="emptyState">
            <h3>${emptyHeading}</h3>
            <p>${emptyBody}</p>
            <button type="button" class="btn-primary" id="emptyAddBtn">
                ${ICONS.plus}
                <span>New Testcase</span>
            </button>
        </div>
    </div>

    <div class="toast" id="toast"></div>

    <script>${script}</script>
</body>
</html>`;
}
