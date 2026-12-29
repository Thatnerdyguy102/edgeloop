// Session-only Handy button adjustments.
//
// The Handy 2 Pro's up/down buttons change the stroke on the device and its
// left/right buttons change the HAMP speed (in beat-sync HSP playback,
// left/right change the playback rate). EdgeLoop cannot see those presses on
// its normal connection, but it can read the result back. This module turns
// a read-back that differs from what EdgeLoop last sent into a SESSION
// adjustment:
//
//   - Stroke: the session's own copy of the Handy setup stroke range
//     (advancedSettings.handyHwMin / handyHwMax, 0-100). The change the
//     device reports (its min and max against what EdgeLoop last sent) is
//     applied to that range, so it can be widened past the saved range or
//     narrowed, within 0-100. EdgeLoop keeps generating its strokes as
//     before; they are mapped from the saved range into the session range.
//     The end-stop margin is never touched here.
//   - Speed: kept as a session intensity, found by inverting the engine's own
//     intensity scale (0.5x at 0, 1.0x at 50, 1.5x at 100, capped at 100).
//
// Nothing here writes settings. The starting values stay separate from the
// current session values until the wearer asks to save.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
// The Handy setup range keeps at least this much between its two bounds.
const RANGE_GAP = 10;

export function createHandySession() {
    return {
        active: false,
        startIntensity: 50,
        intensity: 50,
        intensityAdjusted: false,
        // Stroke range limits: the saved Handy setup range at session start,
        // and the session range the buttons have moved it to.
        startStroke: { min: 0, max: 100 },
        stroke: { min: 0, max: 100 },
        lastEngineStroke: null,
        lastHandyStroke: null
    };
}

export function clampIntensity(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 50;
    return clamp(Math.round(n), 0, 100);
}

function range(r, fallback = { min: 0, max: 100 }) {
    if (!r || !finite(Number(r.min)) || !finite(Number(r.max))) return { ...fallback };
    let lo = clamp(Math.round(Number(r.min)), 0, 100);
    let hi = clamp(Math.round(Number(r.max)), 0, 100);
    if (lo > hi) [lo, hi] = [hi, lo];
    return { min: lo, max: hi };
}

// Keep a range inside 0-100 and at least RANGE_GAP wide, moving the bound
// that changed least when it is too narrow.
export function normalizeRangeLimits(min, max) {
    let lo = clamp(Math.round(min), 0, 100);
    let hi = clamp(Math.round(max), 0, 100);
    if (lo > hi) [lo, hi] = [hi, lo];
    if (hi - lo < RANGE_GAP) {
        hi = Math.min(100, lo + RANGE_GAP);
        if (hi - lo < RANGE_GAP) lo = Math.max(0, hi - RANGE_GAP);
    }
    return { min: lo, max: hi };
}

// A fresh session: starting values are the ones in force now, and no button
// adjustment carries over from the previous session unless it was saved.
export function beginHandySession(s, { intensity, stroke } = {}) {
    s.active = true;
    s.startIntensity = clampIntensity(intensity);
    s.intensity = s.startIntensity;
    s.intensityAdjusted = false;
    s.startStroke = range(stroke);
    s.stroke = { ...s.startStroke };
    s.lastEngineStroke = null;
    s.lastHandyStroke = null;
    return s;
}

// The session ended. Adjustments stay visible so they can still be saved.
export function endHandySession(s) {
    s.active = false;
    return s;
}

// The wearer moved the intensity slider: that is the new starting intensity,
// and the button adjustment is dropped.
export function setStartingIntensity(s, value) {
    s.startIntensity = clampIntensity(value);
    s.intensity = s.startIntensity;
    s.intensityAdjusted = false;
    return s;
}

// The wearer edited the Handy setup range by hand: that is the new starting
// range, and the button adjustment is dropped.
export function setStartingStroke(s, stroke) {
    s.startStroke = range(stroke);
    s.stroke = { ...s.startStroke };
    return s;
}

export function currentIntensity(s) {
    return s.intensityAdjusted ? s.intensity : s.startIntensity;
}

export function intensityChanged(s) {
    return s.intensityAdjusted && s.intensity !== s.startIntensity;
}

export function currentStroke(s) {
    return { ...s.stroke };
}

export function strokeChanged(s) {
    return s.stroke.min !== s.startStroke.min || s.stroke.max !== s.startStroke.max;
}

// Record a stroke range the device reports after its buttons changed it.
// `sent` is the range EdgeLoop last sent. The difference on each bound is
// applied to the session range limits, so a press that lengthens, shortens
// or shifts whatever stroke was running moves the limits by the same amount.
// Returns the new session range.
export function adoptDeviceRange(s, device, sent) {
    if (!device || !finite(Number(device.min)) || !finite(Number(device.max))) return currentStroke(s);
    const base = sent && finite(Number(sent.min)) && finite(Number(sent.max)) ? sent : s.lastHandyStroke;
    if (!base || !finite(Number(base.min)) || !finite(Number(base.max))) return currentStroke(s);
    let dMin = Number(device.min);
    let dMax = Number(device.max);
    if (dMin > dMax) [dMin, dMax] = [dMax, dMin];
    const next = normalizeRangeLimits(s.stroke.min + (dMin - Number(base.min)), s.stroke.max + (dMax - Number(base.max)));
    s.stroke = next;
    return { ...next };
}

// Map a stroke the engine produced inside the saved range into the session
// range, keeping its position and depth as fractions of the range. A range
// the buttons widened lets the stroke go wider than the saved range.
export function mapStrokeToSessionRange(stroke, saved, session) {
    const from = range(saved);
    const to = range(session, from);
    const span = from.max - from.min;
    if (!(span > 0)) return { min: stroke.min, max: stroke.max };
    const at = (v) => to.min + ((Number(v) - from.min) / span) * (to.max - to.min);
    let lo = clamp(Math.round(at(stroke.min)), 0, 100);
    let hi = clamp(Math.round(at(stroke.max)), 0, 100);
    if (lo > hi) [lo, hi] = [hi, lo];
    return { min: lo, max: hi };
}

export function intensityScale(intensity) {
    return 0.5 + clampIntensity(intensity) / 100;
}

// Find the session intensity that turns the speed EdgeLoop last sent into
// the speed the device now reports. Works from the ratio of the two, so the
// base speed, the Handy cap and climax lifts cancel out.
// Returns { intensity, exact } or null when it cannot be mapped.
export function intensityForDeviceSpeed({ lastSent, device, current, slowest = 0, fastest = 100 }) {
    if (!finite(lastSent) || !finite(device) || !(lastSent > 0) || device < 0) return null;
    let lo = clamp(Math.round(Number(slowest) || 0), 0, 100);
    let hi = clamp(Math.round(Number.isFinite(Number(fastest)) ? Number(fastest) : 100), 0, 100);
    if (hi < lo) [lo, hi] = [hi, lo];
    const unwindow = (v) => (lo === 0 && hi === 100) ? v : (hi > lo ? ((v - lo) / (hi - lo)) * 100 : v);
    const a = unwindow(lastSent);
    const b = unwindow(device);
    if (!(a > 0) || !(b >= 0)) return null;
    const ratio = b / a;
    const scale = intensityScale(current) * ratio;
    let intensity = Math.round((scale - 0.5) * 100);
    let exact = true;
    if (intensity < 0 || intensity > 100) { exact = false; intensity = clamp(intensity, 0, 100); }
    if (device >= 100 && ratio > 1) exact = false;
    return { intensity, exact };
}

// Same idea for beat-sync playback rate: the buttons scale the rate away
// from 1.0, and that factor scales the intensity.
export function intensityForPlaybackRate({ rate, current }) {
    if (!finite(rate) || !(rate > 0)) return null;
    if (Math.abs(rate - 1) < 0.001) return null;
    const scale = intensityScale(current) * rate;
    let intensity = Math.round((scale - 0.5) * 100);
    let exact = true;
    if (intensity < 0 || intensity > 100) { exact = false; intensity = clamp(intensity, 0, 100); }
    return { intensity, exact };
}

export function setSessionIntensity(s, intensity) {
    s.intensity = clampIntensity(intensity);
    s.intensityAdjusted = true;
    return s;
}

// Values to store as the new starting values, on request only.
export function savedStartingValues(s) {
    return {
        intensity: currentIntensity(s),
        stroke: strokeChanged(s) ? { ...s.stroke } : null
    };
}

export function markSaved(s, { strokeSaved = false } = {}) {
    s.startIntensity = currentIntensity(s);
    s.intensity = s.startIntensity;
    s.intensityAdjusted = false;
    if (strokeSaved) s.startStroke = { ...s.stroke };
    return s;
}

// Parse a mode read. v3 GET /mode: { result: { mode, mode_session_id } }.
// v2 GET /mode: { result: 0, mode }. Returns the mode number or null.
export function parseModeRead(body) {
    if (!body || typeof body !== 'object') return null;
    if (body.error) return null;
    let m = null;
    if (body.result && typeof body.result === 'object' && body.result.mode !== undefined) m = body.result.mode;
    else if (body.mode !== undefined) m = body.mode;
    if (m === null || m === undefined || typeof m === 'boolean') return null;
    const n = Number(m);
    return Number.isFinite(n) ? n : null;
}

// v3 device modes: 0 HAMP, 4 HSP, 9 HRPP (built-in patterns).
export const HANDY_MODE_HAMP = 0;
export const HANDY_MODE_HSP = 4;
export const HANDY_MODE_HRPP = 9;

// v2 GET /hamp/state: { result: 0, state } with 1 stopped, 2 moving.
export function parseHampState(body) {
    if (!body || typeof body !== 'object' || body.error) return null;
    let v = body.state;
    if (v === undefined && body.result && typeof body.result === 'object') v = body.result.state;
    const n = Number(v);
    return v === undefined || v === null || !Number.isFinite(n) ? null : n;
}

// Parse GET /slide (v2): { min, max } in percent, sometimes wrapped.
export function parseSlideRead(body) {
    const src = body && typeof body === 'object' && body.result && typeof body.result === 'object' ? body.result : body;
    if (!src || typeof src !== 'object') return null;
    const min = Number(src.min);
    const max = Number(src.max);
    if (src.min === null || src.max === null || src.min === undefined || src.max === undefined) return null;
    if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
    return { min, max };
}

// Parse GET /hamp/velocity (v2): { velocity } in percent, or a bare number.
export function parseVelocityRead(body) {
    if (typeof body === 'number') return Number.isFinite(body) ? body : null;
    if (!body || typeof body !== 'object') return null;
    let v = body.velocity;
    if (v === undefined && typeof body.result === 'number') v = body.result;
    if (v === undefined && body.result && typeof body.result === 'object') v = body.result.velocity;
    if (v === undefined || v === null) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
}
