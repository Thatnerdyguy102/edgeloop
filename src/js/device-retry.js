// Backoff for reconnecting a device that was already paired or keyed.
// Attempt is 1-based. After the last step the delay stays at 30 seconds.

const STEPS_MS = Object.freeze([2000, 5000, 10000, 20000, 30000]);

export function nextRetryDelayMs(attempt) {
    const n = Number(attempt);
    const index = Number.isFinite(n) && n >= 1 ? Math.min(STEPS_MS.length - 1, Math.floor(n) - 1) : 0;
    return STEPS_MS[index];
}
