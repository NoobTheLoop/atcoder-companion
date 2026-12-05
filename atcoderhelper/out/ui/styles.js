"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.styles = void 0;
exports.styles = `
:root {
    --bg: var(--vscode-sideBar-background, #0b1120);
    --surface: var(--vscode-editor-background, #111827);
    --surface-elevated: var(--vscode-editorWidget-background, #172033);
    --surface-input: var(--vscode-input-background, #070b14);
    --border: var(--vscode-panel-border, rgba(148, 163, 184, 0.16));
    --border-hover: rgba(148, 163, 184, 0.34);
    --text: var(--vscode-foreground, #e2e8f0);
    --muted: var(--vscode-descriptionForeground, #94a3b8);
    --font-sans: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif);
    --font-mono: var(--vscode-editor-font-family, 'JetBrains Mono', 'Cascadia Code', 'Fira Code', Consolas, monospace);

    --accent: #6366f1;
    --accent-hover: #4f46e5;
    --accent-soft: rgba(99, 102, 241, 0.16);

    --ac: #10b981;
    --ac-soft: rgba(16, 185, 129, 0.15);
    --ac-border: rgba(16, 185, 129, 0.4);

    --wa: #f43f5e;
    --wa-soft: rgba(244, 63, 94, 0.15);
    --wa-border: rgba(244, 63, 94, 0.4);

    --tle: #f59e0b;
    --tle-soft: rgba(245, 158, 11, 0.15);
    --tle-border: rgba(245, 158, 11, 0.4);

    --run: #38bdf8;
    --run-soft: rgba(56, 189, 248, 0.15);
    --run-border: rgba(56, 189, 248, 0.4);

    --waiting-soft: rgba(148, 163, 184, 0.12);
    --waiting-border: rgba(148, 163, 184, 0.24);
}

* {
    box-sizing: border-box;
}

body {
    margin: 0;
    padding: 0 10px 24px;
    background: var(--bg);
    color: var(--text);
    font-family: var(--font-sans);
    font-size: 12.5px;
    line-height: 1.45;
    overflow-x: hidden;
    -webkit-font-smoothing: antialiased;
}

.app {
    width: 100%;
    max-width: 760px;
    margin: 0 auto;
}

/* =========================
   CPH-STYLE STICKY SIDEBAR HEADER
========================= */
.topbar {
    position: sticky;
    top: 0;
    z-index: 20;
    margin: 0 -10px 10px;
    padding: 10px 10px 8px;
    background: color-mix(in srgb, var(--bg) 92%, transparent);
    backdrop-filter: blur(8px);
    border-bottom: 1px solid var(--border);
}

.topbar-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
}

.brand-block {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex: 1;
}

.brand-icon {
    width: 24px;
    height: 24px;
    border-radius: 6px;
    background: linear-gradient(135deg, #6366f1 0%, #10b981 100%);
    color: #ffffff;
    font-weight: 800;
    font-size: 10px;
    letter-spacing: 0.04em;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
}

.problem-title {
    margin: 0;
    font-size: 13px;
    font-weight: 700;
    color: var(--text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.problem-link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: #818cf8;
    background: transparent;
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 3px 7px;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    flex-shrink: 0;
}

.problem-link:hover {
    color: #a5b4fc;
    border-color: var(--border-hover);
    background: var(--waiting-soft);
}

.problem-link svg {
    width: 11px;
    height: 11px;
}

.actions-primary {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
}

.actions-secondary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    margin-top: 7px;
    flex-wrap: wrap;
}

.actions-secondary-left {
    display: flex;
    align-items: center;
    gap: 5px;
}

/* =========================
   BUTTONS
========================= */
button {
    font-family: inherit;
    font-size: 12px;
    font-weight: 600;
    border-radius: 7px;
    border: 1px solid transparent;
    padding: 6px 10px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    transition: background 0.15s ease, border-color 0.15s ease, transform 0.1s ease, opacity 0.15s ease;
    white-space: nowrap;
}

button:active:not(:disabled) {
    transform: translateY(1px);
}

button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
}

button svg {
    width: 13px;
    height: 13px;
    flex-shrink: 0;
}

.btn-primary {
    background: var(--accent);
    color: #ffffff;
    box-shadow: 0 2px 6px rgba(99, 102, 241, 0.25);
}

.btn-primary:hover:not(:disabled) {
    background: var(--accent-hover);
}

.btn-submit {
    background: linear-gradient(135deg, #10b981 0%, #059669 100%);
    color: #ffffff;
    box-shadow: 0 2px 6px rgba(16, 185, 129, 0.25);
}

.btn-submit:hover:not(:disabled) {
    filter: brightness(1.06);
}

.btn-compact {
    background: var(--surface-elevated);
    color: var(--text);
    border-color: var(--border);
    padding: 4px 8px;
    font-size: 11px;
    border-radius: 6px;
}

.btn-compact:hover:not(:disabled) {
    border-color: var(--border-hover);
    background: color-mix(in srgb, var(--surface-elevated) 85%, var(--text) 15%);
}

.btn-compact svg {
    width: 11px;
    height: 11px;
}

.btn-ghost-compact {
    background: transparent;
    color: var(--muted);
    border-color: var(--border);
    padding: 4px 8px;
    font-size: 11px;
    border-radius: 6px;
}

.btn-ghost-compact:hover:not(:disabled) {
    color: var(--text);
    background: var(--waiting-soft);
    border-color: var(--border-hover);
}

.btn-ghost-compact svg {
    width: 11px;
    height: 11px;
}

.btn-run-case {
    background: var(--accent-soft);
    color: #a5b4fc;
    border-color: rgba(99, 102, 241, 0.32);
    padding: 4px 7px;
    font-size: 11px;
    border-radius: 6px;
}

.btn-run-case:hover:not(:disabled) {
    background: var(--accent);
    color: #ffffff;
    border-color: var(--accent);
}

.btn-run-case svg {
    width: 11px;
    height: 11px;
}

.btn-delete-case {
    background: transparent;
    color: var(--muted);
    border-color: transparent;
    padding: 4px 5px;
    border-radius: 6px;
}

.btn-delete-case:hover:not(:disabled) {
    background: var(--wa-soft);
    color: var(--wa);
    border-color: var(--wa-border);
}

.btn-delete-case svg {
    width: 12px;
    height: 12px;
}

/* =========================
   COMPACT SUMMARY & PROGRESS
========================= */
.summary-pills {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-wrap: wrap;
}

.summary-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 6px;
    border-radius: 999px;
    font-size: 10.5px;
    font-weight: 600;
    background: var(--surface);
    border: 1px solid var(--border);
    color: var(--muted);
}

.summary-pill strong {
    color: var(--text);
    font-family: var(--font-mono);
}

.dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--muted);
}

.dot-ac { background: var(--ac); }
.dot-fail { background: var(--wa); }
.dot-pending { background: #64748b; }

.progress-track {
    width: 100%;
    height: 2.5px;
    border-radius: 999px;
    background: var(--waiting-soft);
    margin-top: 7px;
    overflow: hidden;
    opacity: 0;
    transition: opacity 0.2s ease;
}

.progress-track.active {
    opacity: 1;
}

.progress-fill {
    height: 100%;
    width: 0%;
    border-radius: 999px;
    background: linear-gradient(90deg, var(--accent), var(--ac));
    transition: width 0.25s ease;
}

/* =========================
   TESTCASE CARDS (CPH COMPACT)
========================= */
.cases-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.card {
    position: relative;
    background: var(--surface);
    border: 1px solid var(--border);
    border-left: 3px solid #475569;
    border-radius: 9px;
    overflow: hidden;
    transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.card:hover {
    border-color: var(--border-hover);
}

.card[data-status="waiting"] { border-left-color: #475569; }
.card[data-status="running"] { border-left-color: var(--run); box-shadow: 0 0 0 1px var(--run-border); }
.card[data-status="ac"]      { border-left-color: var(--ac); }
.card[data-status="wa"]      { border-left-color: var(--wa); }
.card[data-status="tle"]     { border-left-color: var(--tle); }
.card[data-status="ce"],
.card[data-status="re"]      { border-left-color: var(--wa); }

.card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
    padding: 8px 9px;
    cursor: pointer;
    user-select: none;
    background: color-mix(in srgb, var(--surface-elevated) 35%, transparent);
    transition: background 0.15s ease;
}

.card-header:hover {
    background: color-mix(in srgb, var(--surface-elevated) 75%, transparent);
}

.card-title-group {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
}

.chevron {
    width: 14px;
    height: 14px;
    color: var(--muted);
    transition: transform 0.18s ease;
    flex-shrink: 0;
}

.card.open .chevron {
    transform: rotate(90deg);
    color: var(--text);
}

.card-title {
    margin: 0;
    font-size: 12.5px;
    font-weight: 700;
    color: var(--text);
    white-space: nowrap;
}

.card-controls {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
}

.time-badge {
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--muted);
    padding: 1px 5px;
    border-radius: 5px;
    background: var(--surface-input);
    border: 1px solid var(--border);
    display: none;
}

.time-badge.visible {
    display: inline-flex;
    align-items: center;
}

.status-badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 7px;
    border-radius: 999px;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.02em;
    border: 1px solid var(--waiting-border);
    background: var(--waiting-soft);
    color: var(--muted);
}

.card[data-status="running"] .status-badge {
    background: var(--run-soft);
    border-color: var(--run-border);
    color: var(--run);
}

.card[data-status="ac"] .status-badge {
    background: var(--ac-soft);
    border-color: var(--ac-border);
    color: var(--ac);
}

.card[data-status="wa"] .status-badge,
.card[data-status="ce"] .status-badge,
.card[data-status="re"] .status-badge {
    background: var(--wa-soft);
    border-color: var(--wa-border);
    color: var(--wa);
}

.card[data-status="tle"] .status-badge {
    background: var(--tle-soft);
    border-color: var(--tle-border);
    color: var(--tle);
}

/* =========================
   CARD BODY & STACKED IO
========================= */
.card-body {
    display: none;
    padding: 10px;
    border-top: 1px solid var(--border);
    gap: 9px;
    flex-direction: column;
}

.card.open .card-body {
    display: flex;
}

.io-block {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.io-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 9px;
}

@media (min-width: 520px) {
    .io-grid {
        grid-template-columns: 1fr 1fr;
    }
}

.io-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
}

.io-label {
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
}

.copy-btn {
    background: transparent;
    color: var(--muted);
    border: 1px solid transparent;
    padding: 1px 6px;
    border-radius: 5px;
    font-size: 10.5px;
    font-weight: 600;
}

.copy-btn:hover {
    color: var(--text);
    background: var(--waiting-soft);
    border-color: var(--border);
}

.copy-btn svg {
    width: 11px;
    height: 11px;
}

textarea {
    width: 100%;
    min-height: 62px;
    background: var(--surface-input);
    color: var(--text);
    font-family: var(--font-mono);
    font-size: 12px;
    line-height: 1.4;
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 7px 9px;
    resize: vertical;
    outline: none;
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

textarea:focus {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px var(--accent-soft);
}

textarea[readonly] {
    opacity: 0.95;
}

.card[data-status="ac"] textarea.actual-box {
    border-color: var(--ac-border);
}

.card[data-status="wa"] textarea.actual-box {
    border-color: var(--wa-border);
}

/* =========================
   ERROR DIAGNOSTICS & VERDICT
========================= */
.error-box {
    display: none;
    flex-direction: column;
    gap: 4px;
    padding: 8px 10px;
    border-radius: 6px;
    background: var(--wa-soft);
    border: 1px solid var(--wa-border);
}

.error-box.visible {
    display: flex;
}

.error-title {
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--wa);
}

.error-pre {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 11.5px;
    line-height: 1.38;
    color: var(--text);
    white-space: pre-wrap;
    word-break: break-word;
    max-height: 140px;
    overflow-y: auto;
}

.verdict-banner {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 6px 9px;
    border-radius: 6px;
    font-size: 11.5px;
    font-weight: 600;
    background: var(--waiting-soft);
    border: 1px solid var(--waiting-border);
    color: var(--muted);
}

.card[data-status="running"] .verdict-banner {
    background: var(--run-soft);
    border-color: var(--run-border);
    color: var(--run);
}

.card[data-status="ac"] .verdict-banner {
    background: var(--ac-soft);
    border-color: var(--ac-border);
    color: var(--ac);
}

.card[data-status="wa"] .verdict-banner,
.card[data-status="ce"] .verdict-banner,
.card[data-status="re"] .verdict-banner {
    background: var(--wa-soft);
    border-color: var(--wa-border);
    color: var(--wa);
}

.card[data-status="tle"] .verdict-banner {
    background: var(--tle-soft);
    border-color: var(--tle-border);
    color: var(--tle);
}

.verdict-meta {
    font-family: var(--font-mono);
    font-size: 10.5px;
    opacity: 0.9;
    flex-shrink: 0;
}

/* =========================
   EMPTY STATE & TOAST
========================= */
.empty-state {
    display: none;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 8px;
    padding: 28px 14px;
    border: 1px dashed var(--border-hover);
    border-radius: 10px;
    background: var(--surface);
    color: var(--muted);
}

.empty-state.visible {
    display: flex;
}

.empty-state h3 {
    margin: 0;
    font-size: 13px;
    color: var(--text);
}

.empty-state p {
    margin: 0;
    font-size: 11.5px;
    line-height: 1.45;
}

.toast {
    position: fixed;
    left: 10px;
    right: 10px;
    bottom: 10px;
    z-index: 50;
    padding: 8px 12px;
    border-radius: 8px;
    background: var(--surface-elevated);
    color: var(--text);
    border: 1px solid var(--border-hover);
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35);
    font-size: 11.5px;
    font-weight: 600;
    text-align: center;
    opacity: 0;
    transform: translateY(8px);
    pointer-events: none;
    transition: opacity 0.18s ease, transform 0.18s ease;
}

.toast.show {
    opacity: 1;
    transform: translateY(0);
}

.toast.toast-success {
    border-color: var(--ac-border);
    color: var(--ac);
}

.toast.toast-error {
    border-color: var(--wa-border);
    color: var(--wa);
}

@keyframes spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
}

.spin {
    animation: spin 0.9s linear infinite;
}
`;
//# sourceMappingURL=styles.js.map