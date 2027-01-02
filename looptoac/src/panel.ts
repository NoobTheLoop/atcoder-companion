import * as vscode from 'vscode';

import { resolveLimit, validLimit } from './timeLimit';
import { configuration } from './settings';
import { CompilerSettings, compilerSettings } from './compiler';
import { StressPanel } from './stressPanel';
import { isSolution, Language, languageOf } from './language';
import { runSolution, RunOptions } from './runner';

import { mismatch } from './judge';

import { getHtml } from './ui/html';

import { normalizeTaskUrl } from './sessions';
import { taskInfo } from './platform';
import { findFileDocument, isFileDocument } from './documents';
import type { Verdict } from './verdicts';
import { submissionReport, verdictGroup } from './analytics';
import type { TimerDisplay } from './contestTimer';
import type { SubmissionHistory } from './history';
const fs = require('fs');

export interface ProblemMeta {
    title?: string;
    subtitle?: string;
    timeLimitMs?: number;
    importedTimeLimitMs?: number;
    onLimitChanged?: (limit?: number) => void;
    url?: string;
    sourcePath?: string;
    switchLanguage?: (language: Language) => Promise<void>;
    submit?: (code: string) => Promise<void>;
    verdict?: Verdict;
    onSamplesChanged?: (samples: any[]) => void;
    tracking?: { mayHaveSubmitted(): boolean; cancel(): boolean };
}

async function resolveSolutionDocument(
    preferredPath?: string
): Promise<{ path: string; doc?: vscode.TextDocument } | null> {
    if (preferredPath) {
        const openDoc = findFileDocument(vscode.workspace.textDocuments, preferredPath);
        if (openDoc) {
            return { path: openDoc.uri.fsPath, doc: openDoc };
        }
        if (fs.existsSync(preferredPath)) {
            const opened = await vscode.workspace.openTextDocument(preferredPath);
            return { path: opened.uri.fsPath, doc: opened };
        }
        return null;
    }

    const isSource = (doc: vscode.TextDocument) => isFileDocument(doc) && isSolution(doc.uri.fsPath);
    const active = vscode.window.activeTextEditor;
    if (active && isSource(active.document)) {
        return { path: active.document.uri.fsPath, doc: active.document };
    }

    const visible = vscode.window.visibleTextEditors.find((x) => isSource(x.document));
    if (visible) {
        return { path: visible.document.uri.fsPath, doc: visible.document };
    }

    return null;
}

export class TestcaseSidebarProvider implements vscode.WebviewViewProvider {
    public history?: SubmissionHistory;
    private historyDetails = false;
    private workspaceHistory = false;
    public stressState?: vscode.Memento;
    private stress?: StressPanel;
    public compilerDiagnostics?: CompilerSettings['diagnostics'];
    private batch?: { id: number; revision: number; options: RunOptions };

    private buildOptions(batchId?: number) {
        if (batchId !== undefined && this.batch?.id === batchId && this.batch.revision === this.revision) {
            return this.batch.options;
        }
        const config = configuration();
        const options = {
            compiler: { ...compilerSettings(config), diagnostics: this.compilerDiagnostics },
            pythonPath: config.get<string>('pythonPath'),
            outputLimitMiB: config.get<number>('outputLimitMiB')
        };
        this.batch = batchId === undefined ? undefined : { id: batchId, revision: this.revision, options };
        return options;
    }
    public static readonly viewType = 'looptoac.testcasesView';

    private activeRun?: { controller: AbortController; id: number; revision: number };

    public stopExecution() {
        const run = this.activeRun;
        if (run && !run.controller.signal.aborted) {
            run.controller.abort();
            void this._view?.webview.postMessage({ type: 'stopping', revision: String(run.revision), runId: run.id });
        }
    }

    private _view?: vscode.WebviewView;
    private _samples: any[] = [];
    private _meta: ProblemMeta = {};
    private revision = 0;
    private _hasProblem = false;

    private get onlineJudge() {
        return configuration().get<boolean>('onlineJudge', false);
    }

    public refreshOnlineJudge() {
        void this._view?.webview.postMessage({
            type: 'online_judge', revision: String(this.revision), enabled: this.onlineJudge
        });
    }

    private get defaultTimeLimit() {
        return resolveLimit(undefined, configuration().get('timeLimitMs'));
    }

    /** The user's override, then the limit imported from AtCoder, then the configured default. */
    private get timeLimit() {
        return resolveLimit(this._meta.timeLimitMs, this._meta.importedTimeLimitMs, this.defaultTimeLimit);
    }

    public refreshLimit() {
        void this._view?.webview.postMessage({
            type: 'limit', revision: String(this.revision),
            timeLimitMs: this.timeLimit
        });
    }

    public resolveWebviewView(webviewView: vscode.WebviewView) {
        this._view = webviewView;

        webviewView.webview.options = {
            enableScripts: true
        };

        webviewView.onDidDispose(() => {
            if (this._view === webviewView) {
                this.stopExecution();
                this._view = undefined;
            }
        });

        this.render();

        webviewView.webview.onDidReceiveMessage(async (message) => {
            const activeUrl = this._meta.url?.trim() || '';
            const revision = this.revision;
            if (message.revision !== String(revision) || message.problemUrl !== activeUrl) {
                return;
            }
            const reply = (payload: object) => {
                if (revision === this.revision) {
                    void webviewView.webview.postMessage({ ...payload, revision: String(revision) });
                }
            };
            const submit = this._meta.submit;
            const preferredPath = this._meta.sourcePath;
            const onSamplesChanged = this._meta.onSamplesChanged;

            // =========================
            // OPEN PROBLEM URL
            // =========================
            if (
                message.type === 'open_url' &&
                typeof message.url === 'string' &&
                /^https?:\/\//.test(message.url)
            ) {
                await vscode.env.openExternal(vscode.Uri.parse(message.url));
                return;
            }

            // =========================
            // Keep the original imported samples intact for Reset.
            // =========================
            if (message.type === 'sample_edited') {
                const { position, field, value } = message;
                if (Number.isInteger(position) && position >= 0 && position < this._samples.length &&
                    (field === 'input' || field === 'output') && typeof value === 'string') {
                    const samples = this._samples.slice();
                    samples[position] = { ...samples[position], [field]: value };
                    this._samples = samples;
                    onSamplesChanged?.(samples);
                }
                return;
            }
            if (message.type === 'samples_updated' && Array.isArray(message.samples)) {
                this._samples = message.samples;
                if (onSamplesChanged) {
                    onSamplesChanged(message.samples);
                }
                return;
            }

            // =========================
            // SUBMIT - queue code, then auto-open submit page
            // =========================
            if (message.type === 'timer_ready') {
                reply({ type: 'timer', timer: this.timer });
                return;
            }
            if (message.type === 'timer_menu') {
                await vscode.commands.executeCommand('looptoac.contestTimer');
                return;
            }
            if (message.type === 'history_ready') {
                this.historyDetails = message.details === true;
                this.workspaceHistory = message.workspace === true;
                this.refreshHistory();
                return;
            }
            if (message.type === 'verdict_ready') {
                reply({ type: 'verdict', verdict: this._meta.verdict });
                return;
            }
            if (message.type === 'submit' && submit) {
                try {
                    const target = await resolveSolutionDocument(preferredPath);
                    if (!target?.doc) {
                        throw new Error('Linked file missing. Reimport the problem.');
                    }
                    if (target.doc.isDirty && !await target.doc.save()) {
                        throw new Error('Save your solution before submitting.');
                    }
                    if (revision === this.revision) {
                        await submit(target.doc.getText());
                    }
                } catch (err) {
                    reply({ type: 'submit_error', error: err instanceof Error ? err.message : 'Submission failed.' });
                }
                return;
            }

            const tracking = this._meta.tracking;
            if (message.type === 'cancel_tracking' && tracking) {
                if (tracking.mayHaveSubmitted()) {
                    const open = 'Open My Submissions';
                    const choice = await vscode.window.showWarningMessage(
                        'Your solution may already have been submitted. Check My Submissions before you submit again.',
                        { modal: true }, 'Cancel tracking', open);
                    if (choice === open) {
                        const mine = taskInfo(activeUrl)?.mine;
                        if (mine) {
                            await vscode.env.openExternal(vscode.Uri.parse(mine));
                        }
                    }
                    if (choice !== 'Cancel tracking') {
                        return;
                    }
                }
                tracking.cancel();
                return;
            }

            if (message.type === 'python_settings') {
                await vscode.commands.executeCommand('workbench.action.openSettings', 'looptoac.python');
                return;
            }
            if (message.type === 'switch_language') {
                try {
                    if (!this.activeRun && (message.language === 'cpp' || message.language === 'python')) {
                        await this._meta.switchLanguage?.(message.language);
                    }
                } catch (err) {
                    void vscode.window.showErrorMessage('Could not open solution. ' + (err as Error).message);
                } finally {
                    reply({ type: 'language_ready' });
                }
                return;
            }

            if (message.type === 'set_online_judge' && typeof message.enabled === 'boolean') {
                try {
                    const config = configuration();
                    const target = config.inspect('onlineJudge')?.workspaceValue !== undefined
                        ? vscode.ConfigurationTarget.Workspace : vscode.ConfigurationTarget.Global;
                    await config.update('onlineJudge', message.enabled, target);
                } catch (err) {
                    void vscode.window.showErrorMessage('Could not save Online Judge mode. ' + (err as Error).message);
                } finally {
                    // A failed or unchanged write may not fire onDidChangeConfiguration.
                    reply({ type: 'online_judge', enabled: this.onlineJudge, settled: true });
                }
                return;
            }

            if (message.type === 'edit_limit') {
                const override = this._meta.onLimitChanged;
                const value = await vscode.window.showInputBox({
                    title: override ? 'Local time limit for ' + this._meta.title : 'Default local time limit',
                    value: String(this.timeLimit),
                    prompt: override
                        ? 'Milliseconds per case. Clear to use ' + (validLimit(this._meta.importedTimeLimitMs)
                            ? (taskInfo(activeUrl)?.platform ?? 'the judge') + "'s limit (" + this._meta.importedTimeLimitMs + ' ms).'
                            : 'the default (' + this.defaultTimeLimit + ' ms).')
                        : 'Milliseconds per case for all problems without an override. Clear to reset.',
                    validateInput: input => !input.trim() || (/^\d+$/.test(input.trim()) && validLimit(Number(input)))
                        ? undefined : 'Enter a whole number from 1 to 600000 ms.'
                });
                if (value === undefined || this.revision !== revision) {
                    return;
                }
                const limit = value.trim() ? Number(value) : undefined;
                if (override) {
                    this._meta.timeLimitMs = limit;
                    override(limit);
                } else {
                    const config = configuration();
                    const target = config.inspect('timeLimitMs')?.workspaceValue !== undefined
                        ? vscode.ConfigurationTarget.Workspace : vscode.ConfigurationTarget.Global;
                    await config.update('timeLimitMs', limit, target);
                }
                this.refreshLimit();
                return;
            }

            // RUN
            // =========================
            if (message.type === 'stop') {
                if (this.activeRun?.id === message.runId) {
                    this.stopExecution();
                }
                return;
            }
            if (message.type === 'stress_ready') {
                if (this.stress) {
                    reply(this.stress.settings());
                }
                return;
            }
            if (message.type === 'stress_choose' && this.stress) {
                try {
                    if (message.role === 'generator' || message.role === 'reference') {
                        reply(await this.stress.choose(message.role));
                    }
                } catch (err) {
                    void vscode.window.showErrorMessage((err as Error).message);
                }
                return;
            }
            if (message.type === 'stress_save') {
                const sample = this.stress?.takeFailure();
                if (sample) {
                    reply({ type: 'stress_sample', sample });
                }
                return;
            }
            const stressRun = message.type === 'stress_start';
            if (message.type === 'run' || stressRun) {
                const controller = new AbortController();
                const signal = controller.signal;
                this.stopExecution();
                this.activeRun = { controller, id: message.runId, revision };
                void vscode.commands.executeCommand('setContext', 'looptoac.running', true);
                const cancelled = (result?: { output?: string; durationMs?: number }) =>
                    reply({ type: 'cancelled', index: message.index, actual: result?.output, durationMs: result?.durationMs });
                try {
                    const timeLimitMs = resolveLimit(message.timeLimitMs, this.defaultTimeLimit);
                    const options = this.buildOptions(message.batchId);
                    if (stressRun) {
                        if (!this.stress) {
                            throw new Error('Open a C++ or Python solution first.');
                        }
                        await this.stress.start(message.seed, message.count, {
                            ...options, signal, timeLimitMs: this.timeLimit
                        }, reply);
                        return;
                    }
                    const target = await resolveSolutionDocument(preferredPath);

                    if (signal.aborted) {
                        return cancelled();
                    }
                    if (!target) {
                        reply({
                            type: 'compile_error',
                            error: preferredPath ? 'Linked file missing. Reimport the problem.' : 'Open a .cpp or .py file first.',
                            index: message.index
                        });
                        return;
                    }

                    const saveFailed = target.doc?.isDirty && (!await target.doc.save() || target.doc.isDirty);
                    if (signal.aborted) {
                        return cancelled();
                    }
                    if (saveFailed) {
                        reply({ type: 'compile_error', index: message.index, error: 'Save the source file before running.' });
                        return;
                    }

                    const result: any = await runSolution(
                        target.path,
                        message.input,
                        {
                            ...options, signal, timeLimitMs,
                            onStderr: chunk => reply({ type: 'stderr', index: message.index, ...chunk })
                        }
                    );

                    if (result.type === 'cancelled') {
                        return cancelled(result);
                    }

                    // COMPILATION ERROR
                    if (!result.success && result.type === 'compile') {
                        reply({
                            type: 'compile_error',
                            error:
                                result.error ||
                                'Could not prepare the solution.',
                            index: message.index
                        });
                        return;
                    }

                    if (result.type === 'ole') {
                        reply({
                            type: 'ole', limitMiB: result.limitMiB,
                            actual: result.output, cached: result.cached, durationMs: result.durationMs,
                            index: message.index
                        });
                        return;
                    }

                    // TLE
                    if (!result.success && result.type === 'tle') {
                        reply({
                            type: 'tle', timeLimitMs,
                            cached: result.cached, durationMs: result.durationMs,
                            index: message.index
                        });
                        return;
                    }

                    // RUNTIME ERROR (only on non-zero exit / signal / spawn failure)
                    if (!result.success && result.type === 'runtime') {
                        reply({
                            type: 'runtime_error',
                            actual: result.output || '',
                            error: result.error || 'Program terminated abnormally.',
                            cached: result.cached, durationMs: result.durationMs,
                            index: message.index
                        });
                        return;
                    }

                    const reason = mismatch(message.expected, result.output);

                    reply({
                        type: 'result',
                        ok: !reason, mismatch: reason,
                        autoCollapse: configuration().get<boolean>('autoCollapsePassedTestCases', true),
                        actual: result.output,
                        cached: result.cached, durationMs: result.durationMs,
                        index: message.index
                    });
                } catch (err: any) {
                    if (stressRun) {
                        reply({ type: 'stress_done', status: signal.aborted ? 'cancelled' : 'error', passed: 0, reason: err.message });
                        return;
                    }
                    if (signal.aborted) {
                        return cancelled();
                    }
                    reply({
                        type: 'runtime_error',
                        actual: '',
                        error: err?.message || 'Unexpected error while running testcase.',
                        index: message.index
                    });
                } finally {
                    if (this.activeRun?.controller === controller) {
                        this.activeRun = undefined;
                        void vscode.commands.executeCommand('setContext', 'looptoac.running', false);
                    }
                }
            }
        });
    }

    private timer?: TimerDisplay;

    public updateTimer(timer?: TimerDisplay) {
        this.timer = timer;
        void this._view?.webview.postMessage({ type: 'timer', timer, revision: String(this.revision) });
    }

    public refreshHistory() {
        if (!this._view) {
            return;
        }
        const task = normalizeTaskUrl(this._meta.url ?? '');
        const entries = this.history?.entries ?? [];
        if (!this.historyDetails) {
            const count = !task || this.workspaceHistory ? entries.length :
                entries.reduce((n, row) => n + Number(row.task === task), 0);
            void this._view.webview.postMessage({
                type: 'history_summary', revision: String(this.revision), task, count
            });
            return;
        }
        void this._view.webview.postMessage({
            type: 'history', revision: String(this.revision),
            task, entries: entries.map(row => ({ ...row, group: verdictGroup(row) })),
            report: submissionReport(entries, task)
        });
    }

    public updateVerdict(key: string, verdict: Verdict) {
        if (normalizeTaskUrl(this._meta.url ?? '') !== key) {
            return;
        }
        this._meta.verdict = verdict;
        void this._view?.webview.postMessage({
            type: 'verdict', verdict, revision: String(this.revision)
        });
    }

    public showProblem(samples: any[], meta: ProblemMeta, focus: boolean) {
        this.stopExecution();
        this._samples = samples;
        this._meta = meta;
        this.stress = this.stressState && meta.sourcePath ? new StressPanel(this.stressState, meta.sourcePath) : undefined;
        this._hasProblem = true;
        this.render();
        if (focus) {
            void vscode.commands.executeCommand('looptoac.testcasesView.focus');
        }
    }

    private render() {
        if (!this._view) {
            return;
        }
        const title = this._meta.title?.trim() || (this._hasProblem ? 'Testcases' : 'Universal CPH');
        const url = this._meta.url?.trim() || '';
        this.historyDetails = false;
        this.workspaceHistory = false;
        this._view.webview.html = getHtml(this._samples, {
            title,
            url,
            subtitle: this._meta.subtitle,
            onlineJudge: this.onlineJudge,
            language: languageOf(this._meta.sourcePath ?? ''),
            canSwitchLanguage: !!this._meta.switchLanguage,
            timeLimitMs: this.timeLimit,
            revision: ++this.revision,
            hasProblem: this._hasProblem
        });
    }
}

export const testcaseSidebar = new TestcaseSidebarProvider();
