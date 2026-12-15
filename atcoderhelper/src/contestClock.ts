export interface Schedule {
    start: number;
    end: number;
}

export interface Practice extends Schedule {
    pausedAt?: number;
}

export function contestId(url: string) {
    return /^https:\/\/atcoder\.jp\/contests\/([\w-]+)(?:\/tasks(?:\/[\w-]+)?)?\/?(?:[?#].*)?$/.exec(url)?.[1];
}

export function isSchedule(value: unknown): value is Schedule {
    const s = value as Schedule;
    return !!s && Number.isSafeInteger(s.start) && Number.isSafeInteger(s.end)
        && s.start > 0 && s.start < s.end && s.end <= 8640000000000000;
}

export function practiceTimer(minutes: number, now = Date.now()): Practice {
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
        throw new Error('Enter a whole number of minutes from 1 to 1440.');
    }
    return { start: now, end: now + minutes * 60000 };
}

export function togglePause(timer: Practice, now = Date.now()): Practice {
    if (timer.pausedAt !== undefined) {
        const shift = now - timer.pausedAt;
        return { start: timer.start + shift, end: timer.end + shift };
    }
    return now < timer.end ? { ...timer, pausedAt: now } : timer;
}

function duration(ms: number) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    const days = Math.floor(seconds / 86400);
    const parts = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
    return (days ? days + 'd ' : '') + parts.map(n => String(n).padStart(2, '0')).join(':');
}

export function clockReading(timer: Practice, now = Date.now()) {
    const instant = timer.pausedAt ?? now;
    const phase = timer.pausedAt !== undefined ? 'paused' : instant < timer.start
        ? 'upcoming' : instant < timer.end ? 'live' : 'ended';
    const remaining = (phase === 'upcoming' ? timer.start : timer.end) - instant;
    return {
        phase, text: duration(remaining),
        label: { upcoming: 'Starts in', live: 'Time left', ended: 'Ended', paused: 'Paused' }[phase],
        urgent: phase === 'live' && remaining <= 5 * 60000,
        progress: Math.min(1, Math.max(0, (instant - timer.start) / (timer.end - timer.start)))
    };
}
