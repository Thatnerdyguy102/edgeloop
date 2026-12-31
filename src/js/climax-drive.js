// Force is the push over the edge. Climax is what the toys do once it happens.
// The two can share one setup. A different climax setup is optional.

export const FORCE_CANCEL_MS = 3000;

const SPEEDS = ['wave', 'full'];
const STROKES = ['short-base', 'short-head', 'full'];

function pick(value, allowed, fallback) {
    return allowed.includes(value) ? value : fallback;
}

export function sanitizeClimaxDrive(value) {
    const src = value && typeof value === 'object' ? value : {};
    return {
        forceSpeed: pick(src.forceSpeed, SPEEDS, 'wave'),
        forceStroke: pick(src.forceStroke, STROKES, 'short-base'),
        climaxCustom: src.climaxCustom === true,
        climaxSpeed: pick(src.climaxSpeed, SPEEDS, 'full'),
        climaxStroke: pick(src.climaxStroke, STROKES, 'full'),
        climaxExit: src.climaxExit === 'drop' ? 'drop' : 'ease',
        cameEarlyMirrors: src.cameEarlyMirrors === true
    };
}

// True only when a climax press would change the motors. Same setup hides that press.
export function climaxDriveDiffers(drive) {
    const d = sanitizeClimaxDrive(drive);
    if (!d.climaxCustom) return false;
    return d.climaxSpeed !== d.forceSpeed || d.climaxStroke !== d.forceStroke;
}

// `phase` is 'push' or 'climax'. A shared setup uses the force choices for both.
export function policyFor(drive, phase) {
    const d = sanitizeClimaxDrive(drive);
    if (phase === 'climax' && d.climaxCustom) return { speed: d.climaxSpeed, stroke: d.climaxStroke };
    return { speed: d.forceSpeed, stroke: d.forceStroke };
}

// Ending the push. A different climax setup never counts here: that press is a cancel.
// A shared setup counts only after the push has been on longer than a moment.
export function pushRelease(drive, elapsedMs) {
    if (climaxDriveDiffers(drive)) return { count: false, exit: 'drop' };
    if (!(Number(elapsedMs) >= FORCE_CANCEL_MS)) return { count: false, exit: 'drop' };
    return { count: true, exit: sanitizeClimaxDrive(drive).climaxExit };
}
