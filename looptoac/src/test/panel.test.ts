import { fakeDocument, fakeView, messages, resetVscode, settings, vscode } from './vscodeStub';
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { TestcaseSidebarProvider } from '../panel';
import { StressPanel } from '../stressPanel';
import { findFileDocument } from '../documents';
import { compilerSettings } from '../compiler';
import { configuration } from '../settings';
import { SubmissionHistory } from '../history';

const url = 'https://atcoder.jp/contests/abc001/tasks/abc001_a';

function memento() {
    const values = new Map<string, unknown>();
    return {
        get: (key: string) => values.get(key),
        update: async (key: string, value: unknown) => { values.set(key, value); },
        keys: () => [...values.keys()]
    } as any;
}

async function submitWith(documents: any[], sourcePath: string) {
    vscode.workspace.textDocuments = documents;
    const submitted: string[] = [];
    const provider = new TestcaseSidebarProvider();
    provider.showProblem([], { url, sourcePath, submit: async code => { submitted.push(code); } }, false);
    const view = fakeView();
    provider.resolveWebviewView(view.view);
    await view.send({ type: 'submit', revision: String((provider as any).revision), problemUrl: url });
    return { submitted, posted: view.posted };
}

suite('Sidebar updates', () => {
    setup(resetVscode);

    test('edits one field at its current position without modifying the imported samples', async () => {
        const provider = new TestcaseSidebarProvider();
        const view = fakeView();
        const samples = [{ input: '1', output: '2' }, { input: '3', output: '4' }];
        const changes: any[][] = [];
        provider.showProblem(samples, { url, onSamplesChanged: updated => changes.push(updated) }, false);
        provider.resolveWebviewView(view.view);
        const revision = view.view.webview.html.match(/data-revision="(\d+)"/)[1];
        const edit = { type: 'sample_edited', revision, problemUrl: url, position: 1, field: 'output', value: '9' };
        await view.send(edit);
        assert.equal(changes[0][0], samples[0]);
        assert.deepEqual(changes[0][1], { input: '3', output: '9' });
        assert.equal(samples[1].output, '4');
        await view.send({ type: 'samples_updated', revision, problemUrl: url, samples: [samples[1]] });
        for (const invalid of [edit, { ...edit, position: 0, field: 'other' }, { ...edit, position: 0, value: 9 }]) {
            await view.send(invalid);
        }
        await view.send({ ...edit, position: 0, field: 'input' });
        assert.deepEqual(changes[2], [{ input: '9', output: '4' }]);
        provider.showProblem([], { url, onSamplesChanged: updated => changes.push(updated) }, false);
        await view.send({ ...edit, position: 0 });
        assert.equal(changes.length, 3);
    });

    test('sends only counts until history details are requested and resets on problem change', async () => {
        const provider = new TestcaseSidebarProvider();
        const view = fakeView();
        provider.history = new SubmissionHistory(memento(), err => { throw err; });
        const verdict = { id: '12', pending: false, status: 'AC', link: '' };
        provider.history.record(url, 'A', verdict);
        provider.history.record('https://www.codechef.com/problems/FLOW001', 'B', verdict);
        provider.showProblem([], { url }, false);
        provider.resolveWebviewView(view.view);
        const revision = view.view.webview.html.match(/data-revision="(\d+)"/)[1];
        const request = { type: 'history_ready', revision, problemUrl: url };
        await view.send(request);
        assert.deepEqual(view.posted.at(-1), { type: 'history_summary', revision, task: url, count: 1 });
        await view.send({ ...request, details: true });
        assert.equal(view.posted.at(-1).entries.length, 2);
        assert.ok(view.posted.at(-1).report);
        await view.send({ ...request, workspace: true });
        assert.equal(view.posted.at(-1).count, 2);
        await view.send({ ...request, details: true });
        provider.showProblem([], { url }, false);
        provider.refreshHistory();
        assert.equal(view.posted.at(-1).type, 'history_summary');
    });
});

suite('Universal CPH preferences', () => {
    setup(resetVscode);
    teardown(resetVscode);

    test('respects explicit looptoac settings and keeps legacy machine settings out of workspaces', async () => {
        const old = new Map<string, unknown>([
            ['onlineJudge', { workspaceValue: true }],
            ['pythonPath', { workspaceValue: 'workspace-python', globalValue: 'user-python' }],
            ['compilerPath', { workspaceValue: 'workspace-compiler' }],
            ['timeLimitMs', { workspaceValue: 3500 }]
        ]);
        const current = vscode.workspace.getConfiguration();
        vscode.workspace.getConfiguration = (section: string) => section === 'looptoac'
            ? { ...current, inspect: (key: string) => ({ globalValue: settings[key] }) }
            : { inspect: (key: string) => old.get(key) };

        const config = configuration();
        assert.equal(config.get('timeLimitMs', 2000), 3500);
        assert.equal(config.get('pythonPath'), 'user-python');
        assert.equal(config.get('compilerPath', 'g++'), 'g++');
        assert.equal(config.get('onlineJudge', false), true);
        await config.update('onlineJudge', false);
        assert.equal(config.get('onlineJudge', true), false);
    });
});

suite('Online Judge switch', () => {
    setup(resetVscode);

    function openPanel() {
        const provider = new TestcaseSidebarProvider();
        const view = fakeView();
        provider.resolveWebviewView(view.view);
        const revision = view.view.webview.html.match(/data-revision="(\d+)"/)[1];
        const toggle = (enabled: boolean) => view.send({ type: 'set_online_judge', revision, problemUrl: '', enabled });
        return { provider, view, toggle };
    }

    test('persists the compiler setting, restores the switch and follows Settings edits', async () => {
        const first = openPanel();
        assert.match(first.view.view.webview.html, /role="switch" aria-checked="false"/);
        await first.toggle(true);
        assert.equal(compilerSettings(vscode.workspace.getConfiguration()).onlineJudge, true);
        assert.equal(first.view.posted.at(-1).enabled, true);
        const next = openPanel();
        assert.match(next.view.view.webview.html, /role="switch" aria-checked="true"/);
        settings.onlineJudge = false;
        next.provider.refreshOnlineJudge();
        assert.equal(next.view.posted.at(-1).enabled, false);
    });

    test('ignores stale views and restores the current state after a settings error', async () => {
        const { provider, view, toggle } = openPanel();
        const config = vscode.workspace.getConfiguration();
        vscode.workspace.getConfiguration = () => ({
            ...config, update: async () => { throw new Error('read only'); }
        });
        await toggle(true);
        assert.match(messages[0], /read only/);
        assert.equal(view.posted.at(-1).enabled, false);
        assert.equal(view.posted.at(-1).settled, true);
        provider.showProblem([], { title: 'Another file' }, false);
        await toggle(true);
        assert.equal(messages.length, 1);
    });
});

suite('Linked source documents', () => {
    setup(resetVscode);

    test('submit saves and sends the file, not a git diff document with the same path', async () => {
        const file = path.join(os.tmpdir(), 'solution.cpp');
        const git = fakeDocument('git', file, 'old committed text');
        const real = fakeDocument('file', file, 'current editor text', true);
        const { submitted, posted } = await submitWith([git, real], file);
        assert.deepEqual(posted.filter(m => m.type === 'submit_error'), []);
        assert.equal(git.saved, 0);
        assert.equal(real.saved, 1);
        assert.deepEqual(submitted, ['current editor text']);
    });

    test('submit opens the file from disk when only a git document is open', async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-test-'));
        const file = path.join(dir, 'solution.cpp');
        fs.writeFileSync(file, 'disk text');
        vscode.workspace.openTextDocument = async (fsPath: string) =>
            fakeDocument('file', fsPath, fs.readFileSync(fsPath, 'utf8'));
        try {
            const { submitted } = await submitWith([fakeDocument('git', file, 'old committed text')], file);
            assert.deepEqual(submitted, ['disk text']);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    test('findFileDocument skips virtual documents and folds case only on Windows', () => {
        const docs = [fakeDocument('git', '/w/A.cpp', ''), fakeDocument('file', '/w/A.cpp', '')];
        assert.equal(findFileDocument(docs, '/w/A.cpp', 'linux'), docs[1]);
        assert.equal(findFileDocument(docs, '/w/a.cpp', 'linux'), undefined);
        assert.equal(findFileDocument(docs, '/w/a.cpp', 'win32'), docs[1]);
        assert.equal(findFileDocument([docs[0]], '/w/A.cpp', 'win32'), undefined);
    });

    test('path case is ignored only on Windows', async () => {
        const file = path.join(os.tmpdir(), 'Solution.cpp');
        const real = fakeDocument('file', file.toUpperCase(), 'editor text');
        vscode.workspace.openTextDocument = async (fsPath: string) => fakeDocument('file', fsPath, 'opened from disk');
        const { submitted } = await submitWith([real], file);
        // On other platforms the differently cased document is another file; the missing link is reported.
        assert.deepEqual(submitted, process.platform === 'win32' ? ['editor text'] : []);
    });

    test('without a linked path, a git editor is never chosen as the solution', async () => {
        const file = path.join(os.tmpdir(), 'solution.cpp');
        const git = fakeDocument('git', file, 'old committed text');
        const real = fakeDocument('file', file, 'current editor text');
        vscode.window.activeTextEditor = { document: git };
        vscode.window.visibleTextEditors = [{ document: git }, { document: real }];
        vscode.workspace.textDocuments = [git, real];
        const submitted: string[] = [];
        const provider = new TestcaseSidebarProvider();
        provider.showProblem([], { url, submit: async code => { submitted.push(code); } }, false);
        const view = fakeView();
        provider.resolveWebviewView(view.view);
        await view.send({ type: 'submit', revision: String((provider as any).revision), problemUrl: url });
        assert.deepEqual(submitted, ['current editor text']);
    });

    suite('Cancel tracking', () => {
        async function cancelWith(maySent: boolean, choice?: string) {
            const prompts: string[] = [];
            const opened: string[] = [];
            let cancelled = 0;
            vscode.window.showWarningMessage = async (text: string, options: any, ...items: string[]) => {
                assert.equal(options?.modal, true);
                prompts.push(text + ' [' + items.join('|') + ']');
                return choice;
            };
            vscode.env.openExternal = async (uri: any) => { opened.push(uri.toString()); return true; };
            const provider = new TestcaseSidebarProvider();
            const tracking = { mayHaveSubmitted: () => maySent, cancel: () => { cancelled++; return true; } };
            provider.showProblem([], { url, tracking } as any, false);
            const view = fakeView();
            provider.resolveWebviewView(view.view);
            await view.send({ type: 'cancel_tracking', revision: String((provider as any).revision), problemUrl: url });
            return { prompts, opened, cancelled };
        }

        test('cancels at once when nothing can have been sent', async () => {
            assert.deepEqual(await cancelWith(false), { prompts: [], opened: [], cancelled: 1 });
        });

        test('asks to check My Submissions first when a submission may have been sent', async () => {
            const check = await cancelWith(true, 'Open My Submissions');
            assert.equal(check.prompts.length, 1);
            assert.match(check.prompts[0], /My Submissions/);
            assert.deepEqual(check.opened, ['https://atcoder.jp/contests/abc001/submissions/me']);
            assert.equal(check.cancelled, 0);
            assert.equal((await cancelWith(true, undefined)).cancelled, 0);
            assert.equal((await cancelWith(true, 'Cancel tracking')).cancelled, 1);
        });
    });

    suite('Time limit', () => {
        async function limitWith(meta: object, input?: string) {
            const prompts: any[] = [];
            const changes: unknown[] = [];
            vscode.window.showInputBox = async (options: any) => { prompts.push(options); return input; };
            const provider = new TestcaseSidebarProvider();
            provider.showProblem([], { url, onLimitChanged: (l: unknown) => changes.push(l), ...meta } as any, false);
            const view = fakeView();
            provider.resolveWebviewView(view.view);
            const shown = Number(view.view.webview.html.match(/data-ms="(\d+)"/)?.[1]);
            await view.send({ type: 'edit_limit', revision: String((provider as any).revision), problemUrl: url });
            return { shown, prompts, changes, posted: view.posted.filter(m => m.type === 'limit').map(m => m.timeLimitMs) };
        }

        test('uses the override, then the imported limit, then the configured default', async () => {
            settings.timeLimitMs = 4000;
            assert.equal((await limitWith({ timeLimitMs: 750, importedTimeLimitMs: 3000 })).shown, 750);
            assert.equal((await limitWith({ importedTimeLimitMs: 3000 })).shown, 3000);
            assert.equal((await limitWith({})).shown, 4000);
        });

        test('clearing the override returns to the imported limit', async () => {
            settings.timeLimitMs = 4000;
            const result = await limitWith({ timeLimitMs: 750, importedTimeLimitMs: 3000 }, '');
            assert.match(result.prompts[0].prompt, /AtCoder.*3000 ms/);
            assert.deepEqual(result.changes, [undefined]);
            assert.deepEqual(result.posted, [3000]);
        });
    });

    test('stress testing saves dirty file documents, not git documents', async () => {
        const dir = os.tmpdir();
        const [solution, generator, reference] = ['sol.cpp', 'gen.cpp', 'ref.cpp'].map(name => path.join(dir, name));
        const state = memento();
        await state.update('looptoac.stress.v1:' + solution, { generator, reference });
        const controller = new AbortController();
        const docs = [generator, reference, solution].flatMap(file => [
            fakeDocument('git', file, 'old'), fakeDocument('file', file, 'new', true)
        ]);
        docs[5].save = async function () {
            this.saved++;
            this.isDirty = false;
            controller.abort(); // stop before anything is compiled
            return true;
        };
        vscode.workspace.textDocuments = docs;
        const replies: any[] = [];
        await new StressPanel(state, solution).start(1, 1, { signal: controller.signal }, reply => replies.push(reply));
        assert.deepEqual(docs.map(doc => doc.saved), [0, 1, 0, 1, 0, 1]);
        assert.equal(replies.at(-1).status, 'cancelled');
    });
});
