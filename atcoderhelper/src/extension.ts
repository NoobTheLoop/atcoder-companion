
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
import { createSolution, templateFile } from './cppTemplate';
import { problemName, ProblemSession, Sample, SessionStore } from './sessions';

const fs = require('fs');

const path = require('path');

let store: SessionStore | undefined;
let clock: ContestTimer | undefined;
let historyStore: SubmissionHistory | undefined;

export function activate(
    context: vscode.ExtensionContext
) {

    console.log(
        'AtCoder Helper Active'
    );

    const timer = new ContestTimer(context.workspaceState, value => testcaseSidebar.updateTimer(value));
    clock = timer;
    context.subscriptions.push(timer,
        vscode.commands.registerCommand('atcoderhelper.contestTimer', () => timer.menu()),
        vscode.window.onDidChangeWindowState(event => { if (event.focused) { timer.refresh(); } })
    );

    const sessions = new SessionStore(context.workspaceState, err => {
        console.error('Failed to save AtCoder sessions', err);
        void vscode.window.showWarningMessage('Could not save AtCoder testcases for this workspace.');
    });
    store = sessions;
    const history = new SubmissionHistory(context.workspaceState, err => {
        console.error('Failed to save submission history', err);
        void vscode.window.showWarningMessage('Could not save AtCoder submission history.');
    });
    historyStore = history;
    testcaseSidebar.history = history;
    testcaseSidebar.stressState = context.workspaceState;
    const diagnostics = vscode.window.createOutputChannel('AtCoder C++');
    context.subscriptions.push(diagnostics);
    testcaseSidebar.compilerDiagnostics = (file, text) => {
        diagnostics.appendLine('Build warnings for ' + file);
        diagnostics.appendLine(text.trimEnd());
    };
    const tracker = new VerdictTracker((key, verdict) => {
        if (history.record(key, sessions.get(key)?.title ?? '', verdict)) {
            testcaseSidebar.refreshHistory();
        }
        testcaseSidebar.updateVerdict(key, verdict);
    });
    context.subscriptions.push(tracker);

    async function submit(url: string, code: string) {
        const { token, page } = tracker.begin(url, code);
        try {
            if (!await vscode.env.openExternal(vscode.Uri.parse(page))) {
                throw new Error('Could not open AtCoder in the browser.');
            }
        } catch (error) {
            tracker.stop(token, 'blocked');
            throw error;
        }
    }

    const standalone = new Map<string, Sample[]>();
    let displayedFile: string | undefined;
    let displayedTask: string | undefined;

    function display(session: ProblemSession, folder: string, focus: boolean) {
        displayedFile = path.join(folder, session.filename);
        displayedTask = session.url;
        testcaseSidebar.showProblem(session.samples, {
            title: problemName(session.url, session.title),
            subtitle: session.title.replace(/^\S+\s+-\s+/, ''),
            url: session.url,
            cppPath: displayedFile,
            submit: code => submit(session.url, code),
            verdict: tracker.get(session.url) ?? history.latest(session.url),
            timeLimitMs: session.timeLimitMs,
            importedTimeLimitMs: session.importedTimeLimitMs,
            onLimitChanged: limit => sessions.updateLimit(session.url, limit),
            onSamplesChanged: samples => sessions.updateSamples(session.url, samples),
            tracking: {
                mayHaveSubmitted: () => tracker.mayHaveSubmitted(session.url),
                cancel: () => tracker.cancel(session.url)
            }
        }, focus);
    }

    function followEditor(editor: vscode.TextEditor | undefined, restoring = false) {
        const uri = editor?.document.uri;
        if (!uri || uri.scheme !== 'file' || !/\.cpp$/i.test(uri.fsPath)) {
            return false;
        }
        const file = uri.fsPath;
        if (displayedFile === file) {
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
                cppPath: file,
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
            if (event.affectsConfiguration('atcoderhelper.timeLimitMs')) {
                testcaseSidebar.refreshLimit();
            }
            if (event.affectsConfiguration('atcoderhelper.onlineJudge')) {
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
        vscode.commands.registerCommand('atcoderhelper.stopExecution', () => testcaseSidebar.stopExecution()),
        vscode.commands.registerCommand('atcoderhelper.resetSamples', async () => {
            const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
            const session = displayedTask ? sessions.get(displayedTask) : undefined;
            if (!session || !folder) {
                void vscode.window.showInformationMessage('Open an imported AtCoder task first.');
                return;
            }
            if (!session.imported) {
                void vscode.window.showInformationMessage('Import this task from AtCoder again, then reset its samples.');
                return;
            }
            const changed = JSON.stringify(session.samples) !== JSON.stringify(session.imported);
            if (changed && await vscode.window.showWarningMessage(
                'Replace your ' + session.samples.length + ' test case(s) with the ' + session.imported.length
                    + ' sample(s) from AtCoder? Your edits will be lost.',
                { modal: true }, 'Reset Samples') !== 'Reset Samples') {
                return;
            }
            const reset = sessions.resetSamples(session.url);
            if (reset) {
                display(reset, folder, false);
            }
        }),
        vscode.commands.registerCommand('atcoderhelper.openTestcases', () => {
            vscode.commands.executeCommand('atcoderhelper.testcasesView.focus');
        })
    );

    const storage = context.globalStorageUri.fsPath;
    const templateSetting = () => vscode.workspace.getConfiguration('atcoderhelper').get<string>('cppTemplatePath', '');
    const chooseTemplate = async () => {
        const selected = await vscode.window.showOpenDialog({
            title: 'Choose C++ Template',
            openLabel: 'Use Template',
            canSelectMany: false,
            filters: { 'C++ templates': ['cpp', 'cc', 'cxx', 'hpp', 'txt'], 'All files': ['*'] }
        });
        if (selected?.length) {
            await vscode.workspace.getConfiguration('atcoderhelper').update(
                'cppTemplatePath', selected[0].fsPath, vscode.ConfigurationTarget.Global
            );
            void vscode.window.showInformationMessage('New AtCoder solutions will use ' + selected[0].fsPath);
        }
    };
    const templateWarning = (message: string) => {
        void vscode.window.showWarningMessage(message, 'Choose Template').then(action => {
            if (action) {
                return chooseTemplate();
            }
        });
    };
    context.subscriptions.push(
        vscode.commands.registerCommand('atcoderhelper.selectBuildPreset', async () => {
            const config = vscode.workspace.getConfiguration('atcoderhelper');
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
                void vscode.window.showInformationMessage('AtCoder build preset: ' + chosen.label);
            }
        }),
        vscode.commands.registerCommand('atcoderhelper.chooseCompiler', async () => {
            const files = await vscode.window.showOpenDialog({
                title: 'Choose a GCC-compatible C++ compiler',
                openLabel: 'Use Compiler', canSelectMany: false,
                filters: process.platform === 'win32' ? { Executable: ['exe'] } : undefined
            });
            if (files?.length) {
                await vscode.workspace.getConfiguration('atcoderhelper').update(
                    'compilerPath', files[0].fsPath, vscode.ConfigurationTarget.Global
                );
            }
        }),
        vscode.commands.registerCommand('atcoderhelper.clearBuildCache', () => {
            clearBuildCache();
            void vscode.window.showInformationMessage('Build cache cleared. The next run will recompile.');
        }),
        vscode.commands.registerCommand('atcoderhelper.openSettings', () =>
            vscode.commands.executeCommand('workbench.action.openSettings', '@ext:' + context.extension.id)
        ),
        vscode.commands.registerCommand('atcoderhelper.chooseCppTemplate', chooseTemplate),
        vscode.commands.registerCommand('atcoderhelper.editCppTemplate', async () => {
            try {
                const file = templateFile(templateSetting(), vscode.workspace.workspaceFolders?.[0]?.uri.fsPath, storage);
                await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(file));
            } catch (err) {
                templateWarning('Cannot open the C++ template. ' + (err as Error).message);
            }
        })
    );

    const app =
        express();

    app.use(guard);

    app.use(express.json({ limit: '10mb' }));

    // =========================
    // TEST ROUTE
    // =========================
    app.get(

        '/',

        (req,res)=>{

            res.send(
                'AtCoder Helper Running'
            );
        }
    );

    app.post('/contest', async (req, res) => {
        const { url, schedule } = req.body ?? {};
        if (typeof url !== 'string' || !contestId(url) || !isSchedule(schedule)) {
            res.status(400).json({ error: 'Invalid AtCoder contest schedule.' });
            return;
        }
        timer.follow(url, schedule, true);
        await timer.flush();
        res.json({ success: true });
        void vscode.commands.executeCommand('atcoderhelper.testcasesView.focus');
    });

    app.post('/claim', (req, res) => {
        const { token, url } = req.body ?? {};
        const job = typeof token === 'string' && typeof url === 'string'
            ? tracker.claim(token, url) : undefined;
        res.set('Cache-Control', 'no-store').json(job ?? { type: 'none' });
    });

    app.post('/verdict', (req, res) => {
        res.sendStatus(req.body && tracker.report(req.body) ? 204 : 409);
    });

    app.post('/verdict/detail', (req, res) => {
        const { url, id } = req.body ?? {};
        if (!/^chrome-extension:\/\/[a-p]{32}$/.test(req.get('origin') ?? '')
            || typeof url !== 'string' || !/^https:\/\/atcoder\.jp\/contests\/[\w-]+\/tasks\/[\w-]+$/.test(url)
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

                if (typeof data?.url !== 'string' || !/^https:\/\/atcoder\.jp\/contests\/[\w-]+\/tasks\/[\w-]+\/?(?:[?#].*)?$/.test(data.url)) {
                    res.status(400).json({ error: 'Expected an AtCoder task URL' });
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

                const previous = sessions.get(data.url);
                const stem = problemName(data.url, previous?.title ?? rawTitle);
                let filename = sessions.filenameFor(data.url, stem);

                // Migrate a linked legacy file only on explicit reimport. Never
                // replace another solution or rename a file shared by two tasks.
                if (previous && filename !== stem + '.cpp' && !filename.startsWith(stem + '_')) {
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
                            previous.filename = filename;
                        }
                    }
                }
                const cpp = path.join(folder, filename);
                createSolution(cpp, templateSetting(), storage, templateWarning);
                const doc = await vscode.workspace.openTextDocument(cpp);
                await vscode.window.showTextDocument(doc);

                timer.follow(data.url, data.schedule);
                const session = sessions.open(data.url, rawTitle, filename, data.samples, data.timeLimitMs);
                display(session, folder, true);
                await sessions.flush();
                res.json({

                    success:true
                });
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

    const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 80);
    const address = 'localhost:' + serverConfig.port;
    const showState = (state: ServerState) => {
        status.text = state === 'listening' ? '$(plug) AtCoder' : '$(debug-disconnect) AtCoder';
        status.tooltip = state === 'listening'
            ? 'AtCoder Companion is listening on ' + address + ' for the browser extension.'
            : 'Another VS Code window is using ' + address + ', so imports go there. '
                + 'This window takes over when that one closes.';
        status.show();
    };
    context.subscriptions.push(status, serve(app, showState));
}

export async function deactivate() {
    testcaseSidebar.stopExecution();
    await Promise.all([store?.flush(), historyStore?.flush(), clock?.flush()]);
}
