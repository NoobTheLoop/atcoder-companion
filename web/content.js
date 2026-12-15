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
    function contestTimes() {
        // Prefer AtCoder's original offset-aware ISO times over localized display text.
        const scripts = document.querySelectorAll('script:not([src])');
        let times;
        for (const script of scripts) {
            const match = script.textContent.match(/var\s+startTime\s*=\s*moment\(["']([^"']+)["']\);?\s*var\s+endTime\s*=\s*moment\(["']([^"']+)["']\)/);
            if (match) {
                times = match.slice(1);
                break;
            }
        }
        times ??= Array.from(document.querySelectorAll('.contest-duration time'),
            node => node.getAttribute('datetime') || node.textContent.trim());
        if (times.length !== 2 || !times.every(value => /(?:Z|[+-]\d\d:?\d\d)$/.test(value))) {
            return;
        }
        const [start, end] = times.map(value => Date.parse(value.replace(' ', 'T').replace(/([+-]\d\d)(\d\d)$/, '$1:$2')));
        return Number.isFinite(start) && Number.isFinite(end) && start < end ? { start, end } : undefined;
    }

    async function sendProblemToVSCode() {
        const task = /^\/contests\/[\w-]+\/tasks\/[\w-]+\/?$/.test(location.pathname);
        const overview = /^\/contests\/[\w-]+(?:\/tasks)?\/?$/.test(location.pathname);
        if (!task && !overview) {
            return;
        }

        try {
            const schedule = contestTimes();
            if (overview && !schedule) {
                alert('Could not read the contest schedule on this page.');
                return;
            }
            const data = overview ? { url: location.href, schedule } : {
                title: getProblemTitle(),
                url: location.href,
                schedule,
                samples: getSamples()
            };

            console.log('SENDING PROBLEM', data);

            const response = await fetch('http://localhost:10043/' + (overview ? 'contest' : ''), {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });

            const result = await response.json();
            if (overview && !response.ok) {
                alert(result.error || 'Update AtCoder Companion in VS Code to use the contest timer.');
            }
            console.log('PROBLEM SENT', result);
        } catch (err) {
            if (overview) {
                alert('Open VS Code with the latest AtCoder Companion extension and try again.');
            }
            console.log('FAILED TO SEND PROBLEM', err);
        }
    }

    sendProblemToVSCode();
})();
