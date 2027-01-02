(function () {
    console.log('INJECT JS RUNNING');

    const current = document.currentScript;
    if (current?.dataset.cancelled) return;
    const code = current ? (current.dataset.code || '') : '';
    const targetUrl = current ? (current.dataset.url || '') : '';
    const language = current?.dataset.language ?? 'cpp';
    const codeforces = targetUrl.startsWith('https://codeforces.com/');
    const taskField = codeforces ? '[name="submittedProblemIndex"]' : '[name="data.TaskScreenName"]';

    // AtCoder assigns different numeric option IDs across contests.
    function matchesLanguage(option) {
        if (!option?.value || option.disabled) return false;
        const label = option.textContent.trim();
        if (language === 'cpp') return /[CG]\+\+/i.test(label);
        return language === 'python' &&
            /^(?:Python\s*\(\s*)?(?:Python|CPython|PyPy)\s*3\b/i.test(label);
    }

    function isVisible(el) {
        if (!el) {
            return false;
        }
        const style = window.getComputedStyle(el);
        return (
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            el.offsetParent !== null
        );
    }

    function dispatchInputEvents(el) {
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function syncAllTextareas(form, value) {
        if (codeforces) {
            const source = form.querySelector('textarea[name="source"]');
            source.value = value;
            dispatchInputEvents(source);
            return;
        }
        const boxes = new Set([
            ...Array.from(form.querySelectorAll('#plain-textarea, textarea[name="sourceCode"]')),
            ...Array.from(document.querySelectorAll('#plain-textarea, textarea[name="sourceCode"]'))
        ]);
        boxes.forEach((box) => {
            box.value = value;
            dispatchInputEvents(box);
        });
    }

    function blocked() {
        document.dispatchEvent(new Event('companion-blocked'));
    }

    const deadline = Number(current?.dataset.deadline);
    let done = false;
    window.addEventListener('pagehide', () => { done = true; }, { once: true });

    // AtCoder protects some submit forms with Cloudflare Turnstile. Universal CPH never
    // solves or skips it: it waits until the page itself has a completed token.
    function needsVerification(form) {
        return Boolean(document.querySelector(
            'script[src*="challenges.cloudflare.com/turnstile"], .cf-turnstile, [name="cf-turnstile-response"]'));
    }
    function verified(form) {
        const field = form.querySelector('[name="cf-turnstile-response"]') ||
            document.querySelector('[name="cf-turnstile-response"]');
        return Boolean(field?.value) && !field.disabled;
    }

    // Fills happen first; then Submit is clicked for the user once the form is ready,
    // the attempt is still active in VS Code, and nothing on the form has changed.
    function autoSubmit(submitBtn, form, langSelect, readSource) {
        const taskName = new URL(targetUrl).pathname.split('/').pop();
        const task = form.querySelector(taskField);
        const languageId = langSelect?.value;
        if (task?.value !== taskName || task.disabled || task.selectedOptions?.[0]?.disabled ||
            !languageId || !matchesLanguage(langSelect.selectedOptions[0])) {
            return blocked();
        }
        const normalize = text => text.replace(/\r\n?/g, '\n');
        const unchanged = () => {
            try {
                return task.isConnected && !task.disabled && !task.selectedOptions?.[0]?.disabled &&
                    task.value === taskName && langSelect.isConnected && !langSelect.disabled &&
                    (!codeforces || (validCodeforcesForm(form) && submitBtn.form === form &&
                        !submitBtn.hasAttribute('formaction') && !submitBtn.hasAttribute('formmethod') &&
                        normalize(form.querySelector('textarea[name="source"]:enabled').value) === normalize(code))) &&
                    langSelect.value === languageId &&
                    matchesLanguage(langSelect.selectedOptions[0]) && normalize(readSource()) === normalize(code);
            } catch {
                return false;
            }
        };
        // 'waiting' for the form, 'asking' VS Code, or 'finished'.
        let state = 'waiting';
        let poll;
        const finish = () => {
            state = 'finished';
            clearInterval(poll);
            document.removeEventListener('companion-click', onClick);
        };
        // Window capture runs before the page's handlers and the content script's
        // document listener, while the editor still holds what will be sent. A click by
        // the user is checked the same way as ours.
        function onSubmit(event) {
            if (event.target !== form) return;
            window.removeEventListener('submit', onSubmit, true);
            if (!unchanged()) document.dispatchEvent(new Event('companion-mismatch'));
            finish();
        }
        const ready = () => !submitBtn.disabled && submitBtn.getAttribute('aria-disabled') !== 'true' &&
            (!needsVerification(form) || verified(form));
        function check() {
            if (state !== 'waiting') return;
            if (done || !(Date.now() < deadline) || !submitBtn.isConnected) {
                finish();
                if (!done) blocked();
                return;
            }
            if (!ready()) return;
            if (!unchanged()) {
                finish();
                return blocked();
            }
            // submit_listener.js confirms with VS Code that the attempt was not cancelled.
            state = 'asking';
            document.dispatchEvent(new Event('companion-request-click'));
        }
        function onClick() {
            if (state !== 'asking' || done) return;
            if (!unchanged()) {
                finish();
                return blocked();
            }
            if (!ready()) {
                state = 'waiting';
                return;
            }
            finish();
            submitBtn.click();
        }
        window.addEventListener('submit', onSubmit, true);
        document.addEventListener('companion-click', onClick);
        document.dispatchEvent(new Event('companion-waiting'));
        // Let the page's own handlers and the Turnstile widget settle before the first check.
        poll = setInterval(check, 250);
    }

    function validCodeforcesForm(form) {
        const target = new URL(targetUrl);
        // Codeforces can have a control named "action", shadowing form.action.
        // An empty action posts to the current document, even with a <base> tag.
        const destination = form.getAttribute('action')?.trim();
        const action = destination ? new URL(destination, document.baseURI) : new URL(document.URL);
        return action.origin === target.origin && action.pathname === target.pathname.replace(/\/problem\/[^/]+$/, '/submit')
            && form.getAttribute('method')?.toLowerCase() === 'post' && !form.querySelector('input[name="sourceFile"]')?.files?.length;
    }

    function tryInject(attempt) {
        if (done) return;
        if (!(Date.now() < deadline)) {
            done = true;
            return blocked();
        }
        try {
            const cfForm = codeforces && document.querySelector('select[name="submittedProblemIndex"]')?.form;
            const submitBtn = codeforces ? cfForm?.querySelector('input[type="submit"], button[type="submit"]') :
                document.querySelector('#submit') ||
                document.querySelector('form[action*="/submit"] button[type="submit"]');

            const form =
                (submitBtn && submitBtn.closest('form')) ||
                document.querySelector('form[action*="/submit"]');

            if (!form || !submitBtn) {
                if (attempt < 10) {
                    setTimeout(() => tryInject(attempt + 1), 200);
                    return;
                }
                blocked();
                alert('Submit form not found on this page. Make sure you are signed in.');
                return;
            }

            // Select task if targetUrl specifies a task screen name
            if (codeforces && (!validCodeforcesForm(form) || !form.querySelector('textarea[name="source"]'))) {
                return blocked();
            }
            if (targetUrl) {
                const taskMatch = targetUrl.match(/\/(?:tasks|problem)\/([^/?#]+)/);
                const taskSelect = form.querySelector('select' + taskField);
                if (taskMatch && taskSelect && taskSelect.value !== taskMatch[1]) {
                    const hasOpt = Array.from(taskSelect.options).some((o) => !o.disabled && o.value === taskMatch[1]);
                    if (!hasOpt) return blocked();
                    taskSelect.value = taskMatch[1];
                    dispatchInputEvents(taskSelect);
                    if (window.jQuery) {
                        window.jQuery(taskSelect).trigger('change');
                    }
                }
            }

            // Preserve a compatible selection, otherwise prefer CPython 3 or GCC.
            const langSelect = codeforces ? form.querySelector('select[name="programTypeId"]') :
                form.querySelector('#select-lang select[name="data.LanguageId"]') ||
                form.querySelector('select[name="data.LanguageId"]') ||
                form.querySelector('#select-lang select') ||
                form.querySelector('select#select-lang');

            if (!langSelect || langSelect.disabled) return blocked();
            if (!matchesLanguage(langSelect.selectedOptions[0])) {
                const opts = Array.from(langSelect.options).filter(matchesLanguage);
                const preferred = language === 'python'
                    ? opts.find(o => /CPython|^Python\s*3/i.test(o.textContent.trim()))
                    : opts.find(o => /[cg]\+\+\s*2[03].*gcc|GNU [CG]\+\+\s*2[03]/i.test(o.textContent)) ||
                        opts.find(o => /gcc/i.test(o.textContent));
                const option = preferred ?? opts[0];
                if (!option) return blocked();
                langSelect.value = option.value;
                dispatchInputEvents(langSelect);
                if (window.jQuery) window.jQuery(langSelect).trigger('change');
            }

            const plainTextarea = codeforces ? form.querySelector('textarea[name="source"]') :
                form.querySelector('#plain-textarea') ||
                form.querySelector('textarea[name="sourceCode"]') ||
                document.querySelector('#plain-textarea, textarea[name="sourceCode"]');

            const aceDiv = form.querySelector('.ace_editor') || (!codeforces && document.querySelector('.ace_editor'));
            const mirror = codeforces && form.querySelector('.CodeMirror')?.CodeMirror;
            const monacoReady = Boolean(
                window.monaco &&
                window.monaco.editor &&
                window.monaco.editor.getModels().length > 0
            );
            const aceReady = Boolean(window.ace && aceDiv);

            // Wait briefly for Ace/Monaco to finish mounting if plain textarea is hidden
            if (!isVisible(plainTextarea) && !monacoReady && !aceReady && !mirror && attempt < 10) {
                setTimeout(() => tryInject(attempt + 1), 200);
                return;
            }

            let readSource;

            if (plainTextarea && isVisible(plainTextarea)) {
                syncAllTextareas(form, code);
                readSource = () => plainTextarea.value;
                console.log('PLAIN TEXTAREA DETECTED');
            } else if (mirror) {
                mirror.setValue(code);
                syncAllTextareas(form, code);
                readSource = () => mirror.getValue();
            } else if (monacoReady) {
                console.log('MONACO DETECTED');
                const model = window.monaco.editor.getModels()[0];
                model.setValue(code);
                syncAllTextareas(form, code);
                readSource = () => model.getValue();
            } else if (aceReady) {
                console.log('ACE DETECTED');
                const editor = window.ace.edit(aceDiv);
                editor.setValue(code, -1);
                editor.clearSelection();
                syncAllTextareas(form, code);
                readSource = () => editor.getValue();
            } else if (plainTextarea && !codeforces) {
                console.log('TEXTAREA FALLBACK');
                syncAllTextareas(form, code);
                readSource = () => plainTextarea.value;
            }

            if (!readSource) {
                blocked();
                alert('No code editor detected on this page.');
                return;
            }

            autoSubmit(submitBtn, form, langSelect, readSource);
        } catch (err) {
            console.log(err);
            blocked(); alert('Injection failed: ' + (err && err.message ? err.message : err));
        }
    }

    tryInject(0);
})();
