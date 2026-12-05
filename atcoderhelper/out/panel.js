"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.testcaseSidebar = exports.TestcaseSidebarProvider = void 0;
exports.setProblemUrl = setProblemUrl;
exports.openTestcasePanel = openTestcasePanel;
const vscode = __importStar(require("vscode"));
const runner_1 = require("./runner");
const judge_1 = require("./judge");
const html_1 = require("./ui/html");
const axios = require('axios');
const fs = require('fs');
let currentProblemUrl = '';
function setProblemUrl(url) {
    currentProblemUrl = url;
}
async function resolveCppDocument(preferredPath) {
    if (preferredPath) {
        const normalizedTarget = preferredPath.toLowerCase();
        const openDoc = vscode.workspace.textDocuments.find((d) => d.uri.fsPath.toLowerCase() === normalizedTarget);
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
    const visible = vscode.window.visibleTextEditors.find((x) => x.document.uri.fsPath.toLowerCase().endsWith('.cpp'));
    if (visible) {
        return { path: visible.document.uri.fsPath, doc: visible.document };
    }
    return null;
}
class TestcaseSidebarProvider {
    static viewType = 'atcoderhelper.testcasesView';
    _view;
    _samples = [];
    _meta = {};
    _hasProblem = false;
    resolveWebviewView(webviewView) {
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
            if (message.type === 'open_url' &&
                typeof message.url === 'string' &&
                /^https?:\/\//.test(message.url)) {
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
                    vscode.window.showInformationMessage('Opening AtCoder submit page…');
                }
                catch (err) {
                    webviewView.webview.postMessage({
                        type: 'submit_error',
                        error: err?.message || 'Failed to send submission.'
                    });
                    vscode.window.showErrorMessage('Submit failed: ' + (err?.message || 'Unknown error'));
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
                        : require('path').dirname(target.path);
                    if (target?.doc && target.doc.isDirty) {
                        await target.doc.save();
                    }
                    const result = await (0, runner_1.runCpp)(folder, message.input, target?.path, { skipCompile: Boolean(message.skipCompile) });
                    // COMPILATION ERROR
                    if (!result.success && result.type === 'compile') {
                        webviewView.webview.postMessage({
                            type: 'compile_error',
                            error: result.error ||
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
                    const ok = (0, judge_1.judge)(message.expected, result.output);
                    webviewView.webview.postMessage({
                        type: 'result',
                        ok,
                        actual: result.output,
                        stderr: result.stderr || '',
                        durationMs: result.durationMs,
                        index: message.index
                    });
                }
                catch (err) {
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
    async showProblem(samples, meta) {
        this._samples = Array.isArray(samples) ? samples : [];
        this._meta = meta || {};
        this._hasProblem = true;
        const wasResolved = Boolean(this._view);
        await vscode.commands.executeCommand('atcoderhelper.testcasesView.focus');
        if (wasResolved && this._view) {
            this.render();
            this._view.show?.(false);
        }
    }
    render() {
        if (!this._view) {
            return;
        }
        const title = this._meta.title?.trim() || (this._hasProblem ? 'Testcases' : 'AtCoder Companion');
        const url = this._meta.url?.trim() || currentProblemUrl;
        this._view.webview.html = (0, html_1.getHtml)(this._samples, {
            title,
            url,
            hasProblem: this._hasProblem
        });
    }
}
exports.TestcaseSidebarProvider = TestcaseSidebarProvider;
exports.testcaseSidebar = new TestcaseSidebarProvider();
async function openTestcasePanel(samples, meta) {
    await exports.testcaseSidebar.showProblem(samples, meta);
}
//# sourceMappingURL=panel.js.map