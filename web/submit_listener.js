(function () {
    if (window.atcoderHelperSubmitListenerActive) {
        return;
    }
    window.atcoderHelperSubmitListenerActive = true;

    let submitting = false;

    async function checkPendingSubmit() {
        if (submitting) {
            return;
        }

        try {
            const targetParam = encodeURIComponent(location.href);
            const response = await fetch(
                'http://localhost:10043/submit?url=' + targetParam
            );
            const submitData = await response.json();

            if (!submitData || submitData.type === 'none') {
                return;
            }

            submitting = true;
            console.log('AUTO SUBMIT TRIGGERED ON SUBMIT PAGE');

            const script = document.createElement('script');
            script.dataset.code = submitData.code || '';
            if (submitData.url) {
                script.dataset.url = submitData.url;
            }
            script.src = chrome.runtime.getURL('inject.js');

            script.onload = () => {
                script.remove();
            };

            (document.head || document.documentElement).appendChild(script);

            setTimeout(() => {
                submitting = false;
            }, 4000);
        } catch {
            // VS Code extension server may not be running; retry on next poll
        }
    }

    // Check immediately when /submit loads, then keep polling while open
    checkPendingSubmit();
    setInterval(checkPendingSubmit, 1500);
})();
