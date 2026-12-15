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

    // Companion never clicks Submit and never touches a CAPTCHA. It fills the form,
    // then the user reviews it and clicks Submit on AtCoder.
    function awaitClick(form, langSelect, readSource) {
        const taskName = new URL(targetUrl).pathname.split('/').pop();
        const task = form.querySelector('[name="data.TaskScreenName"]');
        const languageId = langSelect?.value;
        if (task?.value !== taskName || !languageId ||
            !/c\+\+/i.test(langSelect.selectedOptions[0]?.textContent || '')) {
            return blocked();
        }
        const normalize = text => text.replace(/\r\n?/g, '\n');
        // Window capture runs before the page's handlers and the content script's
        // document listener, while the editor still holds what will be sent.
        function onSubmit(event) {
            if (event.target !== form) return;
            window.removeEventListener('submit', onSubmit, true);
            let same = false;
            try {
                same = task.value === taskName && langSelect.isConnected && langSelect.value === languageId &&
                    normalize(readSource()) === normalize(code);
            } catch { }
            if (!same) document.dispatchEvent(new Event('companion-mismatch'));
        }
        window.addEventListener('submit', onSubmit, true);
        document.dispatchEvent(new Event('companion-waiting'));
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

            awaitClick(form, langSelect, readSource);
        } catch (err) {
            console.log(err);
            blocked(); alert('Injection failed: ' + (err && err.message ? err.message : err));
        }
    }

    tryInject(0);
})();
