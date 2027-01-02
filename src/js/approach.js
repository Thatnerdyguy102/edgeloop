// Ease the toys off when heart rate or HRV is climbing toward the line,
// before the tripwire counts an edge. 1 means no change. The edge slowdown
// still owns an edge that has already been called.

const NEAR = 0.5;
const MIN_RATE = 0.02;
const HORIZON_S = 12;
const FLOOR = 0.4;

function clamp(value, lo, hi, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
}

export function approachMultiplier({
    hrScore = 0,
    hrvScore = 0,
    hrRate = 0,
    hrvRate = 0,
    atEdge = false,
    near = NEAR,
    horizonS = HORIZON_S,
    floor = FLOOR
} = {}) {
    if (atEdge) return 1;
    const nearCut = clamp(near, 0.2, 0.9, NEAR);
    const horizon = clamp(horizonS, 4, 30, HORIZON_S);
    const easeFloor = clamp(floor, 0.2, 0.9, FLOOR);
    const closeness = Math.max(Number(hrScore) || 0, Number(hrvScore) || 0);
    const rate = Math.max(Number(hrRate) || 0, Number(hrvRate) || 0);
    if (closeness < nearCut || rate < MIN_RATE) return 1;
    const remaining = Math.max(0.02, 1 - Math.min(closeness, 0.98));
    const secondsToLine = remaining / rate;
    if (secondsToLine >= horizon) return 1;
    const ease = easeFloor + (1 - easeFloor) * (secondsToLine / horizon);
    return Math.round(Math.max(easeFloor, Math.min(1, ease)) * 100) / 100;
}
