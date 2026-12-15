import * as vscode from 'vscode';
import { clockReading, contestId, isSchedule, Practice, practiceTimer, Schedule, togglePause } from './contestClock';

const key = 'atcoderhelper.contestClock.v1';
interface Snapshot {
    contests: [string, Schedule][];
    selected?: string;
    practice?: Practice;
    hidden: boolean;
}

export interface TimerDisplay extends ReturnType<typeof clockReading> {
    name: string;
    tooltip: string;
}

export class ContestTimer implements vscode.Disposable {
    private readonly bar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 90);
    private readonly contests = new Map<string, Schedule>();
    private selected?: string;
    private practice?: Practice;
    private hidden = false;
    private tick?: NodeJS.Timeout;
    private pending = Promise.resolve();
    private last?: TimerDisplay;

    constructor(private state: vscode.Memento, private display: (value?: TimerDisplay) => void) {
        const saved = state.get<Snapshot>(key);
        for (const [id, schedule] of saved?.contests ?? []) {
            if (isSchedule(schedule)) {
                this.contests.set(id, schedule);
            }
        }
        this.selected = saved?.selected;
        this.practice = isSchedule(saved?.practice) ? saved.practice : undefined;
        this.hidden = saved?.hidden ?? false;
        this.bar.name = 'AtCoder contest timer';
        this.bar.command = 'atcoderhelper.contestTimer';
        this.refresh();
    }

    // Importing a task from a past contest must not replace a running countdown.
    follow(url: string, value?: unknown, explicit = false) {
        const id = contestId(url);
        if (!id) {
            return;
        }
        const old = this.contests.get(id);
        if (isSchedule(value)) {
            this.contests.set(id, { start: value.start, end: value.end });
        }
        const schedule = this.contests.get(id);
        if (!schedule) {
            return;
        }
        if (explicit || (schedule.end > Date.now() && id !== this.selected)) {
            this.selected = id;
            if (this.practice && clockReading(this.practice).phase === 'ended') {
                this.practice = undefined;
            }
            this.hidden = false;
        } else if (old?.start === schedule.start && old.end === schedule.end) {
            return;
        }
        if (explicit && this.practice) {
            const active = this.practice;
            void vscode.window.showInformationMessage('Switch to ' + id.toUpperCase() + ' and stop practice?', 'Switch timer')
                .then(choice => {
                    if (choice && this.practice === active && this.selected === id) {
                        this.practice = undefined;
                        this.commit();
                    }
                });
        }
        this.commit();
    }

    private commit() {
        const snapshot: Snapshot = {
            contests: [...this.contests], selected: this.selected, practice: this.practice, hidden: this.hidden
        };
        this.pending = this.pending.then(() => this.state.update(key, snapshot)).catch(err => {
            console.error('Could not save contest timer', err);
        });
        this.refresh();
    }

    private get official() {
        return this.selected ? this.contests.get(this.selected) : undefined;
    }

    private get name() {
        return this.practice ? 'Practice' : (this.selected ?? '').replace(/([a-z])(\d)/gi, '$1 $2').toUpperCase();
    }

    refresh() {
        clearTimeout(this.tick);
        const timer = this.practice ?? this.official;
        if (!timer || this.hidden) {
            this.bar.hide();
            this.display(undefined);
            this.last = undefined;
            return;
        }
        const now = Date.now();
        const reading = clockReading(timer, now);
        const name = this.name;
        const tooltip = reading.phase === 'paused' ? 'Practice timer paused' :
            name + ' · ' + new Date(timer.start).toLocaleString() + ' – ' + new Date(timer.end).toLocaleString();
        if (this.last?.name === name && this.last.phase !== reading.phase) {
            if (reading.phase === 'ended') {
                void vscode.window.showInformationMessage(name + ' has ended.');
            } else if (this.last.phase === 'upcoming' && reading.phase === 'live') {
                void vscode.window.showInformationMessage(name + ' has started.');
            }
        }
        this.last = { ...reading, name, tooltip };
        this.display(this.last);
        this.bar.text = '$(clock) ' + name + ' · ' + reading.label + (reading.phase === 'ended' ? '' : ' ' + reading.text);
        this.bar.tooltip = tooltip;
        this.bar.color = reading.urgent ? new vscode.ThemeColor('statusBarItem.warningForeground') : undefined;
        this.bar.show();
        if (reading.phase === 'upcoming' || reading.phase === 'live') {
            // Recompute from the absolute deadline after sleep or a delayed tick.
            const deadline = reading.phase === 'upcoming' ? timer.start : timer.end;
            this.tick = setTimeout(() => this.refresh(), (deadline - now) % 1000 || 1000);
        }
    }

    async menu() {
        const choices: { label: string; action: string; description?: string }[] = [];
        const practice = this.practice;
        if (practice) {
            if (clockReading(practice).phase !== 'ended') {
                choices.push({ label: practice.pausedAt ? 'Resume practice' : 'Pause practice', action: 'pause' });
            }
            choices.push({ label: 'Restart practice', action: 'restart' });
            choices.push({ label: 'Stop practice', action: 'stop', description: this.official ? 'Return to contest timer' : undefined });
        }
        choices.push({ label: practice ? 'Change practice duration' : 'Start practice countdown', action: 'start' });
        if (!practice && this.official) {
            choices.push({ label: this.hidden ? 'Show contest timer' : 'Hide contest timer', action: 'hide' });
        }
        const choice = await vscode.window.showQuickPick(choices, { title: 'AtCoder contest timer' });
        if (!choice || this.practice !== practice) {
            return;
        }
        switch (choice.action) {
            case 'start': {
                const value = await vscode.window.showInputBox({
                    title: 'Practice countdown', prompt: 'Duration in minutes (1–1440)',
                    value: practice ? String((practice.end - practice.start) / 60000) : '100',
                    validateInput: text => /^\d+$/.test(text.trim()) && +text >= 1 && +text <= 1440
                        ? undefined : 'Enter a whole number of minutes from 1 to 1440.'
                });
                if (!value) {
                    return;
                }
                this.practice = practiceTimer(Number(value));
                this.hidden = false;
                break;
            }
            case 'pause': this.practice = togglePause(practice!); break;
            case 'restart': this.practice = practiceTimer((practice!.end - practice!.start) / 60000); break;
            case 'stop': this.practice = undefined; break;
            case 'hide': this.hidden = !this.hidden; break;
        }
        this.commit();
    }

    flush() { return this.pending; }

    dispose() {
        clearTimeout(this.tick);
        this.bar.dispose();
    }
}
