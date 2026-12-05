(function () {
    // =========================
    // EXTRACT CLEAN TITLE
    // =========================
    function getProblemTitle() {
        const h2 = document.querySelector('span.h2');
        if (!h2) {
            return 'problem';
        }
        const clone = h2.cloneNode(true);
        clone.querySelectorAll('a, button, .btn').forEach((el) => el.remove());
        const text = (clone.textContent || '').replace(/\s+/g, ' ').trim();
        return text || 'problem';
    }

    // =========================
    // PICK ACTIVE STATEMENT ROOT
    // =========================
    function getStatementRoot() {
        const statement = document.getElementById('task-statement');
        if (!statement) {
            return document;
        }

        const langs = statement.querySelectorAll('.lang-en, .lang-ja');
        for (let i = 0; i < langs.length; i++) {
            const el = langs[i];
            const style = window.getComputedStyle(el);
            if (style.display !== 'none' && style.visibility !== 'hidden') {
                return el;
            }
        }

        return (
            statement.querySelector('.lang-en') ||
            statement.querySelector('.lang-ja') ||
            statement
        );
    }

    // =========================
    // EXTRACT CLEAN PRE TEXT
    // =========================
    function extractPreText(pre) {
        if (!pre) {
            return '';
        }
        const clone = pre.cloneNode(true);
        clone.querySelectorAll('.btn-copy, button, .btn').forEach((el) => el.remove());
        return (clone.textContent || '')
            .replace(/\r\n/g, '\n')
            .replace(/^\n/, '');
    }

    function normalizeDigits(str) {
        return str.replace(/[０-９]/g, (ch) =>
            String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
        );
    }

    // =========================
    // GET SAMPLES (EN & JA SAFE)
    // =========================
    function getSamples() {
        const root = getStatementRoot();
        let containers = Array.from(root.querySelectorAll('section'));
        if (containers.length === 0) {
            containers = Array.from(root.querySelectorAll('.part'));
        }

        const inputs = new Map();
        const outputs = new Map();
        const orderedInputs = [];
        const orderedOutputs = [];

        for (const sec of containers) {
            const h3 = sec.querySelector('h3');
            const pre = sec.querySelector('pre');
            if (!h3 || !pre) {
                continue;
            }

            const h3Clone = h3.cloneNode(true);
            h3Clone.querySelectorAll('span.btn-copy, button, .btn').forEach((el) => el.remove());
            const heading = normalizeDigits(
                (h3Clone.textContent || '').replace(/\s+/g, ' ').trim()
            );
            const text = extractPreText(pre);

            const inMatch = heading.match(/^(?:Sample Input|入力例)\s*(\d*)/i);
            if (inMatch) {
                const idx = inMatch[1] || String(orderedInputs.length + 1);
                inputs.set(idx, text);
                orderedInputs.push(text);
                continue;
            }

            const outMatch = heading.match(/^(?:Sample Output|出力例)\s*(\d*)/i);
            if (outMatch) {
                const idx = outMatch[1] || String(orderedOutputs.length + 1);
                outputs.set(idx, text);
                orderedOutputs.push(text);
            }
        }

        const samples = [];
        if (inputs.size > 0) {
            for (const [idx, input] of inputs.entries()) {
                samples.push({
                    input,
                    output: outputs.has(idx) ? outputs.get(idx) : ''
                });
            }
        } else {
            const count = Math.min(orderedInputs.length, orderedOutputs.length);
            for (let i = 0; i < count; i++) {
                samples.push({
                    input: orderedInputs[i],
                    output: orderedOutputs[i]
                });
            }
        }

        return samples;
    }

    // =========================
    // SEND PROBLEM TO VSCODE (RUNS ON EVERY ICON CLICK)
    // =========================
    async function sendProblemToVSCode() {
        const isTaskPage =
            Boolean(document.getElementById('task-statement')) ||
            /\/contests\/[^/]+\/tasks\/[^/]+/.test(location.pathname);

        if (!isTaskPage) {
            console.log('Not an AtCoder task page; skipping problem parse.');
            return;
        }

        try {
            const data = {
                title: getProblemTitle(),
                url: location.href,
                samples: getSamples()
            };

            console.log('SENDING PROBLEM', data);

            const response = await fetch('http://localhost:10043/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });

            const result = await response.json();
            console.log('PROBLEM SENT', result);
        } catch (err) {
            console.log('FAILED TO SEND PROBLEM', err);
        }
    }

    sendProblemToVSCode();
})();
