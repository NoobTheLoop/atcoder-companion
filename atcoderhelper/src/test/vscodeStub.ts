// Minimal stand-in for the 'vscode' module so code that imports it can run under plain mocha.
// Import this file before any module that imports 'vscode'.
import Module = require('node:module');

export interface FakeDocument {
    uri: { scheme: string; fsPath: string };
    isDirty: boolean;
    saved: number;
    getText(): string;
    save(): Promise<boolean>;
}

export function fakeDocument(scheme: string, fsPath: string, text: string, isDirty = false): FakeDocument {
    return {
        uri: { scheme, fsPath }, isDirty, saved: 0,
        getText: () => text,
        async save() {
            this.saved++;
            this.isDirty = false;
            return true;
        }
    };
}

const disposable = () => ({ dispose() {} });

export interface FakeStatusItem {
    text: string;
    tooltip?: string;
    visible: boolean;
    disposed: boolean;
}

export const vscode: any = {
    ConfigurationTarget: { Global: 1, Workspace: 2, WorkspaceFolder: 3 },
    StatusBarAlignment: { Left: 1, Right: 2 },
    ThemeColor: class { constructor(public id: string) {} },
    WorkspaceEdit: class { renameFile() {} },
    Uri: {
        file: (fsPath: string) => ({ scheme: 'file', fsPath }),
        parse: (value: string) => ({ scheme: value.split(':')[0], fsPath: value, toString: () => value })
    },
    commands: {},
    env: { openExternal: async () => true },
    window: {},
    workspace: {}
};

export const settings: Record<string, unknown> = {};
/** Commands registered since the last reset, by id. */
export const commands = new Map<string, (...args: any[]) => any>();
/** Webview view providers registered since the last reset, by view id. */
export const views = new Map<string, any>();
/** Status bar items created since the last reset. */
export const statusItems: FakeStatusItem[] = [];
/** Messages shown since the last reset, as "error: text", "warning: text" or "info: text". */
export const messages: string[] = [];

export function resetVscode() {
    for (const key of Object.keys(settings)) {
        delete settings[key];
    }
    commands.clear();
    views.clear();
    vscode.env = { openExternal: async () => true };
    statusItems.length = 0;
    messages.length = 0;
    vscode.commands = {
        executeCommand: async () => undefined,
        registerCommand: (id: string, fn: (...args: any[]) => any) => {
            commands.set(id, fn);
            return { dispose: () => commands.delete(id) };
        }
    };
    const show = (kind: string) => async (text: string) => { messages.push(kind + ': ' + text); return undefined; };
    vscode.window = {
        activeTextEditor: undefined,
        visibleTextEditors: [],
        showErrorMessage: show('error'),
        showInformationMessage: show('info'),
        showWarningMessage: show('warning'),
        showInputBox: async () => undefined,
        showTextDocument: async () => undefined,
        createOutputChannel: () => ({ appendLine() {}, dispose() {} }),
        createStatusBarItem: () => {
            const item: FakeStatusItem & Record<string, unknown> = {
                text: '', visible: false, disposed: false,
                show() { item.visible = true; },
                hide() { item.visible = false; },
                dispose() { item.disposed = true; item.visible = false; }
            };
            statusItems.push(item);
            return item;
        },
        registerWebviewViewProvider: (id: string, provider: unknown) => {
            views.set(id, provider);
            return { dispose: () => views.delete(id) };
        },
        onDidChangeActiveTextEditor: disposable,
        onDidChangeWindowState: disposable
    };
    vscode.workspace = {
        textDocuments: [] as FakeDocument[],
        workspaceFolders: undefined,
        onDidChangeConfiguration: disposable,
        applyEdit: async () => true,
        openTextDocument: async (fsPath: string) => fakeDocument('file', fsPath, ''),
        getConfiguration: () => ({
            get: (key: string, fallback?: unknown) => key in settings ? settings[key] : fallback,
            inspect: () => undefined,
            update: async (key: string, value: unknown) => { settings[key] = value; }
        })
    };
}
resetVscode();

const loader = Module as any;
const resolve = loader._resolveFilename;
loader._resolveFilename = function (request: string, ...rest: unknown[]) {
    return request === 'vscode' ? 'vscode' : resolve.call(this, request, ...rest);
};
loader._cache.vscode = { id: 'vscode', filename: 'vscode', loaded: true, exports: vscode };

export interface FakeView {
    view: any;
    posted: any[];
    send(message: object): Promise<void>;
}

/** A webview view whose messages can be sent like the sidebar script sends them. */
export function fakeView(): FakeView {
    let handler: (message: any) => Promise<void> = async () => undefined;
    const posted: any[] = [];
    const view = {
        webview: {
            options: {}, html: '',
            postMessage: async (message: any) => { posted.push(message); return true; },
            onDidReceiveMessage: (listener: typeof handler) => { handler = listener; return { dispose() {} }; }
        },
        onDidDispose: () => ({ dispose() {} })
    };
    return { view, posted, send: message => handler(message) };
}
