(function () {
    console.log('INJECT JS RUNNING');

    const current = document.currentScript;
    if (current?.dataset.cancelled) return;
    const code = current ? (current.dataset.code || '') : '';
    const targetUrl = current ? (current.dataset.url || '') : '';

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

    // AtCoder protects some submit forms with Cloudflare Turnstile. Companion never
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
        const task = form.querySelector('[name="data.TaskScreenName"]');
        const languageId = langSelect?.value;
        if (task?.value !== taskName || !languageId ||
            !/c\+\+/i.test(langSelect.selectedOptions[0]?.textContent || '')) {
            return blocked();
        }
        const normalize = text => text.replace(/\r\n?/g, '\n');
        const unchanged = () => {
            try {
                return task.value === taskName && langSelect.isConnected && langSelect.value === languageId &&
                    normalize(readSource()) === normalize(code);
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

    function tryInject(attempt) {
        if (done) return;
        if (!(Date.now() < deadline)) {
            done = true;
            return blocked();
        }
        try {
            const submitBtn =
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
                alert('Submit form not found on this page. Make sure you are logged in to AtCoder.');
                return;
            }

            // Select task if targetUrl specifies a task screen name
            if (targetUrl) {
                const taskMatch = targetUrl.match(/\/tasks\/([^/?#]+)/);
                const taskSelect = form.querySelector('select[name="data.TaskScreenName"]');
                if (taskMatch && taskSelect && taskSelect.value !== taskMatch[1]) {
                    const hasOpt = Array.from(taskSelect.options).some((o) => o.value === taskMatch[1]);
                    if (hasOpt) {
                        taskSelect.value = taskMatch[1];
                        dispatchInputEvents(taskSelect);
                        if (window.jQuery) {
                            window.jQuery(taskSelect).trigger('change');
                        }
                    }
                }
            }

            // Ensure a C++ language is selected if none or non-C++ is selected
            const langSelect =
                form.querySelector('#select-lang select[name="data.LanguageId"]') ||
                form.querySelector('select[name="data.LanguageId"]') ||
                form.querySelector('#select-lang select') ||
                form.querySelector('select#select-lang');

            if (langSelect) {
                const selectedOption = langSelect.options[langSelect.selectedIndex];
                const selectedText = selectedOption ? selectedOption.textContent || '' : '';
                if (!langSelect.value || !/c\+\+/i.test(selectedText)) {
                    const opts = Array.from(langSelect.options).filter((o) => o.value);
                    const cppOption =
                        opts.find((o) => /c\+\+\s*2[03].*gcc/i.test(o.textContent || '')) ||
                        opts.find((o) => /c\+\+.*gcc/i.test(o.textContent || '')) ||
                        opts.find((o) => /c\+\+/i.test(o.textContent || ''));
                    if (cppOption) {
                        langSelect.value = cppOption.value;
                        dispatchInputEvents(langSelect);
                        if (window.jQuery) {
                            window.jQuery(langSelect).trigger('change');
                        }
                    }
                }
            }

            const plainTextarea =
                form.querySelector('#plain-textarea') ||
                form.querySelector('textarea[name="sourceCode"]') ||
                document.querySelector('#plain-textarea, textarea[name="sourceCode"]');

            const aceDiv = form.querySelector('.ace_editor') || document.querySelector('.ace_editor');
            const monacoReady = Boolean(
                window.monaco &&
                window.monaco.editor &&
                window.monaco.editor.getModels().length > 0
            );
            const aceReady = Boolean(window.ace && aceDiv);

            // Wait briefly for Ace/Monaco to finish mounting if plain textarea is hidden
            if (!isVisible(plainTextarea) && !monacoReady && !aceReady && attempt < 10) {
                setTimeout(() => tryInject(attempt + 1), 200);
                return;
            }

            let readSource;

            if (plainTextarea && isVisible(plainTextarea)) {
                syncAllTextareas(form, code);
                readSource = () => plainTextarea.value;
                console.log('PLAIN TEXTAREA DETECTED');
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
            } else if (plainTextarea) {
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
