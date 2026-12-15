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

export const vscode: any = {
    ConfigurationTarget: { Global: 1, Workspace: 2, WorkspaceFolder: 3 },
    Uri: {
        file: (fsPath: string) => ({ scheme: 'file', fsPath }),
        parse: (value: string) => ({ scheme: value.split(':')[0], fsPath: value, toString: () => value })
    },
    commands: { executeCommand: async () => undefined, registerCommand: () => ({ dispose() {} }) },
    env: { openExternal: async () => true },
    window: {},
    workspace: {}
};

export const settings: Record<string, unknown> = {};

export function resetVscode() {
    for (const key of Object.keys(settings)) {
        delete settings[key];
    }
    vscode.window = {
        activeTextEditor: undefined,
        visibleTextEditors: [],
        showErrorMessage: async () => undefined,
        showInformationMessage: async () => undefined,
        showWarningMessage: async () => undefined,
        showInputBox: async () => undefined
    };
    vscode.workspace = {
        textDocuments: [] as FakeDocument[],
        workspaceFolders: undefined,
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
