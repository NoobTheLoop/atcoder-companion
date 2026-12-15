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
        let saved, submit, injected, waiting, mismatch, requestClick;
        const dispatched = [];
        let pagehide = [];
        const leave = () => pagehide.forEach(fn => fn({ persisted: false }));
        const previous = row('100', 'AC');
        const doc = {
            querySelectorAll: () => [previous],
            querySelector: () => true,
            removeEventListener() {},
            createElement: () => ({ dataset: {} }),
            addEventListener(name, fn) {
                if (name === 'submit') submit = fn;
                if (name === 'companion-waiting') waiting = fn;
                if (name === 'companion-mismatch') mismatch = fn;
                if (name === 'companion-request-click') requestClick = fn;
            },
            dispatchEvent(event) { dispatched.push(event.type); },
            head: { appendChild(el) { injected = el; } }
        };
        let onMessage;
        vm.runInNewContext(script('background.js'), {
            URL,
            chrome: {
                action: { onClicked: { addListener() {} } },
                runtime: { id: 'local', onMessage: { addListener(handler) { onMessage = handler; } } }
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
            window: { addEventListener(name, fn) { if (name === 'pagehide') pagehide.push(fn); } }, document: doc, location: new URL(page), URL, URLSearchParams, AbortSignal, Event,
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
                    assert.equal(onMessage(data, { id: 'local', url: context.location.href }, resolve), true);
                })
            } }
        });
        vm.runInContext(script('verdict.js'), context);
        await vm.runInContext(script('submit_listener.js'), context);
        assert.equal(injected.dataset.code, 'example source');
        waiting();
        // inject.js asks before its automatic click; VS Code still has the attempt, so the click is allowed.
        await requestClick();
        assert.deepEqual(dispatched, ['companion-click']);
        submit({ target: { querySelector: () => ({ value: 'demo_a' }) } });
        leave(); // the click navigates away; that must not cancel tracking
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
        assert.deepEqual(events, ['queued', 'preparing', 'waiting', 'submitting', 'confirming', 'WJ', '2 / 8', 'WA']);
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
        // A click after the form was edited, or before it was filled, is not tracked as ours.
        // Closing the tab without clicking frees Submit at once.
        for (const [action, expected] of [['edit', 'changed'], ['early', 'blocked'], ['close', 'blocked']]) {
            const attempt = tracker.begin(url, 'another solution');
            context.location = new URL(attempt.page);
            doc.querySelectorAll = () => [previous];
            pagehide = [];
            await vm.runInContext(script('submit_listener.js'), context);
            if (action !== 'early') waiting();
            if (action === 'edit') mismatch();
            if (action === 'close') leave();
            else submit({ target: { querySelector: () => ({ value: 'demo_a' }) } });
            await new Promise(resolve => setImmediate(resolve));
            assert.equal(tracker.get(url).status, expected, action);
            assert.equal(tracker.get(url).pending, false);
        }
        // After Cancel tracking in VS Code, the page is never told to click.
        {
            const attempt = tracker.begin(url, 'cancelled solution');
            context.location = new URL(attempt.page);
            doc.querySelectorAll = () => [previous];
            pagehide = [];
            dispatched.length = 0;
            await vm.runInContext(script('submit_listener.js'), context);
            waiting();
            tracker.cancel(url);
            await requestClick();
            assert.deepEqual(dispatched, []);
            assert.equal(tracker.get(url).status, 'cancelled');
        }
        console.log('Manual click checks passed');
        console.log('Browser handoff, row selection, progress, final verdict and fresh-tab recovery passed');
    } finally {
        tracker.dispose();
    }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
