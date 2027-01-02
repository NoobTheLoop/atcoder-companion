
import * as vscode from 'vscode';

import express = require('express');

import { testcaseSidebar, TestcaseSidebarProvider } from './panel';
import { ContestTimer } from './contestTimer';
import { contestId, isSchedule } from './contestClock';
import { presets } from './compiler';
import { clearBuildCache } from './buildCache';
import { VerdictTracker } from './verdicts';
import { guard, isSamples, jsonErrors, notFound, serve, serverConfig, ServerState } from './server';
import { SubmissionHistory } from './history';
import { createSolution, templateFile } from './solutionTemplate';
import { isSolution, Language, languageOf, languages } from './language';
import { problemName, ProblemSession, sameSamples, Sample, SessionStore } from './sessions';
import { taskInfo } from './platform';
import { resolveLimit } from './timeLimit';
import { configuration, settingChanged } from './settings';
import { BrowserUpdates } from './browserUpdates';

const fs = require('fs');

const path = require('path');

let store: SessionStore | undefined;
let clock: ContestTimer | undefined;
let historyStore: SubmissionHistory | undefined;

export function activate(
    context: vscode.ExtensionContext
) {

    console.log(
        'Universal CPH active'
    );

    const timer = new ContestTimer(context.workspaceState, value => testcaseSidebar.updateTimer(value));
    clock = timer;
    context.subscriptions.push(timer,
        vscode.commands.registerCommand('looptoac.contestTimer', () => timer.menu()),
        vscode.window.onDidChangeWindowState(event => { if (event.focused) { timer.refresh(); } })
    );

    const sessions = new SessionStore(context.workspaceState, err => {
        console.error('Failed to save problem sessions', err);
        void vscode.window.showWarningMessage('Could not save test cases for this workspace.');
    });
    store = sessions;
    const history = new SubmissionHistory(context.workspaceState, err => {
        console.error('Failed to save submission history', err);
        void vscode.window.showWarningMessage('Could not save submission history.');
    });
    historyStore = history;
    testcaseSidebar.history = history;
    testcaseSidebar.stressState = context.workspaceState;
    const diagnostics = vscode.window.createOutputChannel('Universal CPH C++');
    context.subscriptions.push(diagnostics);
    testcaseSidebar.compilerDiagnostics = (file, text) => {
        diagnostics.appendLine('Build warnings for ' + file);
        diagnostics.appendLine(text.trimEnd());
    };
    const tracker = new VerdictTracker((key, verdict) => {
        if (history.record(key, sessions.get(key, verdict.language)?.title ?? '', verdict)) {
            testcaseSidebar.refreshHistory();
        }
        testcaseSidebar.updateVerdict(key, verdict);
    });
    context.subscriptions.push(tracker);

    async function submit(url: string, code: string, language: Language) {
        const { token, page } = tracker.begin(url, code, language);
        try {
            if (!await vscode.env.openExternal(vscode.Uri.parse(page))) {
                throw new Error('Could not open the submission form in the browser.');
            }
        } catch (error) {
            tracker.stop(token, 'blocked');
            throw error;
        }
    }

    const standalone = new Map<string, Sample[]>();
    const opening = new Set<vscode.TextDocument>();
    let displayedFile: string | undefined;
    let displayedTask: string | undefined;

    function display(session: ProblemSession, folder: string, focus: boolean) {
        const language = languageOf(session.filename);
        displayedFile = path.join(folder, session.filename);
        displayedTask = session.url;
        testcaseSidebar.showProblem(session.samples, {
            title: problemName(session.url, session.title),
            subtitle: session.title.replace(/^\S+(?:\s+-|\.)\s+/, ''),
            url: session.url,
            sourcePath: displayedFile,
            submit: code => submit(session.url, code, language),
            switchLanguage: async next => {
                const current = sessions.get(session.url, language);
                if (current && next !== language) {
                    await openSolution(folder, next, {
                        url: current.url, title: current.title, group: current.group, samples: current.imported ?? current.samples,
                        timeLimitMs: current.importedTimeLimitMs
                    }, current);
                }
            },
            verdict: tracker.get(session.url) ?? history.latest(session.url),
            timeLimitMs: session.timeLimitMs,
            importedTimeLimitMs: session.importedTimeLimitMs,
            onLimitChanged: limit => sessions.updateLimit(session.url, limit, language),
            onSamplesChanged: samples => sessions.updateSamples(session.url, samples, language),
            tracking: {
                mayHaveSubmitted: () => tracker.mayHaveSubmitted(session.url),
                cancel: () => tracker.cancel(session.url)
            }
        }, focus);
    }

    function followEditor(editor: vscode.TextEditor | undefined, restoring = false) {
        const uri = editor?.document.uri;
        if (!uri || uri.scheme !== 'file' || !isSolution(uri.fsPath)) {
            return false;
        }
        const file = uri.fsPath;
        if (displayedFile === file || opening.has(editor.document)) {
            return true;
        }
        const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        const session = folder && sessions.selectFile(folder, file);
        if (session && folder) {
            if (!restoring) {
                timer.follow(session.url);
            }
            display(session, folder, false);
        } else {
            displayedFile = file;
            displayedTask = undefined;
            testcaseSidebar.showProblem(standalone.get(file) ?? [], {
                title: path.basename(file),
                sourcePath: file,
                onSamplesChanged: samples => standalone.set(file, samples)
            }, false);
        }
        return true;
    }

    const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!followEditor(vscode.window.activeTextEditor, true) && root && sessions.current && fs.existsSync(path.join(root, sessions.current.filename))) {
        display(sessions.current, root, false);
    }

    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration(event => {
            if (settingChanged(event, 'timeLimitMs')) {
                testcaseSidebar.refreshLimit();
            }
            if (settingChanged(event, 'onlineJudge')) {
                testcaseSidebar.refreshOnlineJudge();
            }
        }),
        vscode.window.onDidChangeActiveTextEditor(followEditor),
        vscode.window.registerWebviewViewProvider(
            TestcaseSidebarProvider.viewType,
            testcaseSidebar,
            {
                webviewOptions: {
                    retainContextWhenHidden: true
                }
            }
        ),
        vscode.commands.registerCommand('looptoac.stopExecution', () => testcaseSidebar.stopExecution()),
        vscode.commands.registerCommand('looptoac.resetSamples', async () => {
            const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
            const language = languageOf(displayedFile ?? '');
            const session = displayedTask ? sessions.get(displayedTask, language) : undefined;
            if (!session || !folder) {
                void vscode.window.showInformationMessage('Open an imported problem first.');
                return;
            }
            if (!session.imported) {
                void vscode.window.showInformationMessage('Import this problem again, then reset its samples.');
                return;
            }
            const changed = !sameSamples(session.samples, session.imported);
            if (changed && await vscode.window.showWarningMessage(
                'Replace your ' + session.samples.length + ' test case(s) with the ' + session.imported.length
                    + ' imported sample(s)? Your edits will be lost.',
                { modal: true }, 'Reset Samples') !== 'Reset Samples') {
                return;
            }
            const reset = sessions.resetSamples(session.url, language);
            if (reset) {
                display(reset, folder, false);
            }
        }),
        vscode.commands.registerCommand('looptoac.openTestcases', () => {
            vscode.commands.executeCommand('looptoac.testcasesView.focus');
        })
    );

    const storage = context.globalStorageUri.fsPath;
    const templateSetting = (language: Language) =>
        configuration().get<string>(language + 'TemplatePath', '');
    const chooseTemplate = async (language: Language) => {
        const selected = await vscode.window.showOpenDialog({
            title: 'Choose ' + languages[language].label + ' Template',
            openLabel: 'Use Template',
            canSelectMany: false,
            filters: {
                Templates: language === 'python' ? ['py', 'txt'] : ['cpp', 'cc', 'cxx', 'hpp', 'txt'],
                'All files': ['*']
            }
        });
        if (selected?.length) {
            await configuration().update(
                language + 'TemplatePath', selected[0].fsPath, vscode.ConfigurationTarget.Global
            );
            void vscode.window.showInformationMessage('New ' + languages[language].label + ' solutions will use ' + selected[0].fsPath);
        }
    };
    const templateWarning = (language: Language, message: string) => {
        void vscode.window.showWarningMessage(message, 'Choose Template').then(action => {
            if (action) {
                return chooseTemplate(language);
            }
        });
    };
    const editTemplate = async (language: Language) => {
        try {
            const file = templateFile(templateSetting(language), root, storage, language);
            await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(file));
        } catch (err) {
            templateWarning(language, 'Cannot open the template. ' + (err as Error).message);
        }
    };
    context.subscriptions.push(
        vscode.commands.registerCommand('looptoac.selectBuildPreset', async () => {
            const config = configuration();
            const current = config.get('buildPreset', 'Custom');
            const chosen = await vscode.window.showQuickPick(
                Object.entries(presets).map(([label, description]) => ({
                    label, description, detail: label === current ? 'Current preset' : undefined
                })),
                { title: 'C++ build preset', placeHolder: 'Applies to the next local run or stress test' }
            );
            if (chosen && chosen.label !== current) {
                const target = config.inspect('buildPreset')?.workspaceValue !== undefined
                    ? vscode.ConfigurationTarget.Workspace : vscode.ConfigurationTarget.Global;
                await config.update('buildPreset', chosen.label, target);
                void vscode.window.showInformationMessage('Universal CPH build preset: ' + chosen.label);
            }
        }),
        vscode.commands.registerCommand('looptoac.chooseCompiler', async () => {
            const files = await vscode.window.showOpenDialog({
                title: 'Choose a GCC-compatible C++ compiler',
                openLabel: 'Use Compiler', canSelectMany: false,
                filters: process.platform === 'win32' ? { Executable: ['exe'] } : undefined
            });
            if (files?.length) {
                await configuration().update(
                    'compilerPath', files[0].fsPath, vscode.ConfigurationTarget.Global
                );
            }
        }),
        vscode.commands.registerCommand('looptoac.clearBuildCache', async () => {
            await clearBuildCache();
            void vscode.window.showInformationMessage('Build cache cleared. The next run will recompile.');
        }),
        vscode.commands.registerCommand('looptoac.openSettings', () =>
            vscode.commands.executeCommand('workbench.action.openSettings', '@ext:' + context.extension.id)
        ),
        vscode.commands.registerCommand('looptoac.chooseCppTemplate', () => chooseTemplate('cpp')),
        vscode.commands.registerCommand('looptoac.editCppTemplate', () => editTemplate('cpp')),
        vscode.commands.registerCommand('looptoac.choosePythonTemplate', () => chooseTemplate('python')),
        vscode.commands.registerCommand('looptoac.editPythonTemplate', () => editTemplate('python'))
    );

    async function openSolution(folder: string, language: Language,
        data: { url: string; title: string; group?: string; samples: Sample[]; timeLimitMs?: unknown }, from?: ProblemSession) {
        const previous = sessions.get(data.url, language);
        const stem = problemName(data.url, previous?.title ?? data.title);
        let filename = sessions.filenameFor(data.url, stem, language);

        // Migrate a linked legacy file only on explicit reimport. Never
        // replace another solution or rename a file shared by two tasks.
        if (!from && language === 'cpp' && previous && filename !== stem + '.cpp' && !filename.startsWith(stem + '_')) {
            const oldPath = path.join(folder, filename);
            const nextPath = path.join(folder, stem + '.cpp');
            const links = [...sessions.values()].filter(s =>
                [filename, stem + '.cpp'].some(name => name.toLowerCase() === s.filename.toLowerCase()));
            if (links.length === 1 && !fs.existsSync(nextPath)) {
                let renamed = !fs.existsSync(oldPath);
                if (!renamed) {
                    const edit = new vscode.WorkspaceEdit();
                    edit.renameFile(vscode.Uri.file(oldPath), vscode.Uri.file(nextPath), { overwrite: false });
                    renamed = await vscode.workspace.applyEdit(edit);
                }
                if (renamed) {
                    filename = stem + '.cpp';
                    sessions.renameFile(data.url, filename);
                }
            }
        }
        const source = path.join(folder, filename);
        const cursor = createSolution(source, templateSetting(language), storage, message => templateWarning(language, message), {
            url: data.url, id: stem, title: data.title, group: data.group ?? previous?.group,
            timeLimitMs: resolveLimit(previous ? previous.timeLimitMs : from?.timeLimitMs,
                data.timeLimitMs, previous?.importedTimeLimitMs, configuration().get('timeLimitMs'))
        });
        const doc = await vscode.workspace.openTextDocument(source);
        const options: vscode.TextDocumentShowOptions = { preview: false };
        if (cursor) {
            // Reveal the sidebar first so the editor keeps keyboard focus at the marker.
            await vscode.commands.executeCommand('looptoac.testcasesView.focus');
            options.selection = new vscode.Range(cursor.line, cursor.character, cursor.line, cursor.character);
        }
        // The editor change event can fire before showTextDocument resolves.
        // Render once with the imported samples, skipping a transient empty sidebar.
        opening.add(doc);
        try {
            await vscode.window.showTextDocument(doc, options);
        } finally {
            opening.delete(doc);
        }

        // Switching back should reopen the saved cases, without treating a switch as a fresh import.
        if (from && previous) {
            if (!sessions.selectFile(folder, source)) {
                throw new Error('This file is linked to multiple tasks. Reimport the problem to select it.');
            }
        } else {
            sessions.open(data.url, data.title, filename, data.samples, data.timeLimitMs, data.group);
            if (from) {
                sessions.updateSamples(data.url, from.samples, language);
                sessions.updateLimit(data.url, from.timeLimitMs, language);
            }
        }
        display(sessions.get(data.url, language)!, folder, !cursor);
        await sessions.flush();
    }

    const app =
        express();

    const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 80);
    const address = 'localhost:' + serverConfig.port;
    const checkUpdates = 'looptoac.checkBrowserUpdates';
    let serverState: ServerState = 'waiting';
    const updates = new BrowserUpdates(context.globalState, () => showState(serverState));
    function showState(state: ServerState) {
        serverState = state;
        if (state === 'listening') {
            status.text = (updates.available ? '$(cloud-download)' : '$(plug)') + ' Universal CPH';
            status.tooltip = 'Universal CPH is listening on ' + address + ' for the browser extension.\n' + updates.tooltip;
            status.command = checkUpdates;
        } else {
            status.text = '$(debug-disconnect) Universal CPH';
            status.tooltip = 'Another VS Code window is using ' + address + ', so imports go there. '
                + 'This window takes over when that one closes.';
            status.command = undefined;
        }
        status.show();
    }
    context.subscriptions.push(status, updates,
        vscode.commands.registerCommand(checkUpdates, () => updates.check()),
        vscode.workspace.onDidChangeConfiguration(event => {
            if (settingChanged(event, 'autoCheckBrowserUpdates')) { showState(serverState); }
        })
    );

    app.use(guard);

    app.use(express.json({ limit: '10mb' }));

    // =========================
    // TEST ROUTE
    // =========================
    app.get(

        '/',

        (req,res)=>{

            res.send(
                'Universal CPH running'
            );
        }
    );

    app.post('/contest', async (req, res) => {
        const { url, schedule } = req.body ?? {};
        if (typeof url !== 'string' || !contestId(url) || !isSchedule(schedule)) {
            res.status(400).json({ error: 'Invalid contest schedule.' });
            return;
        }
        timer.follow(url, schedule, true);
        await timer.flush();
        res.json({ success: true });
        updates.connected(req.get('X-LoopToAC-Browser-Version'));
        void vscode.commands.executeCommand('looptoac.testcasesView.focus');
    });

    app.post('/claim', (req, res) => {
        const { token, url } = req.body ?? {};
        const job = typeof token === 'string' && typeof url === 'string'
            ? tracker.claim(token, url, req.body.supportsPython === true) : undefined;
        res.set('Cache-Control', 'no-store').json(job ?? { type: 'none' });
        if (job) { updates.connected(req.get('X-LoopToAC-Browser-Version')); }
    });

    app.post('/verdict', (req, res) => {
        res.sendStatus(req.body && tracker.report(req.body) ? 204 : 409);
    });

    app.post('/verdict/detail', (req, res) => {
        const { url, id } = req.body ?? {};
        if (!/^chrome-extension:\/\/[a-p]{32}$/.test(req.get('origin') ?? '')
            || typeof url !== 'string' || taskInfo(url)?.url !== url
            || typeof id !== 'string' || !/^\d{1,16}$/.test(id)) {
            res.sendStatus(400);
            return;
        }
        res.sendStatus(tracker.reconcile(url, history.latest(url), req.body) ? 204 : 409);
    });

    // =========================
    // RECEIVE PROBLEM FROM BROWSER
    // =========================
    app.post(

        '/',

        async (req: any,res: any)=>{

            try{

                const data =
                    req.body;

                const task = typeof data?.url === 'string' && taskInfo(data.url);
                if (!task) {
                    res.status(400).json({ error: 'Expected an AtCoder, Codeforces, CodeChef or CSES problem URL.' });
                    return;
                }
                if (!isSamples(data.samples)) {
                    res.status(400).json({ error: 'Samples must be a list of { input, output } text pairs.' });
                    return;
                }

                // CHECK WORKSPACE
                const workspaceFolders =
                    vscode.workspace.workspaceFolders;

                if(
                    !workspaceFolders
                ){

                    vscode.window.showErrorMessage(
                        'Open a folder in VS Code first'
                    );

                    res.status(400).json({

                        error:
                            'No folder open'
                    });

                    return;
                }

                // ROOT FOLDER
                const folder =
                    workspaceFolders[0]
                    .uri.fsPath;

                // Prefer the problem index displayed by AtCoder.
                const rawTitle =
                    typeof data.title === 'string' && data.title.trim()
                        ? data.title.trim()
                        : 'problem';

                const language = configuration().get('defaultLanguage') === 'python'
                    ? 'python' : 'cpp';
                timer.follow(task.url, data.schedule);
                await openSolution(folder, language, {
                    url: task.platform === 'AtCoder' ? data.url : task.url,
                    group: typeof data.group === 'string' ? data.group.trim().slice(0, 512) || undefined : undefined,
                    title: rawTitle, samples: data.samples, timeLimitMs: data.timeLimitMs
                });
                res.json({

                    success:true
                });
                updates.connected(req.get('X-LoopToAC-Browser-Version'));
            }
            catch(err:any){

                console.log(err);

                res.status(500).json({

                    error:err.message
                });
            }
        }
    );

    // =========================
    // START SERVER
    // =========================
    app.use(notFound);
    app.use(jsonErrors);

    context.subscriptions.push(serve(app, showState));
}

export async function deactivate() {
    testcaseSidebar.stopExecution();
    await Promise.all([store?.flush(), historyStore?.flush(), clock?.flush(), clearBuildCache()]);
}
