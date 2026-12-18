export const styles = `
:root {
    color-scheme: dark;
    --bg: var(--vscode-sideBar-background, #13151b);
    --text: var(--vscode-foreground, #ebedf5);
    --muted: color-mix(in srgb, var(--text) 69%, var(--bg));
    --line: color-mix(in srgb, var(--text) 14%, var(--bg));
    --panel: color-mix(in srgb, var(--bg) 96%, var(--text));
    --field: color-mix(in srgb, var(--bg) 82%, black);
    --hover: color-mix(in srgb, var(--text) 9%, transparent);
    --mint: #66e2bd;
    --accent: #b4afff;
    --ac: #66e2bd;
    --wa: #ff909a;
    --tle: #ffcb79;
    --font-mono: var(--vscode-editor-font-family, Consolas, monospace);
}
body.vscode-light, body.vscode-high-contrast-light {
    color-scheme: light;
    --line: color-mix(in srgb, var(--text) 17%, var(--bg));
    --muted: color-mix(in srgb, var(--text) 72%, var(--bg));
    --hover: color-mix(in srgb, var(--text) 8%, transparent);
    --field: color-mix(in srgb, var(--bg) 28%, white);
    --panel: color-mix(in srgb, var(--bg) 44%, white);
    --mint: #087960;
    --accent: #5144b7;
    --ac: #087256;
    --wa: #b62541;
    --tle: #8b5200;
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body {
    background: var(--bg);
    color: var(--text);
    font: 13px/1.4 var(--vscode-font-family, 'Segoe UI', sans-serif);
    margin: 0;
    padding: 0 12px 48px;
}
.app { max-width: 760px; margin: auto; }
button {
    background: transparent;
    border: 1px solid transparent;
    border-radius: 6px;
    font: inherit;
    font-size: 12px;
    font-weight: 550;
    color: var(--muted);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 4px;
    cursor: pointer;
    transition: background-color .13s, color .13s, transform .13s;
}
button:hover:enabled { background-color: var(--hover); color: var(--text); }
button:active:enabled { transform: translateY(1px); }
button:disabled { opacity: .48; cursor: default; }
:focus-visible { outline: 2px solid var(--vscode-focusBorder, var(--accent)); outline-offset: 1px; }
svg { width: 15px; height: 15px; flex-shrink: 0; }
.topbar { padding: 13px 0 12px; background: var(--bg); z-index: 2; border-bottom: 1px solid var(--line); }
@media (min-height: 610px) { .topbar { position: sticky; top: 0; } }
.topbar-head, .brand-block, .toolbar, .io-header, .card-header, .case-toggle, .summary {
    display: flex; align-items: center;
}
.topbar-head, .io-header { justify-content: space-between; }
.brand-block, .identity { min-width: 0; }
.brand-block { gap: 9px; }
.brand-icon {
    flex: none; width: 34px; height: 34px; display: grid; place-items: center;
    color: var(--mint); border-radius: 10px;
    background: color-mix(in srgb, var(--mint) 12%, transparent);
    border: 1px solid color-mix(in srgb, var(--mint) 22%, transparent);
}
.brand-icon svg { width: 26px; height: 26px; }
.problem-title, .subtitle { margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.problem-title { font-size: 16px; letter-spacing: -.3px; font-weight: 650; }
.subtitle { font-size: 12px; color: var(--muted); }
#limitBtn {
    margin-left: auto; padding: 4px 6px;
    white-space: nowrap; font-variant-numeric: tabular-nums;
    background: var(--panel); border-color: var(--line);
}
#limitBtn:hover:enabled { color: var(--mint); }
#limitBtn svg { width: 13px; height: 13px; }
.brand-block { padding-right: 6px; }
.problem-link { font-size: 11px; color: var(--accent); margin-left: 5px; }
.problem-link svg { width: 13px; height: 13px; }
#contestClock {
    --clock: var(--mint);
    display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 5px 7px;
    width: 100%; margin: 10px 0 -3px; padding: 6px 8px;
    background: var(--panel); border-color: var(--line); font-size: 11px;
}
#contestClock:hover { border-color: var(--clock); }
#contestClock[data-phase="upcoming"] { --clock: var(--accent); }
#contestClock[data-phase="ended"] { --clock: var(--muted); }
#contestClock[data-phase="paused"] { --clock: var(--tle); }
#contestClock.urgent { --clock: var(--wa); }
#clockName { text-align: left; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#clockTime { font: 600 13px var(--font-mono); color: var(--clock); font-variant-numeric: tabular-nums; }
#clockTrack { grid-column: 1 / -1; height: 3px; border-radius: 4px; background: var(--line); overflow: hidden; }
#clockTrack i { display: block; height: 100%; background: var(--clock); }
#contestClock[data-phase="upcoming"] #clockTrack, #contestClock[data-phase="ended"] #clockTrack { display: none; }
.actions-primary { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 13px; }
#onlineJudgeBtn {
    width: 100%; margin: 7px 0 -5px; padding: 6px 5px; gap: 7px;
    justify-content: flex-start; text-align: left;
}
#onlineJudgeBtn span { margin-left: auto; font-size: 11px; }
#onlineJudgeBtn i {
    display: flex; flex: none; width: 28px; height: 16px; padding: 2px;
    border-radius: 10px; border: 1px solid currentColor;
}
#onlineJudgeBtn i::before {
    content: ""; width: 10px; height: 10px; border-radius: 50%; background: currentColor;
}
#onlineJudgeBtn[aria-checked="true"] { color: var(--mint); }
#onlineJudgeBtn[aria-checked="true"] i { background: var(--mint); }
#onlineJudgeBtn[aria-checked="true"] i::before { background: var(--bg); transform: translateX(12px); }
@media (prefers-reduced-motion: no-preference) {
    #onlineJudgeBtn i::before { transition: transform .14s ease; }
}
.btn-primary, .btn-submit { min-height: 34px; font-size: 13px; font-weight: 600; border-radius: 8px; padding: 6px 9px; gap: 7px; }
#runAllBtn.stop, #runAllBtn.stop:hover:enabled {
    color: var(--wa); background: color-mix(in srgb, var(--wa) 12%, var(--bg));
    border-color: color-mix(in srgb, var(--wa) 42%, var(--line));
}
#runAllBtn.stop:hover:enabled { background: color-mix(in srgb, var(--wa) 20%, var(--bg)); }
[data-status="cancelled"] { --tone: var(--muted); }
.btn-primary { background: var(--mint); color: #09251d; }
.vscode-light .btn-primary, .vscode-high-contrast-light .btn-primary { color: white; }
.btn-primary:hover:enabled { background: var(--mint); color: var(--bg); filter: brightness(1.07); }
.btn-submit, .btn-run-case {
    color: var(--accent); background: color-mix(in srgb, var(--accent) 10%, transparent);
    border-color: color-mix(in srgb, var(--accent) 28%, transparent);
}
.btn-submit:hover:enabled, .btn-run-case:hover:enabled { color: var(--accent); background: color-mix(in srgb, var(--accent) 19%, transparent); }
#tools { margin: 12px 0 14px; }
.toolbar { gap: 4px; flex-wrap: wrap; }
.toolbar strong { font-weight: 600; margin-right: auto; }
#summaryTotal { margin-left: 3px; color: var(--muted); font-size: 11px; font-weight: 500; }
#addBtn { color: var(--mint); padding-inline: 6px; }
#toggleAllBtn { border: 1px solid var(--line); }
.expanded svg { transform: scaleY(.68); }
.summary { flex-wrap: wrap; gap: 2px 13px; font-size: 11px; color: var(--muted); margin: 7px 0; }
.summary b { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
#summaryAc { color: var(--ac); }
#summaryFail { color: var(--wa); }
#segments { display: flex; gap: 3px; height: 4px; overflow: hidden; }
#segments i { flex: 1; border-radius: 3px; background: var(--tone, var(--line)); }
[data-status="ac"] { --tone: var(--ac); }
[data-status="wa"], [data-status="ce"], [data-status="re"] { --tone: var(--wa); }
[data-status="tle"], [data-status="ole"] { --tone: var(--tle); }
[data-status="running"] { --tone: var(--accent); }
.cases-list { display: grid; gap: 8px; grid-template-columns: minmax(0, 1fr); }
.card {
    background: var(--panel); border: 1px solid var(--line); border-radius: 10px;
    scroll-margin-top: 220px;
}
.card.open { border-color: color-mix(in srgb, var(--tone, var(--accent)) 30%, var(--line)); }
.card-header { padding: 7px 6px; gap: 4px; flex-wrap: wrap; cursor: pointer; }
.case-toggle { padding: 4px 2px; color: var(--text); justify-content: start; flex: 1; white-space: nowrap; font-size: 13px; font-weight: 600; }
.chevron { color: var(--muted); width: 13px; transition: transform .16s; }
.open .chevron { transform: rotate(90deg); color: var(--tone, var(--accent)); }
.time-badge { display: none; color: var(--muted); font: 11px var(--font-mono); }
.time-badge.visible { display: inline; }
.status-badge { font-size: 11px; color: var(--tone, var(--muted)); margin-right: 3px; font-weight: 500; }
.card:not([data-status=waiting]) .status-badge {
    border-radius: 5px; background: color-mix(in srgb, var(--tone) 12%, transparent);
    font-weight: 650; padding: 2px 6px;
}
.btn-run-case, .btn-delete-case { width: 27px; height: 27px; }
.btn-delete-case:hover:enabled { color: var(--wa); }
.card-body { display: none; padding: 6px 11px 12px; }
.open .card-body { display: grid; grid-template-columns: minmax(0,1fr); gap: 10px; }
.io-grid { display: grid; gap: 9px; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 315px) { .io-grid { grid-template-columns: repeat(2,minmax(0,1fr)); } }
.io-header { color: var(--muted); font-size: 11.5px; font-weight: 550; margin-bottom: 3px; }
.copy-btn { padding: 3px; }
.copy-btn svg { width: 13px; height: 13px; }
textarea {
    display: block; background: var(--field); color: var(--text);
    border: 1px solid var(--line); border-radius: 6px; padding: 8px;
    width: 100%; min-height: 52px; max-height: 38vh; field-sizing: content;
    font: 12px/1.5 var(--font-mono); resize: vertical; tab-size: 4;
    scroll-margin-top: 220px;
}
textarea::placeholder { color: var(--muted); font-family: var(--vscode-font-family, 'Segoe UI', sans-serif); font-size: 11px; }
textarea:focus { border-color: var(--accent); outline: 2px solid color-mix(in srgb, var(--accent) 17%, transparent); }
.card:not([data-status=running]) textarea[readonly] { border-color: color-mix(in srgb, var(--tone, var(--line)) 50%, var(--line)); }
.verdict-banner { color: var(--tone); font-size: 12px; overflow-wrap: anywhere; }
.verdict-banner:empty, [data-status=waiting] .verdict-banner { display: none; }
.debug {
    min-width: 0;
    background: var(--field);
    border: 1px solid var(--line);
    border-radius: 7px;
    overflow: hidden;
}
.debug-bar {
    display: flex;
    align-items: center;
    gap: 3px;
    padding: 4px 6px;
    background: color-mix(in srgb, var(--accent) 7%, var(--panel));
}
.debug-toggle {
    flex: 1;
    justify-content: flex-start;
    color: var(--text);
    gap: 6px;
}
.debug-toggle > svg:first-child { color: var(--accent); }
.debug-toggle span { color: var(--muted); font: 11px var(--font-mono); }
.debug-toggle .chevron { color: var(--muted); }
.debug-toggle[aria-expanded="false"] .chevron { transform: none; }
.debug-bar .copy-btn, .debug-clear { padding: 4px; }
.debug pre {
    margin: 0;
    padding: 8px 10px;
    max-height: min(190px, 30vh);
    overflow: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    tab-size: 4;
    user-select: text;
    font: 12px/1.55 var(--font-mono);
}
.debug pre:focus-visible { outline-offset: -2px; }
.debug pre:empty::before { content: "Log cleared"; color: var(--muted); }
.debug-limit { padding: 6px 9px; font-size: 11px; color: var(--tle); }
.card[data-status="running"] .debug-toggle strong::after {
    content: "";
    display: inline-block;
    margin: 0 0 2px 5px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--mint);
}
.error-box { display: none; color: var(--wa); font-size: 12px; min-width: 0; }
.error-box.visible { display: block; }
.error-box pre { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 170px; overflow: auto; color: var(--text); margin: 6px 0 0; user-select: text; }
.empty-state { display: none; text-align: center; margin: 40px auto; max-width: 260px; }
.empty-state.visible { display: block; }
.empty-state h3 { margin: 16px 0 5px; font-size: 15px; }
.empty-state p { margin: 0 0 18px; color: var(--muted); line-height: 1.55; }
.illustration { margin: auto; width: 74px; padding: 10px; border-radius: 9px; border: 1px solid var(--line); background: var(--panel); position: relative; transform: rotate(-6deg); }
.illustration i { display: block; background: var(--accent); border-radius: 4px; width: 65%; height: 4px; margin: 5px 0; }
.illustration i:nth-child(2) { width: 85%; opacity: .5; }
.illustration i:nth-child(3) { width: 44%; }
.illustration svg { position: absolute; bottom: -7px; right: -8px; border-radius: 50%; background: var(--mint); color: var(--bg); padding: 6px; width: 26px; height: 26px; }
.toast {
    position: fixed; bottom: 12px; left: 12px; right: 12px; z-index: 4; display: none;
    padding: 10px 12px; border-radius: 8px; background: var(--vscode-notifications-background, var(--panel));
    box-shadow: 0 5px 20px #0003; border: 1px solid var(--line); font-size: 12px;
}
.toast.show { display: flex; align-items: center; justify-content: space-between; }
.toast button { color: var(--mint); }
.toast-error { border-color: var(--wa); }
@keyframes spin { to { transform: rotate(360deg); } }
.spin { animation: spin .9s linear infinite; }
@media (max-width: 255px) {
    body { padding-inline: 7px; }
    .problem-link span { display: none; }
    .card-header { gap: 2px; }
    .summary { column-gap: 7px; }
    .case-toggle { font-size: 12px; gap: 2px; }
    .btn-primary, .btn-submit { font-size: 12px; padding-inline: 4px; }
}
@media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
body.vscode-high-contrast, body.vscode-high-contrast-light { --line: var(--vscode-contrastBorder, currentColor); }
:is(#history, #stress) { border-bottom: 1px solid var(--line); }
:is(#history, #stress) summary {
    list-style: none; display: flex; align-items: center; gap: 7px;
    font-size: 12px; font-weight: 600; padding: 10px 0; cursor: pointer;
}
:is(#history, #stress) summary::-webkit-details-marker { display: none; }
:is(#history, #stress) summary:hover, :is(#history, #stress) summary > svg:first-child { color: var(--accent); }
#historyCount { color: var(--muted); font-size: 11px; font-weight: 500; }
:is(#history, #stress) .chevron { margin-left: auto; }
:is(#history, #stress)[open] .chevron { transform: rotate(90deg); }
#stress { --ink: var(--accent); }
#stress[data-state="passed"] { --ink: var(--ac); }
#stress[data-state="mismatch"], #stress[data-state="error"] { --ink: var(--wa); }
#stress[data-state="cancelled"] { --ink: var(--tle); }
#stressBadge { color: var(--ink); font-size: 11px; font-weight: 500; }
#stressForm { display: grid; gap: 6px; padding-bottom: 10px; }
#stressForm p { margin: 0 0 4px; font-size: 11px; color: var(--muted); line-height: 1.5; }
#stressForm button[data-role] {
    justify-content: space-between; border-color: var(--line); background: var(--panel);
    padding: 7px 9px; gap: 12px; white-space: nowrap; font-size: 12px; min-width: 0;
}
#stressForm button[data-role]:hover:enabled { border-color: var(--accent); }
#stressForm strong { overflow: hidden; text-overflow: ellipsis; color: var(--accent); font-weight: 500; }
.stress-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 5px; }
.stress-fields label { font-size: 11px; color: var(--muted); min-width: 0; }
.stress-fields input {
    margin-top: 4px; width: 100%; padding: 6px 8px; background: var(--field); color: var(--text);
    border: 1px solid var(--line); border-radius: 6px; font: 12px var(--font-mono);
}
#stressStart, #stressSave {
    color: var(--accent); background: color-mix(in srgb, var(--accent) 10%, transparent);
    border-color: color-mix(in srgb, var(--accent) 40%, transparent); padding: 7px; width: 100%;
}
#stressStart:hover:enabled, #stressSave:hover:enabled { background: var(--hover); }
#stressReplay { width: 100%; margin-top: 4px; }
#stressResult { padding-bottom: 10px; }
#stressStatus { font-size: 12px; color: var(--ink); font-weight: 600; overflow-wrap: anywhere; }
#stressProgress { width: 100%; height: 5px; accent-color: var(--ink); display: block; margin-bottom: 7px; }
#stressDetails { font-size: 11px; color: var(--muted); }
#stressDetails pre {
    padding: 8px; border-radius: 6px; background: var(--field); margin: 3px 0 8px;
    white-space: pre-wrap; overflow-wrap: anywhere; max-height: 140px; overflow: auto;
    font: 12px/1.45 var(--font-mono); color: var(--text); user-select: text;
}
#stressDetails div { margin-top: 7px; }
.history-filter {
    display: flex; background: var(--field); border-radius: 7px;
    border: 1px solid var(--line); padding: 2px; gap: 2px; margin-bottom: 5px;
}
.history-filter button { flex: 1; font-size: 11px; }
.history-filter button[aria-pressed="true"] {
    color: var(--text); background: var(--hover); border-color: var(--line);
}
#analytics { color: var(--muted); font-size: 11px; padding: 6px 0 8px; border-bottom: 1px solid var(--line); }
.stats-heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px; }
.stats-heading strong { font-size: 12px; color: var(--text); font-weight: 600; }
#statsPeriod {
    font: inherit; padding: 3px; color: var(--text); border-radius: 5px;
    background: var(--panel); border: 1px solid var(--line); cursor: pointer;
}
#statsPeriod option { color: var(--text); background: var(--bg); }
.stats-values { display: grid; grid-template-columns: repeat(3, 1fr); margin: 12px 0 6px; }
.stats-values > div { display: grid; padding-inline: 6px; align-content: start; min-width: 0; overflow-wrap: anywhere; }
.stats-values > div + div { border-left: 1px solid var(--line); }
.stats-values > div:first-child { padding-left: 0; }
.stats-values > div:last-child { padding-right: 0; }
.stats-values strong { font-size: clamp(13px, 4.7vw, 16px); font-weight: 600; font-variant-numeric: tabular-nums; color: var(--text); }
#statsRate { color: var(--ac); }
#statsNote { margin-bottom: 12px; }
.stats-key { display: inline-flex; align-items: center; gap: 4px; }
.stats-key i { width: 6px; height: 6px; border-radius: 2px; background: var(--ac); }
.stats-key i + i { background: var(--accent); margin-left: 4px; }
#activityBars { height: 42px; display: flex; gap: 2px; margin: 5px 0 2px; }
#activityBars span { flex: 1; display: flex; align-items: end; justify-content: center; }
#activityBars i { display: block; width: 100%; border-radius: 2px; background: var(--line); max-width: 26px; }
#activityBars i.active-day { display: flex; align-items: end; background: var(--accent); overflow: hidden; }
#activityBars i.active-day i { background: var(--ac); border-radius: 0; }
#activityBars span:hover { background: var(--hover); }
#verdictFilters { display: flex; gap: 4px; margin-top: 10px; flex-wrap: wrap; }
#verdictFilters button { font-size: 11px; padding: 3px 6px; border: 1px solid var(--line); font-variant-numeric: tabular-nums; }
#verdictFilters button[data-verdict="AC"] { color: var(--ac); }
#verdictFilters button[data-verdict="WA"] { color: var(--wa); }
#verdictFilters button[aria-pressed="true"] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent); }
#historyList { max-height: min(310px, 36vh); overflow-y: auto; }
#historyEmpty { color: var(--muted); font-size: 12px; margin: 12px 4px 16px; }
#contestHistory { width: 100%; color: var(--accent); font-size: 11px; margin: 4px 0 8px; }
#contestHistory svg { width: 11px; height: 11px; }
.submission {
    width: 100%; display: grid; grid-template-columns: auto minmax(0, 1fr) auto;
    text-align: left; padding: 8px 3px; gap: 2px 7px; --ink: var(--wa);
}
.submission:focus-visible { outline-offset: -2px; }
.submission[data-tone="pass"] { --ink: var(--ac); }
.submission[data-tone="notice"] { --ink: var(--tle); }
.submission[data-tone="pending"] { --ink: var(--accent); }
.submission-badge {
    grid-row: 1 / 3; min-width: 34px; max-width: 65px; overflow-wrap: anywhere;
    padding: 3px 4px; text-align: center; border-radius: 5px;
    background: color-mix(in srgb, var(--ink) 12%, transparent);
    color: var(--ink); font: bold 11px var(--font-mono);
}
.submission-name { color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.submission time, .submission-meta { font-size: 11px; font-weight: 400; }
.submission-meta { grid-column: 2 / 4; grid-row: 2; padding-right: 15px; overflow-wrap: anywhere; }
.submission svg { grid-column: 3; grid-row: 2; width: 11px; height: 11px; justify-self: end; }
.submission:hover .submission-name { color: var(--accent); }
#official {
    --ink: var(--accent);
    margin: 10px 0 0;
    padding: 8px 10px;
    background: var(--panel);
    border: 1px solid color-mix(in srgb, var(--ink) 32%, var(--line));
    border-radius: 8px;
}
#official[data-tone="pass"] { --ink: var(--vscode-testing-iconPassed, var(--ac)); }
#official[data-tone="fail"] { --ink: var(--vscode-testing-iconFailed, var(--wa)); }
#official[data-tone="notice"] { --ink: var(--vscode-editorWarning-foreground, var(--tle)); }
.official-heading, .official-result {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 7px;
}
.official-heading {
    font-size: 11px;
    color: var(--muted);
    justify-content: space-between;
}
#officialLink, #cancelTracking {
    padding: 1px 0;
    background: transparent;
    color: var(--accent);
    font-size: 11px;
    font-weight: 500;
}
#officialLink:hover, #cancelTracking:hover { text-decoration: underline; }
#cancelTracking[hidden] { display: none; }
#officialLink svg { width: 11px; height: 11px; }
.official-result { margin-top: 4px; }
#officialStatus { font-weight: 600; flex: 1; }
#officialMark {
    color: var(--ink);
    font: bold 11px var(--font-mono);
    border-radius: 4px;
    background: color-mix(in srgb, var(--ink) 13%, transparent);
    padding: 2px 5px;
}
#official[data-tone="pending"] #officialMark {
    width: 12px;
    height: 12px;
    padding: 0;
    border-radius: 50%;
    border: 2px solid color-mix(in srgb, var(--ink) 30%, transparent);
    border-top-color: var(--ink);
    animation: spin 1s linear infinite;
}
@media (prefers-reduced-motion: reduce) {
    #official[data-tone="pending"] #officialMark { animation: none; }
}
#officialProgress, #officialNote { font-size: 11px; color: var(--muted); }
#officialProgress { font-variant-numeric: tabular-nums; }
#officialNote { margin-top: 4px; line-height: 1.4; }
`;
