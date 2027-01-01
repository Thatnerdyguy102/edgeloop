// Force is the push over the edge. Climax is what the toys do once it happens.
// The two can share one setup. A different climax setup is optional.
// Advanced replaces the short lists with a speed percent and a stroke window.

export const FORCE_CANCEL_MS = 3000;

const SPEEDS = ['wave', 'full'];
const STROKES = ['short-base', 'short-head', 'full'];
const WINDOW = 10;

function pick(value, allowed, fallback) {
    return allowed.includes(value) ? value : fallback;
}

function percent(value, fallback) {
    const n = typeof value === 'number' ? value : parseInt(String(value ?? ''), 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.min(100, Math.round(n)));
}

function strokeWindow(min, max, fallbackMin, fallbackMax) {
    let lo = percent(min, fallbackMin);
    let hi = percent(max, fallbackMax);
    if (hi < lo) [lo, hi] = [hi, lo];
    if (hi - lo < WINDOW) {
        hi = Math.min(100, lo + WINDOW);
        if (hi - lo < WINDOW) lo = Math.max(0, hi - WINDOW);
    }
    return [lo, hi];
}

export function sanitizeClimaxDrive(value) {
    const src = value && typeof value === 'object' ? value : {};
    const [forceStrokeMin, forceStrokeMax] = strokeWindow(src.forceStrokeMin, src.forceStrokeMax, 0, 45);
    const [climaxStrokeMin, climaxStrokeMax] = strokeWindow(src.climaxStrokeMin, src.climaxStrokeMax, 0, 100);
    return {
        forceSpeed: pick(src.forceSpeed, SPEEDS, 'wave'),
        forceStroke: pick(src.forceStroke, STROKES, 'short-base'),
        forceAdvanced: src.forceAdvanced === true,
        forceSpeedPercent: percent(src.forceSpeedPercent, 90),
        forceStrokeMin,
        forceStrokeMax,
        climaxCustom: src.climaxCustom === true,
        climaxSpeed: pick(src.climaxSpeed, SPEEDS, 'full'),
        climaxStroke: pick(src.climaxStroke, STROKES, 'full'),
        climaxAdvanced: src.climaxAdvanced === true,
        climaxSpeedPercent: percent(src.climaxSpeedPercent, 100),
        climaxStrokeMin,
        climaxStrokeMax,
        climaxExit: src.climaxExit === 'drop' ? 'drop' : 'ease',
        cameEarlyMirrors: src.cameEarlyMirrors === true
    };
}

function policyFrom(speed, stroke, advanced, speedPercent, strokeMin, strokeMax) {
    if (!advanced) return { speed, stroke, speedPercent: null, strokeMin: null, strokeMax: null };
    return { speed: 'custom', stroke: 'custom', speedPercent, strokeMin, strokeMax };
}

// True only when a climax press would change the motors. Same setup hides that press.
export function climaxDriveDiffers(drive) {
    const d = sanitizeClimaxDrive(drive);
    if (!d.climaxCustom) return false;
    const push = policyFor(d, 'push');
    const climax = policyFor(d, 'climax');
    return push.speed !== climax.speed
        || push.stroke !== climax.stroke
        || push.speedPercent !== climax.speedPercent
        || push.strokeMin !== climax.strokeMin
        || push.strokeMax !== climax.strokeMax;
}

// `phase` is 'push' or 'climax'. A shared setup uses the force choices for both.
export function policyFor(drive, phase) {
    const d = sanitizeClimaxDrive(drive);
    const useClimax = phase === 'climax' && d.climaxCustom;
    if (useClimax) {
        return policyFrom(d.climaxSpeed, d.climaxStroke, d.climaxAdvanced, d.climaxSpeedPercent, d.climaxStrokeMin, d.climaxStrokeMax);
    }
    return policyFrom(d.forceSpeed, d.forceStroke, d.forceAdvanced, d.forceSpeedPercent, d.forceStrokeMin, d.forceStrokeMax);
}

// Ending the push. A different climax setup never counts here: that press is a cancel.
// A shared setup counts only after the push has been on longer than a moment.
export function pushRelease(drive, elapsedMs) {
    if (climaxDriveDiffers(drive)) return { count: false, exit: 'drop' };
    if (!(Number(elapsedMs) >= FORCE_CANCEL_MS)) return { count: false, exit: 'drop' };
    return { count: true, exit: sanitizeClimaxDrive(drive).climaxExit };
}
