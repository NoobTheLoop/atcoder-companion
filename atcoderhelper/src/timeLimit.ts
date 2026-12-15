export const defaultLimitMs = 2000;

export function validLimit(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 600000;
}

export function resolveLimit(override?: unknown, configured?: unknown): number {
    if (validLimit(override)) {
        return override;
    }
    return validLimit(configured) ? configured : defaultLimitMs;
}
