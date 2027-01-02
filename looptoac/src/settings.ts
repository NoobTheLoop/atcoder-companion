import * as vscode from 'vscode';

const previousSection = 'atcoderhelper';
const machineSettings = new Set(['compilerPath', 'compilerFlags', 'cppTemplatePath', 'pythonPath', 'pythonTemplatePath']);

export function settingChanged(event: vscode.ConfigurationChangeEvent, key: string) {
    return event.affectsConfiguration('looptoac.' + key) || event.affectsConfiguration(previousSection + '.' + key);
}

// Read old preferences without rewriting the user's settings.json. All edits use the existing looptoac section.
export function configuration() {
    const current = vscode.workspace.getConfiguration('looptoac');
    const previous = vscode.workspace.getConfiguration(previousSection);

    function get<T>(key: string): T | undefined;
    function get<T>(key: string, fallback: T): T;
    function get<T>(key: string, fallback?: T) {
        const value = current.inspect<T>(key);
        if (value?.globalValue === undefined && value?.workspaceValue === undefined &&
            value?.workspaceFolderValue === undefined) {
            const old = previous.inspect<T>(key);
            // The old schema may no longer be registered. Never take machine paths or flags from a workspace.
            const saved = machineSettings.has(key) ? old?.globalValue :
                old?.workspaceFolderValue ?? old?.workspaceValue ?? old?.globalValue;
            if (saved !== undefined) {
                return saved;
            }
        }
        return current.get<T>(key) ?? fallback;
    }

    return { get, inspect: current.inspect.bind(current), update: current.update.bind(current) };
}
