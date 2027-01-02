const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { VerdictTracker } = require('../../out/verdicts');
const script = file => fs.readFileSync(path.join(__dirname, '../../../web', file), 'utf8');
function worker(options) {
    options.chrome.runtime.getManifest = () => JSON.parse(script('manifest.json'));
    const context = vm.createContext({ ...options, importScripts: file => vm.runInContext(script(file), context) });
    vm.runInContext(script('background.js'), context);
}
const contest = '/contests/abc488';
const task = contest + '/tasks/abc488_a';
const url = 'https://atcoder.jp' + task;
const row = (id, status, name = task, language = 'C++23') => ({
    querySelectorAll: () => [name, contest + '/submissions/' + id].map(href => ({ getAttribute: () => href })),
    cells: ['date', 'task', 'user', language, '100', '274 Byte', status, '1 ms', '3524 KiB', 'Detail']
        .map((textContent, i) => ({ textContent, querySelector: () => i === 1 }))
});

function setup(t, language = 'cpp', problem = url) {
    let now = 1000000, closed = false, next = 0, onMessage, receive;
    const queue = new Map(), reads = [], pages = [], events = [];
    const tracker = new VerdictTracker((_, verdict) => events.push(verdict.status));
    t.after(() => tracker.dispose());
    const { token, page } = tracker.begin(problem, 'solution', language);
    tracker.claim(token, page, true);
    const sent = now;
    const bridge = async (address, options) => {
        if (address.startsWith('https://')) {
            const chef = problem.startsWith('https://www.codechef.com/');
            assert.equal(address, problem.startsWith('https://cses.fi/') ? 'https://cses.fi/problemset/result/102/'
                : chef ? 'https://www.codechef.com/api/problems/my-submissions/START100A/AIRINDEX'
                : problem === url ? 'https://atcoder.jp' + contest + '/submissions/me'
                : 'https://codeforces.com/contest/4/my?locale=en');
            assert.equal(options.body, undefined);
            reads.push(address);
            const rows = pages.shift();
            if (!rows) {throw new Error('offline');}
            return { ok: true, url: address, text: async () => rows, json: async () => ({ submissions: rows }) };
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
                    if (rows.querySelectorAll) {return rows;}
                    return { querySelectorAll: () => rows, querySelector: s => s.includes('thead') };
                } }
            });
            vm.runInContext(script('codeforces.js'), context);
            vm.runInContext(script('codechef.js'), context);
            vm.runInContext(script('cses.js'), context);
            vm.runInContext(script('verdict.js'), context);
            vm.runInContext(script('tracking.js'), context);
        } }
    };
    worker({ chrome, URL, AbortSignal, fetch: bridge });
    return {
        pages, reads, events, tracker, closed: () => closed,
        trackAnotherTask: () => send({
            type: 'trackVerdict', token: 'second', url: url.slice(0, -1) + 'b', before: 100, sent: now, language
        }),
        report: (status, id) => new Promise(resolve => {
            const message = { type: 'companionVerdict', token, url: problem, status, id, before: 100, sent, language };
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

test('overlapping polls for two tasks share a slow contest request past the freshness window', async t => {
    const s = setup(t);
    assert.equal(await s.report('confirming'), 'tracking');
    let finish;
    s.pages.push(new Promise(resolve => { finish = resolve; }));
    const first = s.tick();
    assert.equal(s.reads.length, 1);
    assert.equal(await s.trackAnotherTask(), true);
    const second = s.tick(); // Four seconds later, before the first fetch has resolved.
    finish([]);
    await Promise.all([first, second]);
    assert.equal(s.reads.length, 1);
    s.pages.push([row('101', 'AC')]);
    await s.tick();
    await s.tick();
    assert.equal(s.reads.length, 2, 'the next round refreshes the completed request once');
    assert.equal(s.tracker.get(url).status, 'AC');
});

test('pinned AtCoder reads skip unrelated cells and require an exact ID', () => {
    const context = vm.createContext({ URL });
    vm.runInContext(script('verdict.js'), context);
    const unrelated = row('1234', 'AC');
    Object.defineProperty(unrelated, 'cells', { get() { throw new Error('read unrelated cells'); } });
    const doc = { querySelectorAll: () => [unrelated, row('123', 'WJ')] };
    const results = context.loopToACVerdicts.readRows(doc, contest, '123');
    assert.equal(results.length, 1);
    assert.equal(results[0].status, 'WJ');
});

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

test('background tracking ignores C++ submissions for the same task when running Python', async t => {
    const s = setup(t, 'python');
    assert.equal(await s.report('confirming'), 'tracking');
    s.pages.push([row('101','WA'), row('102','AC',task,'Python (PyPy 3.11-v7.3.20)')]);
    await s.tick();
    assert.equal(s.tracker.get(url).id, '102');
    assert.equal(s.tracker.get(url).language, 'python');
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
    worker({
        chrome, URL, AbortSignal,
        fetch: async (address, options) => {
            calls.push({ address, body: options.body ? JSON.parse(options.body) : undefined });
            return reply(address, options);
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

test('Codeforces imports derive the canonical task and public schedule from the tab', async () => {
    const b = importBridge(() => ({ ok: true, json: async () => ({ result: [
        { id: 4, name: 'Round 4', startTimeSeconds: 20, durationSeconds: 60 }
    ] }) }));
    const message = { type: 'companionImport', title: 'A. Demo', url, samples: [], timeLimitMs: 1500 };
    const sender = { url: 'https://codeforces.com/problemset/problem/4/A?locale=en' };
    const root = 'https://codeforces.com/contest/4';
    assert.deepEqual(await b.send(message, sender), { ok: true });
    assert.deepEqual(await b.send({ type: 'companionContest' }, { url: root }), { ok: true });
    const schedule = { start: 20000, end: 80000 };
    assert.deepEqual(b.calls, [
        { address: 'https://codeforces.com/api/contest.list?gym=false', body: undefined },
        { address: 'http://localhost:10043/', body: { url: root + '/problem/A', title: 'A. Demo', group: 'Round 4', samples: [], timeLimitMs: 1500, schedule } },
        { address: 'http://localhost:10043/contest', body: { url: root, schedule } }
    ]);
    for (const url of ['https://codeforces.com.example/contest/4/problem/A', root + '/my', root + '/submit', root]) {
        assert.equal(await b.send(message, { url }), 'ignored');
    }
    assert.equal(await b.send({ type: 'companionClaim', page: root + '/submit' }, sender), 'ignored');
    assert.equal(await b.send({ type: 'companionClaim', page: 'https://atcoder.jp/contests/abc/submit' },
        { url: root + '/submit' }), 'ignored');
    assert.equal(b.calls.length, 3);
});

test('Codeforces Gym archive links import into the matching Gym without a regular contest lookup', async () => {
    const b = importBridge();
    const message = { type: 'companionImport', title: 'H. The FIB Mole', samples: [], timeLimitMs: 1000 };
    const url = 'https://codeforces.com/problemset/gymProblem/742725/H';
    assert.deepEqual(await b.send(message, { url }), { ok: true });
    assert.deepEqual(b.calls, [{ address: 'http://localhost:10043/', body: {
        url: 'https://codeforces.com/gym/742725/problem/H', title: message.title, samples: [], timeLimitMs: 1000
    } }]);
});

test('Codeforces imports work without a schedule', async () => {
    const b = importBridge(address => {
        if (address.startsWith('https:')) {throw new Error('API unavailable');}
        return { ok: true };
    });
    const message = { type: 'companionImport', title: 'B1. Test', group: 'Practice contest', samples: [] };
    for (const path of ['/gym/101/problem/B1', '/group/Team123/contest/102/problem/B1', '/contest/4/problem/B1']) {
        const url = 'https://codeforces.com' + path;
        assert.deepEqual(await b.send(message, { url }), { ok: true });
        assert.equal(b.calls.at(-1).body.url, url);
        assert.equal(b.calls.at(-1).body.group, 'Practice contest');
        assert.equal(b.calls.at(-1).body.schedule, undefined);
    }
});

test('CSES worker derives the task from the tab and restricts claims and result messages', async () => {
    const b = importBridge();
    const base = 'https://cses.fi/problemset/';
    const task = '/problemset/task/1068/';
    const message = { type: 'companionImport', title: 'Weird Algorithm', url, samples: [], timeLimitMs: 1000 };
    const sender = { url: base + 'task/1068#example' };
    assert.deepEqual(await b.send(message, sender), { ok: true });
    assert.deepEqual(b.calls[0].body, { url: base + 'task/1068/', title: message.title, group: 'CSES Problem Set',
        samples: [], timeLimitMs: 1000 });
    for (const url of ['https://cses.fi.example/problemset/task/1068/', base + 'result/102/', base + 'submit/1068/']) {
        assert.equal(await b.send(message, { url }), 'ignored');
    }
    const page = base + 'submit/1068/';
    assert.equal(await b.send({ type: 'companionClaim', page }, sender), 'ignored');
    assert.equal(await b.send({ type: 'companionClaim', page }, { url: base + 'submit/1092/' }), 'ignored');
    assert.equal(await b.send({ type: 'companionVerdict', url: base + 'task/1092/' }, { url: page }), 'ignored');
    const result = { url: base + 'result/102/' };
    const detail = { type: 'companionDetail', id: '102', status: 'AC', task };
    assert.equal(await b.send({ ...detail, id: '103' }, result), 'ignored');
    assert.equal(await b.send({ ...detail, task: '/problemset/submit/1068/' }, result), 'ignored');
    assert.equal(await b.send(detail, result), 'ok');
    assert.equal(b.calls.length, 2);
    assert.equal(b.calls[1].address, 'http://localhost:10043/verdict/detail');
    assert.equal(b.calls[1].body.url, base + 'task/1068/');
});

test('CSES background tracking requires a receipt and verifies the task and language after tab closure', async t => {
    const problem = 'https://cses.fi/problemset/task/1068/';
    const s = setup(t, 'python', problem);
    assert.equal(await s.report('confirming'), 'ok');
    assert.equal(await s.report('WJ', '102'), 'tracking');
    const result = (status, number = 1068, lang = 'Python3 (CPython3)') => ({
        querySelectorAll(selector) {
            if (!selector.includes('summary-table')) {return [];}
            return [['Task:', 'Demo'], ['Language:', lang], ['Status:', status], ['Result:', 'ACCEPTED']]
                .map(pair => ({ cells: pair.map(textContent => ({
                    textContent, querySelector: () => ({ getAttribute: () => '/problemset/task/' + number + '/' })
                })) }));
        }
    });
    s.pages.push(null, result('READY', 1092), result('READY', 1068, 'C++ (C++20)'), result('TESTING 50%'), result('READY'));
    for (let i = 0; i < 3; i++) {await s.tick();}
    assert.equal(s.events.at(-1), 'WJ');
    await s.tick();
    assert.equal(s.events.at(-1), 'Judging');
    await s.tick();
    assert.equal(s.events.at(-1), 'AC');
    assert.equal(s.tracker.get(problem).link, 'https://cses.fi/problemset/result/102/');
    assert.equal(s.reads.length, 5);
    await s.tick();
    assert.equal(s.closed(), true);
});

test('CodeChef toolbar imports use the sender and separate practice, contest and solution pages', async () => {
    const b = importBridge();
    const root = 'https://www.codechef.com';
    const message = { type: 'companionImport', title: 'Add', url, samples: [{ input: '1 2', output: '3' }] };
    for (const path of ['/problems/FLOW001', '/START100A/problems/AIRINDEX']) {
        const sender = { url: root + path + '?tab=statement' };
        assert.deepEqual(await b.send(message, sender), { ok: true });
        assert.equal(b.calls.at(-1).body.url, root + path);
        assert.equal(await b.send({ type: 'companionClaim', page: sender.url }, sender), 'ignored');
    }
    const schedule = { start: 1000, end: 2000 };
    await b.send({ type: 'companionContest', schedule }, { url: root + '/START100A' });
    assert.deepEqual(b.calls.at(-1).body, { url: root + '/START100A', schedule });
    for (const page of [root + '.example/problems/TEST', root + '/status/TEST', root + '/viewsolution/123',
        root + '/problems/../TEST', root + '/learn/course/python/LT/problems/TEST']) {
        assert.equal(await b.send(message, { url: page }), 'ignored');
    }
    const sender = { url: root + '/viewsolution/456' };
    const detail = { type: 'companionDetail', id: '456', task: '/problems/FLOW001', status: 'AC' };
    assert.equal(await b.send({ ...detail, id: '457' }, sender), 'ignored');
    assert.equal(await b.send(detail, sender), 'ok');
    assert.equal(b.calls.at(-1).body.url, root + detail.task);
    assert.equal(b.calls.length, 4);
});

test('CodeChef background tracking retries, ignores earlier IDs and pins one submission after tab closure', async t => {
    const problem = 'https://www.codechef.com/START100A/problems/AIRINDEX';
    const s = setup(t, 'python', problem);
    const submission = (id, result_code, language = 'PYTH 3') => ({ id, language, result_code, time: '0.015', memory: '2048' });
    assert.equal(await s.report('confirming'), 'tracking');
    s.pages.push([submission(100, 1), submission(101, 1, 'CPP20')], null,
        [submission(102, null)], [submission(103, 3), submission(102, '1')]);
    for (let i = 0; i < 5; i++) { await s.tick(); }
    assert.deepEqual(s.events.slice(2), ['confirming', 'Judging', 'AC']);
    assert.deepEqual(s.tracker.get(problem), {
        language: 'python', status: 'AC', id: '102', link: 'https://www.codechef.com/viewsolution/102',
        pending: false, time: '15 ms', memory: '2048 KiB'
    });
    assert.ok(s.closed());
});

test('CodeChef does not guess when two new submissions match', async t => {
    const s = setup(t, 'cpp', 'https://www.codechef.com/START100A/problems/AIRINDEX');
    await s.report('confirming');
    s.pages.push([{ id: 101, language: 'C++', result_code: 1 }, { id: 102, language: 'CPP20', result_code: 3 }]);
    await s.tick();
    assert.equal(s.events.at(-1), 'unknown');
});

test('Codeforces background tracking pins the correct language and ID after the tab closes', async t => {
    const problem = 'https://codeforces.com/contest/4/problem/A';
    const s = setup(t, 'python', problem);
    const submission = (id, verdict, lang = 'PyPy 3.10') => ({
        getAttribute: () => id, cells: [{}, { textContent: lang }],
        querySelector(selector) {
            if (selector.startsWith('a[')) {return {
                getAttribute: () => '/problemset/problem/4/A', closest: () => ({ cellIndex: 0 })
            };}
            if (selector.startsWith('[submissionVerdict]')) {return { getAttribute: () => verdict };}
            return null;
        }
    });
    assert.equal(await s.report('confirming'), 'tracking');
    s.pages.push([submission('101', 'TESTING'), submission('102', 'OK', 'GNU C++20')],
        [submission('101', 'PRETESTS_PASSED')], [submission('103', 'WRONG_ANSWER'), submission('101', 'OK')]);
    for (let i = 0; i < 3; i++) {await s.tick();}
    assert.deepEqual(s.events.slice(2), ['confirming', 'Judging', 'Pretests passed', 'AC']);
    assert.equal(s.tracker.get(problem).link, 'https://codeforces.com/contest/4/submission/101');
    assert.equal(s.tracker.get(problem).pending, false);
});

test('the worker reports its own version on imports, contest imports and submission claims', async () => {
    const versions = [];
    const b = importBridge((address, options) => {
        versions.push(options.headers['X-LoopToAC-Browser-Version']);
        return { ok: true, json: async () => ({ type: 'none' }) };
    });
    const page = 'https://atcoder.jp' + contest;
    await b.send({ type: 'companionImport', browserVersion: '999.0.0', samples: [] }, { url });
    await b.send({ type: 'companionContest', schedule: { start: 1, end: 2 } }, { url: page });
    const submit = page + '/submit';
    await b.send({ type: 'companionClaim', page: submit, token: 'test' }, { url: submit });
    assert.deepEqual(versions, Array(3).fill(JSON.parse(script('manifest.json')).version));
    assert.equal(b.calls[0].body.browserVersion, undefined);
});

test('imports go through the worker to fixed endpoints, with the sender page as the URL', async () => {
    const b = importBridge();
    const page = url + '?lang=en';
    const samples = [{ input: '1\n', output: '2\n' }];
    assert.deepEqual(await b.send({ type: 'companionImport', url: 'https://evil.example/', endpoint: 'verdict',
        title: 'A - Demo', group: 'Demo contest', samples, schedule: undefined, timeLimitMs: 2500 }, { url: page }), { ok: true });
    const overview = 'https://atcoder.jp' + contest;
    const schedule = { start: 1, end: 2 };
    assert.deepEqual(await b.send({ type: 'companionContest', schedule }, { url: overview }), { ok: true });
    assert.deepEqual(b.calls, [
        { address: 'http://localhost:10043/', body: { url: page, title: 'A - Demo', group: 'Demo contest', samples, timeLimitMs: 2500 } },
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
