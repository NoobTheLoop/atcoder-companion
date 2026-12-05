(function () {
    console.log('INJECT JS RUNNING');

    const current = document.currentScript;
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

    function autoSubmit(submitBtn) {
        const MIN_WAIT_MS = 5000;
        const MAX_WAIT_MS = 60000;
        const STEP_MS = 500;
        let waited = 0;

        console.log('CODE SET - submitting after 5 seconds');

        const timer = setInterval(() => {
            waited += STEP_MS;

            if (waited >= MIN_WAIT_MS && !submitBtn.disabled) {
                clearInterval(timer);
                console.log('CLICKING SUBMIT');
                submitBtn.click();
            } else if (waited >= MAX_WAIT_MS) {
                clearInterval(timer);
                console.log('Timed out waiting for Submit to be enabled. Click manually.');
            }
        }, STEP_MS);
    }

    function tryInject(attempt) {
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

            let injected = false;

            if (plainTextarea && isVisible(plainTextarea)) {
                syncAllTextareas(form, code);
                injected = true;
                console.log('PLAIN TEXTAREA DETECTED');
            } else if (monacoReady) {
                console.log('MONACO DETECTED');
                const model = window.monaco.editor.getModels()[0];
                model.setValue(code);
                syncAllTextareas(form, code);
                injected = true;
            } else if (aceReady) {
                console.log('ACE DETECTED');
                const editor = window.ace.edit(aceDiv);
                editor.setValue(code, -1);
                editor.clearSelection();
                syncAllTextareas(form, code);
                injected = true;
            } else if (plainTextarea) {
                console.log('TEXTAREA FALLBACK');
                syncAllTextareas(form, code);
                injected = true;
            }

            if (!injected) {
                alert('No code editor detected on this page.');
                return;
            }

            autoSubmit(submitBtn);
        } catch (err) {
            console.log(err);
            alert('Injection failed: ' + (err && err.message ? err.message : err));
        }
    }

    tryInject(0);
})();