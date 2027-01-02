import { resolveLimit } from '../timeLimit';
import { taskInfo } from '../platform';
import type { Language } from '../language';
import { styles } from './styles';
import { script } from './script';

export interface HtmlMeta {
    title?: string;
    subtitle?: string;
    url?: string;
    hasProblem?: boolean;
    revision?: number;
    timeLimitMs?: number;
    onlineJudge?: boolean;
    language?: Language;
    canSwitchLanguage?: boolean;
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
    expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 8 5-5 5 5M7 16l5 5 5-5"/></svg>',
    logo: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m4 22 8-14 8 14H4Z"/><path d="m17 16 4-7 7 13h-4"/></svg>'
};

function field(id: string, label: string, value: string, readonly = false) {
    return `<div class="io-block">
        <div class="io-header">
            <label for="${id}">${label}</label>
            <button type="button" class="copy-btn" data-copy-target="${id}" title="Copy ${label}" aria-label="Copy ${label}">${ICONS.copy}</button>
        </div>
        <textarea id="${id}" rows="2" spellcheck="false"${readonly ? ' readonly' : ''}>
${escapeHtml(value)}</textarea>
    </div>`;
}

function renderCard(index: number | string, input: string, output: string, python: boolean): string {
    const open = index === 0;
    return `<article class="card${open ? ' open' : ''}" data-index="${index}" data-status="waiting">
        <div class="card-header">
            <button class="case-toggle" aria-expanded="${open}" aria-controls="body${index}">
                ${ICONS.chevron}<span class="card-title">Case ${Number(index) + 1 || 1}</span>
            </button>
            <span class="time-badge" id="timeBadge${index}"></span>
            <span class="status-badge" id="miniVerdict${index}">Ready</span>
            <button class="btn-run-case" id="runBtn${index}" title="Run case" aria-label="Run case">${ICONS.play}</button>
            <button class="btn-delete-case" title="Delete case" aria-label="Delete case">${ICONS.trash}</button>
        </div>
        <div class="card-body" id="body${index}">
            ${field('input' + index, 'Input', input)}
            <div class="io-grid">
                ${field('expected' + index, 'Expected', output)}
                ${field('actual' + index, 'Your output', '', true)}
            </div>
            <section class="debug" id="debug${index}" aria-label="Debug output" hidden>
                <div class="debug-bar">
                    <button class="debug-toggle" aria-expanded="true" aria-controls="stderr${index}">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 6 6 6-6 6M12 18h8"/></svg>
                        <strong>Debug</strong><span>${python ? 'stderr' : 'cerr'}</span>${ICONS.chevron}
                    </button>
                    <button class="copy-btn" data-copy-target="stderr${index}" title="Copy debug output" aria-label="Copy debug output">${ICONS.copy}</button>
                    <button class="debug-clear" title="Clear debug output" aria-label="Clear debug output">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 14 11-11 7 7-11 11H8l-5-5zM8 9l7 7M10 21h11"/></svg>
                    </button>
                </div>
                <pre tabindex="0" aria-label="Standard error" id="stderr${index}"></pre>
                <div class="debug-limit" hidden>Showing the first 64 KiB of debug output.</div>
            </section>
            <div class="error-box" id="errorBox${index}">
                <strong id="errorTitle${index}">Diagnostics</strong>
                <pre id="errorPre${index}"></pre>
            </div>
            <div class="verdict-banner" id="verdictText${index}" role="status"></div>
        </div>
    </article>`;
}

export function getHtml(
    samples: any[],
    meta?: HtmlMeta
): string {
    const safeSamples = Array.isArray(samples) ? samples : [];
    const hasProblem = meta?.hasProblem ?? safeSamples.length > 0;
    const title = meta?.title?.trim() || (hasProblem ? 'Testcases' : 'Universal CPH');
    const url = meta?.url?.trim() || '';
    const task = taskInfo(url);
    const site = task?.platform ?? 'AtCoder';
    const python = meta?.language === 'python';

    let cards = '';
    for (let i = 0; i < safeSamples.length; i++) {
        cards += renderCard(i, safeSamples[i]?.input ?? '', safeSamples[i]?.output ?? '', python);
    }

    const urlHtml = url
        ? `<button type="button" class="problem-link" aria-label="Open problem on ${site}" id="openProblemBtn" data-url="${escapeHtml(url)}" title="Open problem on ${site}">

                ${ICONS.external}
           </button>`
        : '';

    const emptyHeading = hasProblem ? 'No cases yet' : 'Start with a problem';
    const emptyBody = hasProblem
        ? 'Add an input and the output you expect.'
        : 'Click the Universal CPH icon on an AtCoder, Codeforces, CodeChef or CSES problem, or add a case for a local C++ or Python file.';

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>${styles}</style>
</head>
<body data-revision="${meta?.revision ?? 0}" data-problem-url="${escapeHtml(url)}" data-site="${site}">
    <div class="app">
        <header class="topbar">
            <div class="topbar-head">
                <div class="brand-block">
                    <div class="brand-icon">${ICONS.logo}</div><div class="identity">
                    <h1 class="problem-title" title="${escapeHtml(title)}">${escapeHtml(title)}</h1>
                    ${meta?.subtitle ? `<div class="subtitle" title="${escapeHtml(meta.subtitle)}">${escapeHtml(meta.subtitle)}</div>` : ''}</div>
                </div>
                <button id="limitBtn" type="button" data-ms="${resolveLimit(meta?.timeLimitMs)}"
                    title="${url ? 'Change local time limit for this task' : 'Change default local time limit'}">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
                    <span>${resolveLimit(meta?.timeLimitMs) / 1000} s</span>
                </button>
                ${urlHtml}
            </div>

            <button type="button" id="contestClock" hidden>
                <span id="clockName"></span>
                <span id="clockPhase"></span>
                <strong id="clockTime" role="timer" aria-live="off"></strong>
                <span id="clockTrack" aria-hidden="true"><i></i></span>
            </button>
            <div class="actions-primary">
                <button type="button" class="btn-primary" id="runAllBtn">
                    ${ICONS.play}
                    <span>Run All</span>
                </button>
                <button type="button" class="btn-submit" id="submitBtn" ${url ? `title="Submit to ${site}"` : 'disabled title="Import a problem to submit"'}>
                    ${ICONS.send}
                    <span>Submit</span>
                </button>
            </div>

            <div class="solution-options">
                ${meta?.canSwitchLanguage ? `<select id="solutionLanguage" aria-label="Solution language"
                    title="Open or create a solution for this task">
                    <option value="cpp"${python ? '' : ' selected'}>C++</option>
                    <option value="python"${python ? ' selected' : ''}>Python 3</option>
                </select>` : python ? '<span>Python 3</span>' : ''}
                ${python ? '<button type="button" id="pythonSettings">Python settings</button>' : `
                <button type="button" id="onlineJudgeBtn" role="switch" aria-checked="${meta?.onlineJudge === true}"
                    title="Compile your solution locally with -DONLINE_JUDGE and without LOCAL. Does not submit code.">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                        <circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>
                    </svg>
                    Online Judge
                    <span aria-hidden="true">${meta?.onlineJudge ? 'On' : 'Off'}</span>
                    <i aria-hidden="true"></i>
                </button>`}
            </div>

            <section id="official" aria-label="${site} submission" hidden>
                <div class="official-heading">
                    <span id="officialHeading">${site} submission</span>
                    <button type="button" id="officialLink">View ${ICONS.external}</button>
                </div>
                <div class="official-result" role="status" aria-live="polite" aria-atomic="true">
                    <span id="officialMark" aria-hidden="true"></span>
                    <strong id="officialStatus"></strong>
                    <span id="officialProgress"></span>
                    <button type="button" id="cancelTracking" hidden>Cancel tracking</button>
                </div>
                <div id="officialNote" hidden></div>
            </section>

        </header>

        <details id="history" hidden>
            <summary>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2"/></svg>
                Submissions <span id="historyCount"></span>${ICONS.chevron}
            </summary>
            <div class="history-filter" role="group" aria-label="Filter submission history">
                <button id="historyTask" type="button">This problem</button>
                <button id="historyAll" type="button">Workspace</button>
            </div>
            <section id="analytics" aria-label="Submission statistics" hidden>
                <div class="stats-heading">
                    <strong>Statistics</strong>
                    <select aria-label="Statistics period" id="statsPeriod">
                        <option value="all">Saved history</option>
                        <option value="week">Last 7 days</option>
                        <option value="month">Last 30 days</option>
                    </select>
                </div>
                <div id="statsBody">
                    <div class="stats-values">
                        <div><strong id="statsRate"></strong><span>AC rate</span></div>
                        <div><strong id="statsSecond"></strong><span id="statsSecondLabel"></span></div>
                        <div><strong id="statsThird"></strong><span id="statsThirdLabel"></span></div>
                    </div>
                    <div id="statsNote"></div>
                    <div class="stats-heading"><span id="activityLabel"></span><span id="activityTotal"></span></div>
                    <div id="activityBars" role="img"></div>
                    <div class="stats-heading"><span id="activityStart"></span><span class="stats-key"><i></i>AC <i></i>Other</span><span>Today</span></div>
                    <div id="verdictFilters" role="group" aria-label="Filter submissions by verdict"></div>
                </div>
            </section>
            <div id="historyList"></div>
            <p id="historyEmpty"></p>
            <button id="contestHistory" type="button" data-url="${escapeHtml(task?.mine ?? '')}" hidden>My submissions on ${site} ${ICONS.external}</button>
        </details>

        <details id="stress" hidden>
            <summary>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M8 14h8"/></svg>
                Stress test <span id="stressBadge"></span>${ICONS.chevron}
            </summary>
            <form id="stressForm">
                <p>Generate one input per seed and compare this solution with brute force.</p>
                <button type="button" data-role="generator">Generator <strong>Choose file</strong></button>
                <button type="button" data-role="reference">Brute force <strong>Choose file</strong></button>
                <p>The generator reads a seed from stdin and prints one test case.</p>
                <div class="stress-fields">
                    <label>First seed<input id="stressSeed" type="number" required min="0" max="2147483647" value="1"></label>
                    <label>Tests<input id="stressCount" type="number" required min="1" max="10000" value="100"></label>
                </div>
                <button id="stressStart" type="submit" disabled>${ICONS.play} Start stress test</button>
            </form>
            <div id="stressResult" hidden>
                <progress id="stressProgress" value="0" max="100"></progress>
                <div id="stressStatus" role="status"></div>
                <div id="stressDetails"></div>
                <button id="stressSave" type="button" hidden>${ICONS.plus} Add as test case</button>
                <button id="stressReplay" type="button" hidden>${ICONS.play} Replay seed</button>
            </div>
        </details>

        <section id="tools" aria-label="Local tests">
            <div class="toolbar">
                <strong>Test cases <span id="summaryTotal">${safeSamples.length}</span></strong>
                <button id="addBtn">${ICONS.plus} New case</button>
                <button id="toggleAllBtn" aria-label="Expand all" title="Expand all">${ICONS.expand}</button>
            </div>
            <div class="summary" role="status">
                <span><b id="summaryAc">0</b> passed</span>
                <span><b id="summaryFail">0</b> failed</span>
                <span id="summaryCancelled" hidden><b id="cancelledCount">0</b> cancelled</span>
                <span><b id="summaryPending">${safeSamples.length}</b> pending</span>
            </div>
            <div id="segments" aria-hidden="true"></div>
        </section>

        <main class="cases-list" id="casesList">
            ${cards}
        </main>

        <div class="empty-state${safeSamples.length === 0 ? ' visible' : ''}" id="emptyState">
            <div class="illustration" aria-hidden="true"><i></i><i></i><i></i>${ICONS.play}</div>
            <h3>${emptyHeading}</h3>
            <p>${emptyBody}</p>
            <button type="button" class="btn-primary" id="emptyAddBtn">
                ${ICONS.plus}
                <span>New case</span>
            </button>
        </div>
    </div>

    <template id="caseTemplate">${renderCard("__INDEX__", "", "", python)}</template>
    <template id="submissionRow">
        <button type="button" class="submission">
            <span class="submission-badge"></span>
            <span class="submission-name"></span>
            <time></time>
            <span class="submission-meta"></span>
            ${ICONS.external}
        </button>
    </template>
    <div class="toast" id="toast" role="status"><span></span><button hidden>Undo</button></div>

    <script>${script}</script>
</body>
</html>`;
}
