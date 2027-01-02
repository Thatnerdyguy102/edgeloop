// Edge Rider holds a band just under the pullback mark.
// Speed is the fast correction. Stroke length shortens as the pulse arrives.
// The extra push is only for a long spell well under that band, and it is
// capped. It is not intensity creep: creep is a clock, and this one stops
// adding as the gap closes.

import { placeStroke } from './patterns.js';

const SETPOINT = 0.96;
const SPEED_FLOOR = 12;
const SPEED_CAP = 88;

function clamp(value, lo, hi) {
    const n = Number(value);
    if (!Number.isFinite(n)) return lo;
    return Math.max(lo, Math.min(hi, n));
}

export function edgeRiderFrame({
    sensor = 0,
    overBpm = 0,
    hrRate = 0,
    hrvScore = 0,
    hrvRate = 0,
    underSeconds = 0,
    setpoint = SETPOINT,
    pushCap = 12
} = {}) {
    const closeness = clamp(sensor, 0, 1);
    const hold = clamp(setpoint, 0.9, 0.99);
    const cap = clamp(pushCap, 0, 24);
    const error = hold - closeness;
    let speed = 38 + clamp(error, -0.35, 0.7) * 62;
    const rise = Math.max(Number(hrRate) || 0, Number(hrvRate) || 0);
    if (rise > 0.03 && closeness > 0.55) {
        const cut = Math.min(0.35, (rise - 0.03) * 4);
        speed *= 1 - cut;
    }
    if (cap > 0 && underSeconds > 8 && closeness < 0.85) {
        speed += Math.min(cap, (underSeconds - 8) * 0.5);
    }
    const over = Math.max(0, Number(overBpm) || 0);
    if (over > 0) speed = Math.min(speed, Math.max(SPEED_FLOOR, 30 - over * 2));
    if ((Number(hrvScore) || 0) > 0.85 && closeness < hold) speed *= 0.85;
    speed = clamp(speed, SPEED_FLOOR, SPEED_CAP);
    const depth = over > 0 ? 0.55 : (closeness > 0.9 ? 0.72 : 0.9);
    const stroke = placeStroke(0, 100, depth, 'low');
    const follow = closeness > 0.9 ? 0.65 : 0.8;
    return {
        primary: Math.round(speed),
        secondary: clamp(Math.round(speed * follow), SPEED_FLOOR, SPEED_CAP),
        strokeMin: stroke.min,
        strokeMax: stroke.max
    };
}
