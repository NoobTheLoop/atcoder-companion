export const stressScript = `
    const stress = document.getElementById('stress');
    const stressForm = document.getElementById('stressForm');
    const stressStart = document.getElementById('stressStart');
    const stressBadge = document.getElementById('stressBadge');
    const stressResult = document.getElementById('stressResult');
    const stressStatus = document.getElementById('stressStatus');
    const stressProgress = document.getElementById('stressProgress');
    const stressDetails = document.getElementById('stressDetails');
    const stressSave = document.getElementById('stressSave');
    const stressReplay = document.getElementById('stressReplay');
    let stressRunning = false;
    let filesReady = false;

    function stressControls(busy) {
        for (const control of stressForm.elements) control.disabled = busy;
        stressStart.disabled = busy || !filesReady;
        stressSave.disabled = busy;
        stressReplay.disabled = busy;
    }

    stressForm.querySelectorAll('[data-role]').forEach(button => {
        button.addEventListener('click', () => send({ type: 'stress_choose', role: button.dataset.role }));
    });
    stressForm.addEventListener('submit', event => {
        event.preventDefault();
        if (stressStart.disabled) return;
        startStress(document.getElementById('stressSeed').valueAsNumber, document.getElementById('stressCount').valueAsNumber);
    });
    stressReplay.addEventListener('click', () => startStress(Number(stressReplay.dataset.seed), 1));
    function startStress(seed, count) {
        stressRunning = true;
        runId++;
        stress.dataset.state = 'running';
        stressResult.hidden = false;
        stressDetails.replaceChildren();
        stressSave.hidden = true;
        stressReplay.hidden = true;
        stressProgress.max = count;
        stressProgress.value = 0;
        stressBadge.textContent = '0 / ' + count;
        stressStatus.textContent = 'Preparing tests...';
        updateSummary();
        send({ type: 'stress_start', seed, count, runId });
    }
    stressSave.addEventListener('click', () => {
        stressSave.disabled = true;
        send({ type: 'stress_save' });
    });

    function stressMessage(message) {
        if (message.type === 'stress_files') {
            stress.hidden = false;
            filesReady = Boolean(message.generator && message.reference);
            stressForm.querySelectorAll('[data-role]').forEach(button => {
                const file = message[button.dataset.role];
                button.title = file || 'Choose a C++ file';
                button.querySelector('strong').textContent = file ? file.split(String.fromCharCode(92)).pop().split('/').pop() : 'Choose .cpp';
            });
            updateSummary();
        } else if (message.type === 'stress_progress') {
            if (stopping) return;
            stressProgress.value = message.passed;
            stressBadge.textContent = message.passed + ' / ' + stressProgress.max;
            stressStatus.textContent = message.stage + ' · Seed ' + message.seed;
        } else if (message.type === 'stress_done') {
            stressRunning = stopping = false;
            stress.dataset.state = message.status;
            stressProgress.value = message.passed;
            stressBadge.textContent = message.passed + ' / ' + stressProgress.max;
            const reason = { mismatch: 'Output mismatch', passed: 'All tests passed', cancelled: 'Cancelled', error: message.reason };
            stressStatus.textContent = reason[message.status] + (message.seed === undefined ? '' : ' · Seed ' + message.seed);
            for (const [key, label] of [['input', 'Input'], ['expected', 'Brute force'], ['actual', 'Your output'], ['debug', 'Diagnostics']]) {
                if (message[key] === undefined || (key === 'debug' && !message[key])) continue;
                const field = document.createElement('div');
                field.textContent = label;
                const value = document.createElement('pre');
                value.textContent = message[key] || '(empty)';
                field.appendChild(value);
                stressDetails.appendChild(field);
            }
            stressSave.hidden = !message.canSave;
            stressReplay.hidden = message.seed === undefined || message.status === 'passed';
            stressReplay.dataset.seed = message.seed;
            stressReplay.textContent = 'Replay seed ' + message.seed;
            updateSummary();
        } else if (message.type === 'stress_sample') {
            stressSave.hidden = true;
            const index = nextIndex++;
            const card = createCardElement(index);
            casesList.appendChild(card);
            document.getElementById('input' + index).value = message.sample.input;
            document.getElementById('expected' + index).value = message.sample.output;
            refreshNumbers();
            card.scrollIntoView({ block: 'center' });
            showToast('Added as a test case', 'success');
        }
    }
`;
