// Intensity creep is an extra on top of the intensity the wearer set.
// It never rewrites that number. Off unless the toggle is on.

export const CREEP_EVERY_MIN = 15;
export const CREEP_EVERY_MAX = 180;
export const CREEP_STEP_MIN = 1;
export const CREEP_STEP_MAX = 10;
export const CREEP_CAP_MIN = 1;
export const CREEP_CAP_MAX = 40;

export const CREEP_STOP_MIN = 5;
export const CREEP_STOP_MAX = 40;

function whole(value, min, max, fallback) {
    const n = typeof value === 'number' ? value : parseInt(String(value ?? ''), 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
}

export function creepSettings(src = {}) {
    return {
        intensityCreep: src.intensityCreep === true,
        intensityCreepSeconds: whole(src.intensityCreepSeconds, CREEP_EVERY_MIN, CREEP_EVERY_MAX, 45),
        intensityCreepStep: whole(src.intensityCreepStep, CREEP_STEP_MIN, CREEP_STEP_MAX, 2),
        intensityCreepCap: whole(src.intensityCreepCap, CREEP_CAP_MIN, CREEP_CAP_MAX, 15),
        creepStopNear: src.creepStopNear === true,
        creepStopPercent: whole(src.creepStopPercent, CREEP_STOP_MIN, CREEP_STOP_MAX, 15)
    };
}

// The most the extra can be, given the cap and the room left under 100.
export function creepLimit(base, cap) {
    const room = Math.max(0, 100 - Math.max(0, Math.min(100, Math.round(Number(base) || 0))));
    return Math.max(0, Math.min(Math.round(Number(cap) || 0), room));
}

// One step, or the same extra when it cannot climb.
export function nextCreepExtra(extra, { base = 0, step = 2, cap = 15 } = {}) {
    const now = Math.max(0, Math.round(Number(extra) || 0));
    const limit = creepLimit(base, cap);
    if (now >= limit) return limit;
    return Math.min(limit, now + Math.max(1, Math.round(Number(step) || 1)));
}

export function playingIntensity(base, extra) {
    const b = Math.max(0, Math.min(100, Math.round(Number(base) || 0)));
    const e = Math.max(0, Math.round(Number(extra) || 0));
    return Math.max(0, Math.min(100, b + e));
}

// Freeze new steps when heart rate or HRV is within this percent of the edge.
// The extra already added stays. Off leaves creep on the clock, as before.
export function creepFrozen({ creepStopNear = false, creepStopPercent = 15, hrScore = 0, hrvScore = 0 } = {}) {
    if (creepStopNear !== true) return false;
    const pct = whole(creepStopPercent, CREEP_STOP_MIN, CREEP_STOP_MAX, 15);
    const line = 1 - (pct / 100);
    return (Number(hrScore) || 0) >= line || (Number(hrvScore) || 0) >= line;
}
