// Live Edge Calibration: tunes session thresholds from missed-edge presses.
// Nothing here writes storage. Saving happens only through saveLiveCalibration,
// which the app calls when the wearer presses Save.
import { MIN_CEILING_GAP } from './session-rules.js';

export const LIVE_RECENT_MS = 10000;
export const LIVE_DEBOUNCE_MS = 2000;
export const DEFAULT_LIVE_EASE = 5;
export const MAX_LIVE_EVENTS = 500;

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const r1 = (v) => Math.round((v + Number.EPSILON) * 10) / 10;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function clampLiveEase(value) {
    if (value === '' || value === null || value === undefined || typeof value === 'boolean' || Array.isArray(value) || typeof value === 'object') return DEFAULT_LIVE_EASE;
    const n = Number(value);
    if (!Number.isFinite(n)) return DEFAULT_LIVE_EASE;
    return clamp(Math.round(n), 0, 20);
}

function tuning() {
    return {
        hrDrop: { single: 0, dual: 0 },
        hrvDrop: 0,
        hrLift: { single: 0, dual: 0 },
        hrvLift: 0,
        falseStreak: 0,
        lastFalseAt: null,
        startHr: { single: null, dual: null },
        startHrv: null,
        configured: null,
        presses: 0,
        lastPressAt: null,
        last: null,
        activeTarget: 'single'
    };
}

export function createLiveCalibration() {
    return {
        enabled: false,
        loggingWasOn: null,
        ended: false,
        samples: [],
        ...tuning()
    };
}

export function resetLiveCalibration(c) {
    Object.assign(c, tuning(), { ended: false, samples: [] });
    return c;
}

export const FALSE_EDGE_WINDOW_MS = 180000;
export const FALSE_EDGE_HR_STEP = 3;
export const FALSE_EDGE_HRV_STEP = 3;

export function liveCalibrationDirty(c) {
    return c.hrDrop.single > 0 || c.hrDrop.dual > 0 || c.hrvDrop > 0
        || c.hrLift.single > 0 || c.hrLift.dual > 0 || c.hrvLift > 0;
}

// The one-time Calibration mode keeps its own behavior.
export function liveCalibrationActive(c, mode) {
    return Boolean(c && c.enabled && mode !== 'calibrate');
}

// ctx: { minHr, maxHr, dualMaxHr, hrvThreshold, target, baseHr }
// baseHr is the working ceiling before live calibration.
export function syncLiveCalibration(c, ctx) {
    if (!ctx || !finite(ctx.baseHr)) return;
    const target = ctx.target === 'dual' ? 'dual' : 'single';
    c.activeTarget = target;
    const next = {
        maxHr: ctx.maxHr,
        dualMaxHr: ctx.dualMaxHr,
        hrvThreshold: ctx.hrvThreshold
    };
    const prev = c.configured;
    if (prev) {
        // A threshold the wearer edits by hand becomes the new starting value.
        if (prev.maxHr !== next.maxHr) { c.hrDrop.single = 0; c.hrLift.single = 0; c.startHr.single = null; }
        if (prev.dualMaxHr !== next.dualMaxHr) { c.hrDrop.dual = 0; c.hrLift.dual = 0; c.startHr.dual = null; }
        if (prev.hrvThreshold !== next.hrvThreshold) { c.hrvDrop = 0; c.hrvLift = 0; c.startHrv = null; }
    }
    c.configured = next;
    if (c.enabled || liveCalibrationDirty(c)) {
        if (c.startHr[target] === null || (ctx.idle && !c.ended)) c.startHr[target] = ctx.baseHr;
        if (c.startHrv === null || (ctx.idle && !c.ended)) c.startHrv = ctx.hrvThreshold;
    }
}

export function liveHrFloor(minHr, baseHr) {
    const min = finite(minHr) ? minHr : 70;
    return Math.min(baseHr, min + MIN_CEILING_GAP);
}

export function appliedLiveHr(c, baseHr, minHr, target, mode) {
    if (!c || !finite(baseHr) || mode === 'calibrate') return baseHr;
    const key = target === 'dual' ? 'dual' : 'single';
    const drop = liveCalibrationActive(c, mode) ? (c.hrDrop[key] || 0) : 0;
    const lift = c.hrLift[key] || 0;
    if (!drop && !lift) return baseHr;
    return Math.max(liveHrFloor(minHr, baseHr), Math.min(220, r1(baseHr - drop + lift)));
}

export function tunedHrv(c, threshold) {
    if (!finite(threshold)) return threshold;
    const drop = c && c.hrvDrop ? c.hrvDrop : 0;
    const lift = c && c.hrvLift ? c.hrvLift : 0;
    if (!drop && !lift) return threshold;
    return Math.max(5, Math.min(80, r1(threshold - drop + lift)));
}

export function appliedLiveHrv(c, threshold, mode) {
    if (!c || !finite(threshold) || mode === 'calibrate') return threshold;
    const drop = liveCalibrationActive(c, mode) ? (c.hrvDrop || 0) : 0;
    const lift = c.hrvLift || 0;
    if (!drop && !lift) return threshold;
    return Math.max(5, Math.min(80, r1(threshold - drop + lift)));
}

function pickInt(value, lo, hi, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, Math.round(n)));
}

// One false edge only counts. The second one inside the window raises the
// session thresholds. The streak then starts over. Omitted options keep the
// original 3 minute window, +3, and the 15 / 12 caps.
export function noteFalseEdge(c, now, options = {}) {
    const windowMs = pickInt(options.windowMs, 60000, 600000, FALSE_EDGE_WINDOW_MS);
    const hrStep = pickInt(options.hrStep, 1, 10, FALSE_EDGE_HR_STEP);
    const hrvStep = pickInt(options.hrvStep, 1, 10, FALSE_EDGE_HRV_STEP);
    const hrCap = pickInt(options.hrCap, 3, 30, 15);
    const hrvCap = pickInt(options.hrvCap, 0, 24, 12);
    const recent = c.lastFalseAt !== null && now >= c.lastFalseAt && (now - c.lastFalseAt) <= windowMs;
    c.falseStreak = recent ? c.falseStreak + 1 : 1;
    c.lastFalseAt = now;
    if (c.falseStreak < 2) return { loosened: false, streak: c.falseStreak };
    const key = c.activeTarget === 'dual' ? 'dual' : 'single';
    c.hrLift[key] = r1(Math.min(hrCap, (c.hrLift[key] || 0) + hrStep));
    c.hrvLift = r1(Math.min(hrvCap, (c.hrvLift || 0) + hrvStep));
    c.falseStreak = 0;
    return { loosened: true, streak: 2, hrLift: c.hrLift[key], hrvLift: c.hrvLift };
}

export function setLiveCalibration(c, on, logging, ctx) {
    const enabled = Boolean(on);
    if (enabled === c.enabled) return { changed: false, logging: Boolean(logging), loggingWasOn: c.loggingWasOn };
    if (enabled) {
        c.loggingWasOn = Boolean(logging);
        c.enabled = true;
        if (ctx) syncLiveCalibration(c, ctx);
        return { changed: true, logging: true, loggingWasOn: c.loggingWasOn };
    }
    // Logging is left as it is. Turning the log off would erase the log of
    // a running session.
    c.enabled = false;
    return { changed: true, logging: Boolean(logging), loggingWasOn: c.loggingWasOn };
}

export function recordLiveSample(c, sample) {
    if (!sample || !finite(sample.at)) return;
    const s = {
        at: sample.at,
        hr: finite(sample.hr) ? sample.hr : null,
        hrv: finite(sample.hrv) ? sample.hrv : null,
        rmssd: finite(sample.rmssd) ? sample.rmssd : null,
        hrvBaseline: finite(sample.hrvBaseline) ? sample.hrvBaseline : null
    };
    const last = c.samples[c.samples.length - 1];
    if (last && last.at === s.at) c.samples[c.samples.length - 1] = s;
    else c.samples.push(s);
    while (c.samples.length && (c.samples[0].at < s.at - LIVE_RECENT_MS || c.samples.length > 120)) c.samples.shift();
}

function median(values) {
    if (!values.length) return null;
    const v = [...values].sort((a, b) => a - b);
    const m = Math.floor(v.length / 2);
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

// Move halfway toward the reading on the first press, with a cap. Each later
// press in the same session is smaller.
function lowerThreshold(current, observed, floor, presses, maxStep, scale = 1) {
    const limit = Math.max(floor, observed);
    if (!(current > limit)) return current;
    const decay = 1 / (1 + presses * 0.5);
    let amount = Math.min((current - limit) * 0.5, maxStep) * decay * scale;
    amount = r1(amount);
    if (amount <= 0) amount = Math.min(0.1, r1(current - limit));
    const next = r1(Math.max(limit, current - amount));
    return next < current ? next : current;
}

// input: ctx plus current hr and hrv thresholds, intensity, ease, source,
// now and the current sample.
export function markLiveCalibration(c, input) {
    const now = input.now;
    const target = input.target === 'dual' ? 'dual' : 'single';
    const tuneScale = input.source === 'edged' ? 0.5 : 1;
    syncLiveCalibration(c, input);
    if (input.sample) recordLiveSample(c, { ...input.sample, at: now });

    const hrBefore = input.hrThreshold;
    const hrvBefore = appliedLiveHrv(c, input.hrvThreshold, input.mode);
    const base = {
        type: 'press',
        source: ['handy', 'pause', 'power-pause', 'edged'].includes(input.source) ? input.source : 'screen',
        mode: input.mode,
        press: c.presses,
        hr: { status: 'unavailable', value: null, baseline: finite(input.minHr) ? input.minHr : null, before: hrBefore, after: hrBefore },
        hrv: { status: input.hrvEnabled ? 'unavailable' : 'off', value: null, baseline: null, rmssd: null, before: hrvBefore, after: hrvBefore },
        intensity: { before: input.intensity, after: input.intensity }
    };
    if (c.lastPressAt !== null && now - c.lastPressAt >= 0 && now - c.lastPressAt < LIVE_DEBOUNCE_MS) {
        const event = { ...base, outcome: 'duplicate' };
        c.last = event;
        return event;
    }

    const recent = c.samples.filter((s) => s.at <= now && s.at >= now - LIVE_RECENT_MS);
    const current = input.sample || recent[recent.length - 1] || {};
    const hrValues = finite(current.hr) ? recent.map((s) => s.hr).filter(finite) : [];
    const hrvAvailable = Boolean(input.hrvEnabled) && finite(current.hrv);
    const hrvValues = hrvAvailable ? recent.map((s) => s.hrv).filter(finite) : [];
    base.press = c.presses + 1;

    const minHr = finite(input.minHr) ? input.minHr : 70;
    const startHr = finite(c.startHr[target]) ? c.startHr[target] : input.baseHr;
    const hrMove = Math.max(5, 0.10 * Math.max(0, startHr - minHr));
    const startHrv = finite(c.startHrv) ? c.startHrv : input.hrvThreshold;
    const hrvMove = Math.max(3, Math.min(10, 0.20 * startHrv));

    if (hrValues.length) {
        base.hr.value = r1(median(hrValues));
        const crossed = hrValues.some((v) => v >= hrBefore);
        base.hr.status = crossed ? 'crossed'
            : base.hr.value - minHr >= hrMove ? 'partial' : 'flat';
        // HRV-only detection does not use the heart-rate ceiling to call an
        // edge, so lowering it would not help.
        if (hrvAvailable && input.hrvCombine === 'hrv' && base.hr.status === 'partial') base.hr.status = 'unused';
    }
    if (hrvValues.length) {
        base.hrv.value = r1(median(hrvValues));
        base.hrv.baseline = finite(current.hrvBaseline) ? r1(current.hrvBaseline) : null;
        base.hrv.rmssd = finite(current.rmssd) ? r1(current.rmssd) : null;
        base.hrv.status = hrvValues.some((v) => v >= hrvBefore) ? 'crossed'
            : base.hrv.value >= hrvMove ? 'partial' : 'flat';
    }

    if (base.hr.status === 'partial') {
        const next = lowerThreshold(hrBefore, base.hr.value, liveHrFloor(minHr, input.baseHr), c.presses, 10, tuneScale);
        c.hrDrop[target] = r1(c.hrDrop[target] + (hrBefore - next));
        base.hr.after = next;
    }
    if (base.hrv.status === 'partial') {
        const next = lowerThreshold(hrvBefore, base.hrv.value, 5, c.presses, 6, tuneScale);
        c.hrvDrop = r1(c.hrvDrop + (hrvBefore - next));
        base.hrv.after = next;
    }

    const statuses = [base.hr.status, base.hrv.status];
    let outcome;
    if (statuses.includes('partial')) outcome = 'tuned';
    else if (statuses.includes('crossed')) outcome = 'already-reached';
    else {
        outcome = 'no-visible-edge';
        if (finite(input.intensity)) {
            base.intensity.after = Math.max(0, input.intensity - clampLiveEase(input.ease) * tuneScale);
        }
    }
    c.presses += 1;
    c.lastPressAt = now;
    const event = { ...base, outcome };
    c.last = event;
    return event;
}

// Compute the saved values. typed values are reduced only by the amount live
// calibration changed, so existing learned and decay offsets are not applied
// twice.
export function liveCalibrationSavePlan(c, typed) {
    if (!liveCalibrationDirty(c)) return null;
    const plan = {};
    if ((c.hrDrop.single > 0 || c.hrLift.single > 0) && finite(typed.maxHr)) {
        plan.maxHr = r1(Math.max(typed.minHr + 1, Math.min(220, typed.maxHr - c.hrDrop.single + c.hrLift.single)));
    }
    if ((c.hrDrop.dual > 0 || c.hrLift.dual > 0) && finite(typed.dualMaxHr)) {
        plan.dualMaxHr = r1(Math.max(typed.minHr + 1, Math.min(220, typed.dualMaxHr - c.hrDrop.dual + c.hrLift.dual)));
    }
    if ((c.hrvDrop > 0 || c.hrvLift > 0) && finite(typed.hrvThreshold)) {
        plan.hrvThresholdPercent = Math.max(5, Math.min(80, r1(typed.hrvThreshold - c.hrvDrop + c.hrvLift)));
    }
    return Object.keys(plan).length ? plan : null;
}

// persist(plan) writes the values and returns false if storage failed.
export function saveLiveCalibration(c, typed, persist) {
    const plan = liveCalibrationSavePlan(c, typed);
    if (!plan) return null;
    if (persist(plan) === false) return null;
    if (plan.maxHr !== undefined) {
        if (finite(c.startHr.single)) c.startHr.single = Math.max(Math.min(c.startHr.single, typed.minHr + MIN_CEILING_GAP), r1(c.startHr.single - c.hrDrop.single + c.hrLift.single));
        c.hrDrop.single = 0;
        c.hrLift.single = 0;
    }
    if (plan.dualMaxHr !== undefined) {
        if (finite(c.startHr.dual)) c.startHr.dual = Math.max(Math.min(c.startHr.dual, typed.minHr + MIN_CEILING_GAP), r1(c.startHr.dual - c.hrDrop.dual + c.hrLift.dual));
        c.hrDrop.dual = 0;
        c.hrLift.dual = 0;
    }
    if (plan.hrvThresholdPercent !== undefined) {
        c.startHrv = plan.hrvThresholdPercent;
        c.hrvDrop = 0;
        c.hrvLift = 0;
    }
    if (c.configured) {
        if (plan.maxHr !== undefined) c.configured.maxHr = plan.maxHr;
        if (plan.dualMaxHr !== undefined) c.configured.dualMaxHr = plan.dualMaxHr;
        if (plan.hrvThresholdPercent !== undefined) c.configured.hrvThreshold = plan.hrvThresholdPercent;
    }
    return plan;
}

export function discardLiveCalibration(c) {
    c.hrDrop = { single: 0, dual: 0 };
    c.hrLift = { single: 0, dual: 0 };
    c.hrvDrop = 0;
    c.hrvLift = 0;
    c.falseStreak = 0;
    c.lastFalseAt = null;
    c.last = null;
    return c;
}

const fmt = (v) => finite(v) ? String(r1(v)) : '--';

export function describeLiveEvent(e) {
    if (!e) return '';
    if (e.outcome === 'duplicate') return 'Repeated press ignored. Wait a moment between calibration presses.';
    const sensor = (name, s, unit, hrv = false) => {
        if (s.status === 'off') return `${name} is off.`;
        if (s.status === 'unavailable') return `${name} unavailable.`;
        const reading = hrv ? `${name} changed ${fmt(s.value)}%` : `${name} ${fmt(s.value)} BPM`;
        if (s.status === 'crossed') return `${reading}: already reached its threshold (${fmt(s.before)}${unit}); unchanged.`;
        if (s.status === 'unused') return `${reading}: HRV-only detection does not use this threshold; unchanged.`;
        if (s.status === 'flat') return `${reading}: no clear movement; unchanged.`;
        if (s.after < s.before) return `${reading}: threshold ${fmt(s.before)}${unit} → ${fmt(s.after)}${unit}.`;
        return `${reading}: threshold already at its limit; unchanged.`;
    };
    const details = `${sensor('Heart rate', e.hr, ' BPM')} ${sensor('HRV', e.hrv, '%', true)}`;
    if (e.outcome === 'no-visible-edge') {
        const pct = (v) => finite(v) ? `${Math.round(50 + v)}%` : '--';
        const ease = e.intensity.after < e.intensity.before
            ? `Session intensity ${pct(e.intensity.before)} → ${pct(e.intensity.after)}.`
            : 'Intensity unchanged.';
        return `No visible edge. ${details} ${ease}`;
    }
    if (e.outcome === 'already-reached') return `Already reached threshold. ${details}`;
    return details;
}

const TYPES = ['press', 'enabled', 'disabled', 'saved', 'discarded', 'ended'];
const OUTCOMES = ['tuned', 'already-reached', 'no-visible-edge', 'duplicate'];
const STATUSES = ['unavailable', 'off', 'crossed', 'partial', 'flat', 'unused'];

// Allowlisted export: no arbitrary text from a stored file is copied out.
export function cleanLiveEvent(raw) {
    const e = raw && typeof raw === 'object' ? raw : {};
    const n = (v) => finite(v) ? r1(v) : null;
    const pick = (list, v, fallback) => list.includes(v) ? v : fallback;
    const sensor = (s) => {
        const x = s && typeof s === 'object' ? s : {};
        return {
            status: pick(STATUSES, x.status, 'unavailable'),
            value: n(x.value),
            baseline: n(x.baseline),
            before: n(x.before),
            after: n(x.after)
        };
    };
    const out = {
        t: Math.max(0, Math.round(finite(e.t) ? e.t : 0)),
        type: pick(TYPES, e.type, 'press')
    };
    if (out.type === 'press') {
        out.source = ['handy', 'pause', 'power-pause', 'edged'].includes(e.source) ? e.source : 'screen';
        out.mode = typeof e.mode === 'string' && /^[a-z]{1,24}$/.test(e.mode) ? e.mode : '';
        out.press = finite(e.press) ? Math.max(0, Math.round(e.press)) : 0;
        out.outcome = pick(OUTCOMES, e.outcome, 'duplicate');
        out.hr = sensor(e.hr);
        out.hrv = { ...sensor(e.hrv), rmssd: n(e.hrv?.rmssd) };
        out.intensity = { before: n(e.intensity?.before), after: n(e.intensity?.after) };
    }
    if (typeof e.loggingWasOn === 'boolean') out.loggingWasOn = e.loggingWasOn;
    if (e.hrStart !== undefined) out.hrStart = n(e.hrStart);
    if (e.hrCurrent !== undefined) out.hrCurrent = n(e.hrCurrent);
    if (e.hrvStart !== undefined) out.hrvStart = n(e.hrvStart);
    if (e.hrvCurrent !== undefined) out.hrvCurrent = n(e.hrvCurrent);
    return out;
}
