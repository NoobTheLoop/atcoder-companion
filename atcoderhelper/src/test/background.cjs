const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { VerdictTracker } = require('../../out/verdicts');
const script = file => fs.readFileSync(path.join(__dirname, '../../../web', file), 'utf8');
const contest = '/contests/abc488';
const task = contest + '/tasks/abc488_a';
const url = 'https://atcoder.jp' + task;
const row = (id, status, name = task) => ({
    querySelectorAll: () => [name, contest + '/submissions/' + id].map(href => ({ getAttribute: () => href })),
    cells: ['date', 'task', 'user', 'C++23', '100', '274 Byte', status, '1 ms', '3524 KiB', 'Detail']
        .map((textContent, i) => ({ textContent, querySelector: () => i === 1 }))
});

function setup(t) {
    let now = 1000000, closed = false, next = 0, onMessage, receive;
    const queue = new Map(), reads = [], pages = [], events = [];
    const tracker = new VerdictTracker((_, verdict) => events.push(verdict.status));
    t.after(() => tracker.dispose());
    const { token, page } = tracker.begin(url, 'solution');
    tracker.claim(token, page);
    const sent = now;
    const bridge = async (address, options) => {
        if (address.startsWith('https://')) {
            assert.equal(address, 'https://atcoder.jp' + contest + '/submissions/me');
            assert.equal(options.body, undefined);
            reads.push(address);
            const rows = pages.shift();
            if (!rows) {throw new Error('offline');}
            return { ok: true, url: address, text: async () => rows };
        }
        assert.equal(address, 'http://localhost:10043/verdict');
        const data = JSON.parse(options.body);
        assert.equal(data.code, undefined);
        return tracker.report(data) ? { ok: true } : { status: 409 };
    };
    const send = msg => new Promise(resolve => {
        assert.equal(msg.code, undefined);
        receive(msg, { id: 'local' }, resolve);
    });
    const chrome = {
        action: { onClicked: { addListener() {} } },
        runtime: {
            id: 'local', getURL: name => name, getContexts: async () => receive ? [{}] : [],
            sendMessage: send, onMessage: { addListener(fn) { onMessage = fn; } }
        },
        offscreen: { async createDocument(options) {
            assert.equal(options.url, 'tracking.html');
            const context = vm.createContext({
                URL, AbortSignal, fetch: bridge, Date: { now: () => now },
                setTimeout(fn, delay) { queue.set(++next, { fn, at: now + delay }); return next; },
                clearTimeout(key) { queue.delete(key); },
                window: { close() { closed = true; } },
                chrome: { runtime: { id: 'local', onMessage: { addListener(fn) { receive = fn; } } } },
                DOMParser: class { parseFromString(rows) {
                    return { querySelectorAll: () => rows, querySelector: s => s.includes('thead') };
                } }
            });
            vm.runInContext(script('verdict.js'), context);
            vm.runInContext(script('tracking.js'), context);
        } }
    };
    vm.runInNewContext(script('background.js'), { chrome, URL, AbortSignal, fetch: bridge });
    return {
        pages, reads, events, tracker, closed: () => closed,
        report: (status, id) => new Promise(resolve => {
            const message = { type: 'companionVerdict', token, url, status, id, before: 100, sent };
            assert.equal(onMessage(message, { id: 'local', url: page }, resolve), true);
        }),
        async tick() {
            const pair = [...queue].sort((a,b) => a[1].at - b[1].at)[0];
            assert.ok(pair, 'expected scheduled work');
            const [key, { fn, at }] = pair;
            queue.delete(key);
            now = at;
            await fn();
        }
    };
}

test('tab closed at confirmation: discover ID, track progress, stop and close', async t => {
    const s = setup(t);
    assert.equal(await s.report('confirming'), 'tracking');
    s.pages.push([], [row('100','AC'), row('101','WJ')], [row('101','2 / 15 WA')], [row('101','AC')]);
    for (let i = 0; i < 5; i++) {await s.tick();}
    assert.deepEqual(s.events.slice(2), ['confirming','WJ','2 / 15','AC']);
    assert.equal(s.tracker.get(url).id, '101');
    assert.equal(s.tracker.get(url).memory, '3524 KiB');
    assert.equal(s.reads.length, 4);
    assert.ok(s.closed());
});

test('closed after WJ: retry network failure and ignore newer submissions', async t => {
    const s = setup(t);
    await s.report('confirming');
    assert.equal(await s.report('WJ','101'), 'tracking');
    s.pages.push(null, [row('102','WA'), row('101','AC')]);
    await s.tick();
    await s.tick();
    assert.equal(s.tracker.get(url).status, 'AC');
    assert.equal(s.tracker.get(url).id, '101');
});

test('auto-submit handshake is answered without starting background tracking', async t => {
    const s = setup(t);
    assert.equal(await s.report('waiting'), 'ok');
    assert.equal(await s.report('submitting'), 'ok');
    assert.equal(s.reads.length, 0);
    assert.equal(s.tracker.get(url).status, 'submitting');
    s.tracker.cancel(url);
    assert.equal(await s.report('submitting'), 'expired');
});

test('two matching new rows are unconfirmed', async t => {
    const s = setup(t);
    await s.report('confirming');
    s.pages.push([row('101','AC'), row('102','WJ')]);
    await s.tick();
    assert.equal(s.tracker.get(url).status, 'unknown');
    assert.equal(s.tracker.get(url).id, undefined);
});

test('foreground final cancels a scheduled background read', async t => {
    const s = setup(t);
    await s.report('confirming');
    await s.report('AC','101');
    await s.tick();
    assert.ok(s.closed());
    assert.equal(s.reads.length, 0);
});

test('no match ends the attempt and frees Submit', async t => {
    const s = setup(t);
    await s.report('confirming');
    for (let i = 0; i < 8; i++) { s.pages.push([]); await s.tick(); }
    assert.equal(s.tracker.get(url).pending, false);
    assert.equal(s.tracker.get(url).status, 'unknown');
});

function importBridge(reply = () => ({ ok: true, status: 200, json: async () => ({ success: true }) })) {
    let onMessage;
    const calls = [];
    const chrome = {
        action: { onClicked: { addListener() {} } },
        runtime: { id: 'local', onMessage: { addListener(fn) { onMessage = fn; } } }
    };
    vm.runInNewContext(script('background.js'), {
        chrome, URL, AbortSignal,
        fetch: async (address, options) => {
            calls.push({ address, body: JSON.parse(options.body) });
            return reply(address);
        }
    });
    const send = (message, sender) => new Promise(resolve => {
        // Extension messaging serializes replies; this also drops the vm realm's prototypes.
        const pending = onMessage(message, { id: 'local', tab: { id: 1 }, ...sender },
            reply => resolve(JSON.parse(JSON.stringify(reply))));
        if (pending !== true) { resolve('ignored'); }
    });
    return { calls, send };
}

test('imports go through the worker to fixed endpoints, with the sender page as the URL', async () => {
    const b = importBridge();
    const page = url + '?lang=en';
    const samples = [{ input: '1\n', output: '2\n' }];
    assert.deepEqual(await b.send({ type: 'companionImport', url: 'https://evil.example/', endpoint: 'verdict',
        title: 'A - Demo', samples, schedule: undefined, timeLimitMs: 2500 }, { url: page }), { ok: true });
    const overview = 'https://atcoder.jp' + contest;
    const schedule = { start: 1, end: 2 };
    assert.deepEqual(await b.send({ type: 'companionContest', schedule }, { url: overview }), { ok: true });
    assert.deepEqual(b.calls, [
        { address: 'http://localhost:10043/', body: { url: page, title: 'A - Demo', samples, timeLimitMs: 2500 } },
        { address: 'http://localhost:10043/contest', body: { url: overview, schedule } }
    ]);
});

test('the worker ignores imports from other senders and pages', async () => {
    const b = importBridge();
    const message = { type: 'companionImport', title: 'A', samples: [] };
    assert.equal(await b.send(message, { url: 'https://evil.example/contests/abc488/tasks/abc488_a' }), 'ignored');
    assert.equal(await b.send(message, { url, id: 'another-extension' }), 'ignored');
    assert.equal(await b.send(message, { url: 'https://atcoder.jp' + contest + '/submissions/me' }), 'ignored');
    assert.equal(await b.send({ type: 'companionContest', schedule: {} }, { url }), 'ignored');
    assert.deepEqual(b.calls, []);
});

test('import failures come back with a message to show', async () => {
    const rejected = importBridge(() => ({ ok: false, status: 400, json: async () => ({ error: 'Open a folder first' }) }));
    assert.deepEqual(await rejected.send({ type: 'companionImport', title: 'A', samples: [] }, { url }),
        { ok: false, error: 'Open a folder first' });
    const offline = importBridge(() => { throw new TypeError('Failed to fetch'); });
    const result = await offline.send({ type: 'companionImport', title: 'A', samples: [] }, { url });
    assert.equal(result.ok, false);
    assert.match(result.error, /VS Code/);
});
