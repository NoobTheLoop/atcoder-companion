import { commands, fakeDocument, fakeView, messages, resetVscode, statusItems, views, vscode } from './vscodeStub';
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as net from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import { activate, deactivate } from '../extension';
import { serverConfig } from '../server';
import { testcaseSidebar } from '../panel';

const port = 10943;
const ORIGIN = 'chrome-extension://' + 'abcdefghijklmnopabcdefghijklmnop';
const task = 'https://atcoder.jp/contests/abc350/tasks/abc350_a';

serverConfig.port = port;
serverConfig.retryMs = 50;

interface Reply { status: number; headers: http.IncomingHttpHeaders; body: any }

function send(method: string, pathname: string,
    options: { body?: unknown; raw?: string; origin?: string | null; host?: string } = {}): Promise<Reply> {
    const headers: Record<string, string> = { Host: options.host ?? 'localhost:' + port };
    if (options.origin !== null) {
        headers.Origin = options.origin ?? ORIGIN;
    }
    const payload = options.raw ?? (options.body === undefined ? undefined : JSON.stringify(options.body));
    if (payload !== undefined) {
        headers['Content-Type'] = 'application/json';
    }
    return new Promise((resolve, reject) => {
        const req = http.request({ host: 'localhost', port, path: pathname, method, headers }, res => {
            let text = '';
            res.setEncoding('utf8');
            res.on('data', chunk => text += chunk);
            res.on('end', () => {
                let body: any = text;
                try { body = JSON.parse(text); } catch { }
                resolve({ status: res.statusCode!, headers: res.headers, body });
            });
        });
        req.on('error', reject);
        req.end(payload);
    });
}

const listening = () => send('GET', '/').then(() => true, () => false);

async function waitFor(check: () => boolean | Promise<boolean>, what: string, ms = 3000) {
    const end = Date.now() + ms;
    while (!await check()) {
        assert.ok(Date.now() < end, 'timed out waiting until ' + what);
        await new Promise(resolve => setTimeout(resolve, 20));
    }
}

function memento() {
    const values = new Map<string, unknown>();
    return {
        get: (key: string, fallback?: unknown) => values.has(key) ? values.get(key) : fallback,
        update: async (key: string, value: unknown) => { values.set(key, value); },
        keys: () => [...values.keys()]
    };
}

function start() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'companion-server-'));
    const context: any = {
        subscriptions: [] as { dispose(): unknown }[],
        workspaceState: memento(), globalState: memento(),
        globalStorageUri: { fsPath: path.join(dir, 'storage') },
        extension: { id: 'test.atcoderhelper' }
    };
    vscode.workspace.workspaceFolders = [{ uri: { scheme: 'file', fsPath: dir } }];
    activate(context);
    return {
        dir, context,
        async stop() {
            for (const item of context.subscriptions.splice(0)) {
                item.dispose();
            }
            await deactivate();
            fs.rmSync(dir, { recursive: true, force: true });
        }
    };
}

function blockPort() {
    const blocker = net.createServer();
    return new Promise<net.Server>((resolve, reject) => {
        blocker.once('error', reject);
        blocker.listen(port, 'localhost', () => resolve(blocker));
    });
}

const sample = (input: string, output: string) => ({ input, output });

suite('Extension activation and local server', function () {
    this.timeout(10000);
    let app: ReturnType<typeof start>;
    setup(async () => {
        resetVscode();
        app = start();
        await waitFor(listening, 'the server listens');
    });
    teardown(() => app.stop());

    test('activation registers every contributed command, the sidebar and the server status', async () => {
        const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../../package.json'), 'utf8'));
        for (const { command } of manifest.contributes.commands) {
            assert.ok(commands.has(command), command + ' is registered');
        }
        assert.ok(views.has(manifest.contributes.views['atcoderhelper-sidebar'][0].id));
        await waitFor(() => statusItems.some(i => /listening/i.test(String(i.tooltip))), 'the status bar shows the server');
    });

    test('submit opens AtCoder and hands the code to the browser extension exactly once', async () => {
        assert.equal((await send('POST', '/', { body: { url: task, title: 'A - Demo', samples: [] } })).status, 200);
        const file = path.join(app.dir, 'ABC 350 A.cpp');
        fs.writeFileSync(file, 'int main() { return 0; }\n');
        vscode.workspace.openTextDocument = async (fsPath: string) =>
            fakeDocument('file', fsPath, fs.readFileSync(fsPath, 'utf8'));
        const opened: string[] = [];
        vscode.env.openExternal = async (uri: any) => { opened.push(uri.toString()); return true; };

        const view = fakeView();
        views.get('atcoderhelper.testcasesView').resolveWebviewView(view.view);
        const revision = view.view.webview.html.match(/data-revision="(\d+)"/)?.[1];
        assert.ok(revision, 'the sidebar renders a revision');
        await view.send({ type: 'submit', revision, problemUrl: task });
        assert.deepEqual(view.posted.filter(m => m.type === 'submit_error'), []);
        assert.equal(opened.length, 1);
        const page = opened[0];
        assert.match(page, /^https:\/\/atcoder\.jp\/contests\/abc350\/submit\?taskScreenName=abc350_a#companion-[\da-f-]{36}$/);
        const token = page.split('#companion-')[1];

        assert.deepEqual((await send('POST', '/claim', { body: { token, url: page.replace('abc350_a', 'abc350_b') } })).body,
            { type: 'none' }, 'another page gets nothing');
        const claim = await send('POST', '/claim', { body: { token, url: page } });
        assert.equal(claim.headers['cache-control'], 'no-store');
        assert.deepEqual(claim.body, { type: 'submit', code: 'int main() { return 0; }\n', url: task });
        assert.deepEqual((await send('POST', '/claim', { body: { token, url: page } })).body, { type: 'none' });

        assert.equal((await send('POST', '/verdict', { body: { token, url: task, status: 'waiting' } })).status, 204);
        assert.equal(view.posted.filter(m => m.type === 'verdict').at(-1)?.verdict.status, 'waiting');
        await view.send({ type: 'submit', revision, problemUrl: task });
        assert.equal(opened.length, 1, 'a second submit is refused while one is pending');
        assert.match(view.posted.filter(m => m.type === 'submit_error').at(-1)?.error, /Already tracking/);
    });

    test('only the browser extension, through localhost, may call it', async () => {
        assert.equal((await send('GET', '/')).status, 200);
        for (const origin of [null, 'https://atcoder.jp', 'https://evil.example', 'chrome-extension://abc',
            ORIGIN + '.evil.example', 'chrome-extension://' + 'q'.repeat(32), 'null']) {
            assert.equal((await send('GET', '/', { origin })).status, 403, 'origin ' + origin);
            assert.equal((await send('POST', '/claim', { origin, body: {} })).status, 403, 'claim from ' + origin);
            assert.equal((await send('OPTIONS', '/', { origin })).status, 403, 'preflight from ' + origin);
        }
        for (const host of ['127.0.0.1:' + port, 'evil.example:' + port, 'localhost', 'localhost:1']) {
            assert.equal((await send('GET', '/', { host })).status, 403, 'host ' + host);
        }
        const allowed = await send('POST', '/claim', { body: { token: 'x', url: 'y' } });
        assert.equal(allowed.status, 200);
        assert.equal(allowed.headers['access-control-allow-origin'], undefined, 'no CORS headers are needed');
    });

    test('the unused session list is gone', async () => {
        const reply = await send('GET', '/sessions');
        assert.equal(reply.status, 404);
        assert.equal(typeof reply.body.error, 'string');
    });

    test('import accepts only an array of string samples', async () => {
        for (const samples of [undefined, null, 'x', {}, [null], [1], [{ input: '1' }], [{ input: 1, output: '2' }],
            [{ input: '1', output: ['2'] }], [sample('1', '2'), { output: '3' }]]) {
            const reply = await send('POST', '/', { body: { url: task, title: 'A - Demo', samples } });
            assert.equal(reply.status, 400, JSON.stringify(samples));
            assert.match(reply.body.error, /sample/i);
        }
        assert.ok(!fs.existsSync(path.join(app.dir, 'ABC 350 A.cpp')), 'nothing is created for a bad import');
        const reply = await send('POST', '/', { body: { url: task, title: 'A - Demo', samples: [sample('1\n', '2\n')] } });
        assert.equal(reply.status, 200);
        assert.ok(fs.existsSync(path.join(app.dir, 'ABC 350 A.cpp')));
    });

    test('reimport refreshes unedited samples and Reset Samples restores the import', async () => {
        const shown = () => (testcaseSidebar as any)._samples;
        const importTask = (samples: object[]) => send('POST', '/', { body: { url: task, title: 'A - Demo', samples } });
        const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../../package.json'), 'utf8'));
        assert.ok(manifest.contributes.commands.some((c: any) => c.command === 'atcoderhelper.resetSamples'));

        await importTask([sample('1', '2')]);
        await importTask([sample('1', '3')]);
        assert.deepEqual(shown(), [sample('1', '3')]);
        (testcaseSidebar as any)._meta.onSamplesChanged([sample('9', '9')]);
        await importTask([sample('1', '4')]);
        assert.deepEqual(shown(), [sample('9', '9')], 'edits are kept');
        const prompts: string[] = [];
        vscode.window.showWarningMessage = async (text: string, options: any, choice: string) => {
            prompts.push(text);
            assert.equal(options.modal, true);
            return prompts.length === 1 ? undefined : choice;
        };
        await commands.get('atcoderhelper.resetSamples')!();
        assert.deepEqual(shown(), [sample('9', '9')], 'dismissing the prompt keeps the edits');
        await commands.get('atcoderhelper.resetSamples')!();
        assert.deepEqual(shown(), [sample('1', '4')]);
        assert.equal(prompts.length, 2);
    });

    test('import passes the task time limit to the sidebar', async () => {
        const meta = () => (testcaseSidebar as any)._meta;
        const body = (timeLimitMs: unknown) => ({ body: { url: task, title: 'A - Demo', samples: [], timeLimitMs } });
        assert.equal((await send('POST', '/', body(3000))).status, 200);
        assert.equal(meta().importedTimeLimitMs, 3000);
        assert.equal((await send('POST', '/', body('fast'))).status, 200, 'a bad limit does not block the import');
        assert.equal(meta().importedTimeLimitMs, 3000);
    });

    test('large imports fit and every error is JSON', async () => {
        const big = 'x'.repeat(1024 * 1024);
        const samples = [sample(big, big), sample(big, big), sample(big, big)];
        assert.equal((await send('POST', '/', { body: { url: task, title: 'A - Demo', samples } })).status, 200);

        const malformed = await send('POST', '/', { raw: '{"url":' });
        assert.equal(malformed.status, 400);
        assert.equal(typeof malformed.body.error, 'string');

        const huge = 'x'.repeat(11 * 1024 * 1024);
        const tooLarge = await send('POST', '/', { body: { url: task, samples: [sample(huge, '')] } });
        assert.equal(tooLarge.status, 413);
        assert.match(tooLarge.body.error, /large/i);

        const badUrl = await send('POST', '/', { body: { url: 'https://evil.example/', samples: [] } });
        assert.equal(badUrl.status, 400);
        assert.equal(typeof badUrl.body.error, 'string');
    });
});

suite('Local server port', function () {
    this.timeout(10000);
    setup(resetVscode);

    test('waits for a busy port and takes over when it is freed, without an error popup', async () => {
        const blocker = await blockPort();
        const app = start();
        try {
            const item = () => statusItems.find(i => /localhost:\d+/.test(String(i.tooltip)));
            await waitFor(() => !!item()?.visible && /another VS Code window/i.test(String(item()!.tooltip)),
                'the status bar reports the busy port');
            assert.deepEqual(messages.filter(m => m.startsWith('error')), []);
            await new Promise(resolve => blocker.close(resolve));
            await waitFor(listening, 'this window takes over the port');
            await waitFor(() => /listening/i.test(String(item()!.tooltip)), 'the status bar reports the server');
        } finally {
            if (blocker.listening) {
                await new Promise(resolve => blocker.close(resolve));
            }
            await app.stop();
        }
        assert.equal(await listening(), false, 'dispose closes the server');
        assert.ok(statusItems.every(i => i.disposed), 'dispose removes the status bar items');
    });

    test('dispose while waiting cancels the retry', async () => {
        const blocker = await blockPort();
        const app = start();
        await new Promise(resolve => setTimeout(resolve, serverConfig.retryMs * 2));
        await app.stop();
        await new Promise(resolve => blocker.close(resolve));
        await new Promise(resolve => setTimeout(resolve, serverConfig.retryMs * 5));
        assert.equal(await listening(), false, 'no retry after dispose');
    });

    test('activates after startup, not on every event', () => {
        const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../../package.json'), 'utf8'));
        assert.deepEqual(manifest.activationEvents, ['onStartupFinished']);
    });
});
