import * as vscode from 'vscode';

import { runCpp } from './runner';

import { judge } from './judge';

import { getHtml } from './ui/html';

const axios = require('axios');
const fs = require('fs');

let currentProblemUrl = '';

export function setProblemUrl(url: string) {
    currentProblemUrl = url;
}

export interface ProblemMeta {
    title?: string;
    url?: string;
    cppPath?: string;
    submitUrl?: string;
    onSamplesChanged?: (samples: any[]) => void;
}

async function resolveCppDocument(
    preferredPath?: string
): Promise<{ path: string; doc?: vscode.TextDocument } | null> {
    if (preferredPath) {
        const normalizedTarget = preferredPath.toLowerCase();
        const openDoc = vscode.workspace.textDocuments.find(
            (d) => d.uri.fsPath.toLowerCase() === normalizedTarget
        );
        if (openDoc) {
            return { path: openDoc.uri.fsPath, doc: openDoc };
        }
        if (fs.existsSync(preferredPath)) {
            const opened = await vscode.workspace.openTextDocument(preferredPath);
            return { path: opened.uri.fsPath, doc: opened };
        }
    }

    const active = vscode.window.activeTextEditor;
    if (active && active.document.uri.fsPath.toLowerCase().endsWith('.cpp')) {
        return { path: active.document.uri.fsPath, doc: active.document };
    }

    const visible = vscode.window.visibleTextEditors.find((x) =>
        x.document.uri.fsPath.toLowerCase().endsWith('.cpp')
    );
    if (visible) {
        return { path: visible.document.uri.fsPath, doc: visible.document };
    }

    return null;
}

export class TestcaseSidebarProvider implements vscode.WebviewViewProvider {
    public static readonly viewType = 'atcoderhelper.testcasesView';

    private _view?: vscode.WebviewView;
    private _samples: any[] = [];
    private _meta: ProblemMeta = {};
    private _hasProblem = false;

    public resolveWebviewView(webviewView: vscode.WebviewView) {
        this._view = webviewView;

        webviewView.webview.options = {
            enableScripts: true
        };

        webviewView.onDidDispose(() => {
            if (this._view === webviewView) {
                this._view = undefined;
            }
        });

        this.render();

        webviewView.webview.onDidReceiveMessage(async (message) => {
            const activeUrl = this._meta.url?.trim() || currentProblemUrl;
            const activeSubmitUrl = this._meta.submitUrl?.trim() || '';
            const preferredCppPath = this._meta.cppPath;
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
            // SAMPLES UPDATED (add/delete - persist to session)
            // =========================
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
            if (message.type === 'submit') {
                const target = await resolveCppDocument(preferredCppPath);

                if (!target) {
                    vscode.window.showErrorMessage('No cpp file open');
                    webviewView.webview.postMessage({
                        type: 'submit_error',
                        error: 'No C++ file is currently open.'
                    });
                    return;
                }

                if (target.doc && target.doc.isDirty) {
                    await target.doc.save();
                }

                const code = target.doc
                    ? target.doc.getText()
                    : fs.readFileSync(target.path, 'utf8');

                try {
                    // POST to our own server which will also open the submit page
                    await axios.post('http://localhost:10043/submit', {
                        type: 'submit',
                        code,
                        url: activeUrl,
                        submitUrl: activeSubmitUrl
                    });

                    webviewView.webview.postMessage({
                        type: 'submit_sent'
                    });

                    vscode.window.showInformationMessage(
                        'Opening AtCoder submit page…'
                    );
                } catch (err: any) {
                    webviewView.webview.postMessage({
                        type: 'submit_error',
                        error: err?.message || 'Failed to send submission.'
                    });

                    vscode.window.showErrorMessage(
                        'Submit failed: ' + (err?.message || 'Unknown error')
                    );
                }
                return;
            }

            // =========================
            // RUN
            // =========================
            if (message.type === 'run') {
                try {
                    const workspaceFolders = vscode.workspace.workspaceFolders;
                    const target = await resolveCppDocument(preferredCppPath);

                    if (!workspaceFolders && !target) {
                        webviewView.webview.postMessage({
                            type: 'compile_error',
                            error: 'Open a folder or a .cpp file in VS Code first.',
                            index: message.index
                        });
                        return;
                    }

                    const folder = workspaceFolders
                        ? workspaceFolders[0].uri.fsPath
                        : require('path').dirname(target!.path);

                    if (target?.doc && target.doc.isDirty) {
                        await target.doc.save();
                    }

                    const result: any = await runCpp(
                        folder,
                        message.input,
                        target?.path,
                        { skipCompile: Boolean(message.skipCompile) }
                    );

                    // COMPILATION ERROR
                    if (!result.success && result.type === 'compile') {
                        webviewView.webview.postMessage({
                            type: 'compile_error',
                            error:
                                result.error ||
                                'No open .cpp editor or g++ compilation failed.',
                            index: message.index
                        });
                        return;
                    }

                    // TLE
                    if (!result.success && result.type === 'tle') {
                        webviewView.webview.postMessage({
                            type: 'tle',
                            durationMs: result.durationMs,
                            index: message.index
                        });
                        return;
                    }

                    // RUNTIME ERROR (only on non-zero exit / signal / spawn failure)
                    if (!result.success && result.type === 'runtime') {
                        webviewView.webview.postMessage({
                            type: 'runtime_error',
                            actual: result.output || '',
                            error: result.error || 'Program terminated abnormally.',
                            durationMs: result.durationMs,
                            index: message.index
                        });
                        return;
                    }

                    const ok = judge(message.expected, result.output);

                    webviewView.webview.postMessage({
                        type: 'result',
                        ok,
                        actual: result.output,
                        stderr: result.stderr || '',
                        durationMs: result.durationMs,
                        index: message.index
                    });
                } catch (err: any) {
                    webviewView.webview.postMessage({
                        type: 'runtime_error',
                        actual: '',
                        error: err?.message || 'Unexpected error while running testcase.',
                        index: message.index
                    });
                }
            }
        });
    }

    public async showProblem(samples: any[], meta?: ProblemMeta) {
        this._samples = Array.isArray(samples) ? samples : [];
        this._meta = meta || {};
        this._hasProblem = true;

        const wasResolved = Boolean(this._view);
        await vscode.commands.executeCommand(
            'atcoderhelper.testcasesView.focus'
        );

        if (wasResolved && this._view) {
            this.render();
            this._view.show?.(false);
        }
    }

    private render() {
        if (!this._view) {
            return;
        }
        const title = this._meta.title?.trim() || (this._hasProblem ? 'Testcases' : 'AtCoder Companion');
        const url = this._meta.url?.trim() || currentProblemUrl;
        this._view.webview.html = getHtml(this._samples, {
            title,
            url,
            hasProblem: this._hasProblem
        });
    }
}

export const testcaseSidebar = new TestcaseSidebarProvider();

export async function openTestcasePanel(
    samples: any[],
    meta?: ProblemMeta
) {
    await testcaseSidebar.showProblem(samples, meta);
}
