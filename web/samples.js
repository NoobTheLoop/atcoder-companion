// Reads sample cases from an AtCoder task page. Loaded before content.js, and by
// atcoderhelper/src/test/samples.html for offline checks.
globalThis.atcoderSamples = (() => {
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
            // Current statements put the heading inside the section; older ones put it just before.
            const prev = sec.previousElementSibling;
            const h3 = sec.querySelector('h3') || (prev?.tagName === 'H3' ? prev : null);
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

    // The header above the statement reads "Time Limit: 2 sec / Memory Limit: 1024 MiB"
    // or "実行時間制限: 2 sec / メモリ制限: 1024 MiB". Older pages use ms, 秒 or no spaces.
    function getTimeLimit() {
        for (const p of document.querySelectorAll('p')) {
            if (p.closest('#task-statement')) continue;
            const text = normalizeDigits((p.textContent || '').replace(/\s+/g, ' '));
            const match = text.match(/(?:Time Limit|実行時間制限)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*(ms|msec|ミリ秒|sec|s|秒)?/i);
            if (!match) continue;
            const value = Number(match[1]);
            const ms = /^(ms|msec|ミリ秒)$/i.test(match[2] || '') ? value : value * 1000;
            const rounded = Math.round(ms);
            return rounded >= 1 && rounded <= 600000 ? rounded : undefined;
        }
    }

    return { getSamples, getTimeLimit };
})();
