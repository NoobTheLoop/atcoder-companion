// Offline contract test. Run after npm run compile with node test-verdicts.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { VerdictTracker } = require('./out/verdicts');

const task = '/contests/demo/tasks/demo_a';
const url = 'https://atcoder.jp' + task;
const contest = '/contests/demo';
const script = file => fs.readFileSync(path.join(__dirname, '../web', file), 'utf8');
const row = (id, result, name = task, language = 'C++ 23 (GCC)') => ({
    querySelectorAll: () => [name, contest + '/submissions/' + id].map(pathname => ({ getAttribute: () => pathname })),
    cells: ['date', 'task', 'user', language, '100', '80 Byte', result, '15 ms', '4516 KiB', 'Detail']
        .map((textContent, i) => ({ textContent, querySelector: () => i === 1 }))
});

async function run() {
    const events = [];
    const tracker = new VerdictTracker((_, value) => events.push(value.status));
    try {
        const { token, page } = tracker.begin(url, 'example source');
        let saved, submit, injected, waiting;
        const previous = row('100', 'AC');
        const doc = {
            querySelectorAll: () => [previous],
            querySelector: () => true,
            removeEventListener() {},
            createElement: () => ({ dataset: {} }),
            addEventListener(name, fn) { if (name === 'submit') submit = fn; if (name === 'companion-waiting') waiting = fn; },
            head: { appendChild(el) { injected = el; } }
        };
        let onMessage;
        vm.runInNewContext(script('background.js'), {
            URL,
            chrome: {
                action: { onClicked: { addListener() {} } },
                runtime: { onMessage: { addListener(handler) { onMessage = handler; } } }
            },
            AbortSignal,
            fetch: async (endpoint, options) => {
                const data = JSON.parse(options.body);
                if (endpoint.endsWith('/claim')) {
                    return { json: () => tracker.claim(data.token, data.url) };
                }
                if (endpoint.endsWith('/verdict/detail')) {
                    return { ok: tracker.reconcile(data.url, tracker.get(data.url), data) };
                }
                assert.equal(endpoint, 'http://localhost:10043/verdict');
                return { ok: tracker.report(data) };
            }
        });
        const context = vm.createContext({
            window: { addEventListener() {} }, document: doc, location: new URL(page), URL, URLSearchParams, AbortSignal,
            DOMParser: class { parseFromString() { return doc; } },
            fetch: async () => ({ ok: true, url: 'https://atcoder.jp' + contest + '/submissions/me', text: async () => '' }),
            sessionStorage: {
                getItem: () => saved, setItem: (_, value) => { saved = value; },
                removeItem: () => { saved = undefined; }
            },
            clearTimeout,
            setTimeout: (fn, delay) => { if (delay === 1500) fn(); },
            chrome: { runtime: {
                getURL: name => name,
                sendMessage: data => new Promise(resolve => {
                    assert.equal(onMessage(data, { url: context.location.href }, resolve), true);
                })
            } }
        });
        vm.runInContext(script('verdict.js'), context);
        await vm.runInContext(script('submit_listener.js'), context);
        assert.equal(injected.dataset.code, 'example source');
        waiting();
        submit({ target: { querySelector: () => ({ value: 'demo_a' }) } });
        assert.ok(saved && !saved.includes('example source'));
        context.location = new URL('https://atcoder.jp' + contest + '/submissions/me');
        const states = ['WJ', '2 / 8 WA', 'WA'];
        doc.querySelectorAll = () => {
            assert.ok(states.length, 'expected a terminal status');
            const rows = [previous, row('101', 'AC', task + 'b'), row('102', 'AC', task, 'Python'),
                row('103', states.shift())];
            if (states.length < 2) rows.unshift(row('104', 'AC'));
            return rows;
        };
        await vm.runInContext(script('submit_listener.js'), context);
        assert.deepEqual(events, ['queued', 'preparing', 'waiting', 'confirming', 'WJ', '2 / 8', 'WA']);
        assert.equal(tracker.get(url).id, '103');
        assert.equal(tracker.get(url).time, '15 ms');
        assert.equal(tracker.get(url).memory, '4516 KiB');
        assert.equal(saved, undefined);
        assert.throws(() => context.atcoderVerdicts.select([
            { id: '1', cpp: true, task }, { id: '2', cpp: true, task }
        ], { task, before: 0 }), /Ambiguous/);
        const next = tracker.begin(url, 'next solution');
        tracker.claim(next.token, next.page);
        tracker.report({ token: next.token, url, status: 'WJ', id: '104' });
        context.location = new URL('https://atcoder.jp' + contest + '/submissions/104');
        const table = {
            querySelector: () => ({ getAttribute: () => task }),
            querySelectorAll: () => ['1 ms', '3524 KiB'].map(textContent => ({ textContent }))
        };
        const status = { textContent: '1 / 15 WA', closest: () => table };
        doc.querySelector = selector => selector === '#judge-status' ? status : null;
        assert.equal(context.atcoderVerdicts.readDetail(doc, contest, '104'), undefined);
        status.textContent = 'AC';
        await vm.runInContext(script('submit_listener.js'), context);
        assert.equal(tracker.get(url).status, 'AC');
        assert.equal(tracker.get(url).memory, '3524 KiB');
        assert.equal(tracker.get(url).pending, false);
        console.log('Browser handoff, row selection, progress, final verdict and fresh-tab recovery passed');
    } finally {
        tracker.dispose();
    }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
