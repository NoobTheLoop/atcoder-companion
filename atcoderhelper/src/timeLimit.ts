export const defaultLimitMs = 2000;

export function validLimit(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 600000;
}

/** The first valid limit, in priority order: user override, imported limit, configured default. */
export function resolveLimit(...candidates: unknown[]): number {
    return candidates.find(validLimit) ?? defaultLimitMs;
}
