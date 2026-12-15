export const analyticsScript = `
    const statsPanel = document.getElementById('analytics');
    const period = document.getElementById('statsPeriod');
    const filters = document.getElementById('verdictFilters');
    let report;
    let filter = '';

    function resetFilter() {
        filter = '';
        historyList.scrollTop = 0;
    }

    period.addEventListener('change', () => {
        resetFilter();
        renderHistory();
    });
    filters.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        filter = filter === button.dataset.verdict ? '' : button.dataset.verdict;
        historyList.scrollTop = 0;
        renderHistory();
    });

    function drawActivity(stats) {
        const bars = document.getElementById('activityBars');
        const maximum = Math.max(1, ...stats.activity.map(day => day.total));
        const date = new Date(stats.now);
        const format = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
        date.setDate(date.getDate() - stats.activity.length + 1);
        document.getElementById('activityStart').textContent = format.format(date);
        document.getElementById('activityLabel').textContent = stats.activity.length + '-day activity';
        const count = stats.activity.reduce((sum, day) => sum + day.total, 0);
        document.getElementById('activityTotal').textContent = count + (count === 1 ? ' submission' : ' submissions');
        const descriptions = [];
        bars.replaceChildren();
        for (const day of stats.activity) {
            const column = document.createElement('span');
            const bar = document.createElement('i');
            column.title = format.format(date) + ' · ' + day.ac + ' AC / ' + day.total + ' total';
            if (day.total) descriptions.push(column.title);
            bar.style.height = day.total ? Math.max(8, 100 * day.total / maximum) + '%' : '2px';
            if (day.total) {
                const accepted = document.createElement('i');
                accepted.style.height = (100 * day.ac / day.total) + '%';
                bar.appendChild(accepted);
                bar.className = 'active-day';
            }
            column.appendChild(bar);
            bars.appendChild(column);
            date.setDate(date.getDate() + 1);
        }
        bars.setAttribute('aria-label', descriptions.join(', ') || 'No recent submissions');
    }

    function drawStats(stats) {
        document.getElementById('statsBody').hidden = !stats.total;
        if (!stats.total) return;
        const set = (id, value) => { document.getElementById(id).textContent = value; };
        set('statsRate', stats.rate === null ? '—' : stats.rate + '%');
        set('statsSecond', workspaceScope ? stats.solved + '/' + stats.attempted
            : stats.fastest === undefined ? '—' : stats.fastest + ' ms');
        set('statsSecondLabel', workspaceScope ? 'Solved' : 'Fastest AC');
        set('statsThird', workspaceScope ? stats.activeDays : stats.memory || '—');
        set('statsThirdLabel', workspaceScope ? 'Active days' : 'Min memory');
        document.getElementById('statsThird').parentElement.title = workspaceScope
            ? 'Days with at least one submission' : 'Lowest memory reported for an accepted submission';
        set('statsNote', stats.judged ? stats.accepted + ' accepted out of ' + stats.judged + ' judged' : 'No final verdicts yet');
        drawActivity(stats);
        const focused = filters.contains(document.activeElement) ? document.activeElement.dataset.verdict : undefined;
        filters.replaceChildren();
        for (const [label, count] of [['', stats.total], ...stats.breakdown]) {
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.verdict = label;
            button.setAttribute('aria-pressed', String(label === filter));
            button.textContent = (label || 'All') + ' ' + count;
            button.title = label ? labels[label] || label : 'Show all submissions';
            filters.appendChild(button);
            if (focused === label) button.focus({ preventScroll: true });
        }
    }
`;
