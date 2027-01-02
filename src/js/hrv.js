// Live short-window HRV (RMSSD) from the RR intervals a Bluetooth heart-rate
// monitor sends, and the rule that lets that HRV take part in edge detection.
//
// Pure: no DOM, no storage, no clock of its own. Every function takes the
// time it should use, so all of it runs under node:test.
//
// Pipeline
//   1. Each Heart Rate Measurement notification may carry zero or more RR
//      intervals (milliseconds). They are appended in arrival order.
//   2. Artifact handling, deliberately simple:
//        - an interval outside 300-2000 ms (30-200 BPM) is dropped;
//        - an interval that differs from the previous ACCEPTED interval by
//          more than 20% is dropped (a missed beat roughly doubles RR, an
//          extra detection roughly halves it);
//        - a dropped interval breaks the chain: the next accepted interval
//          is not differenced against the one before the gap, because that
//          difference would not be between successive beats;
//        - comparison is against the last ACCEPTED interval, so one bad beat
//          does not drag the next good beat down with it;
//        - if two rejected intervals in a row agree with each other (within
//          20%), the change is treated as real and the second one is
//          accepted, so a genuine step cannot lock the filter out.
//   3. RMSSD = sqrt(mean of squared successive differences) over the
//      accepted intervals that arrived within the last `windowSeconds`.
//      It needs at least MIN_DIFFS successive differences, otherwise the
//      reading is "not ready".
//   4. Baseline: the wearer's own RMSSD early in the session. Automatic
//      baseline is the median of the ready RMSSD values seen during the
//      first `baselineSeconds` of the running session. A manual baseline
//      (hrvBaselineMs > 0) replaces it.
//   5. Signal: the percentage change of current RMSSD from that baseline.
//      Default direction is a DROP (parasympathetic withdrawal). "rise" is
//      available in case a wearer's own recordings show the opposite.
//      The signal must stay past the threshold for `sustainSeconds` before
//      it counts, and it stops counting only once the change falls back
//      below half the threshold (hysteresis), so it cannot flap.

export const MIN_RR_MS = 300;
export const MAX_RR_MS = 2000;
export const ARTIFACT_RATIO = 0.20;
export const MIN_DIFFS = 5;
// Keep a little more history than the longest window so a window change
// does not have to wait for fresh beats.
const KEEP_MS = 180000;

export const HRV_COMBINE_MODES = ['agree', 'either', 'both', 'hrv'];
export const HRV_DIRECTIONS = ['drop', 'rise'];

export const HRV_DEFAULTS = Object.freeze({
    hrvEnabled: false,
    hrvWindowSeconds: 30,
    hrvThresholdPercent: 60,
    hrvSustainSeconds: 5,
    hrvBaselineSeconds: 60,
    hrvBaselineMs: 0,
    hrvWeight: 100,
    // Used when HRV is on. HRV itself stays off by default.
    hrvCombine: 'agree',
    hrvDirection: 'drop',
    // "Agree unless one is strong" mode only.
    hrvStrongAlonePercent: 150,
    hrvSlightHrPercent: 20,
    hrvSlightHrvPercent: 90
});

export const HRV_BOUNDS = Object.freeze({
    hrvWindowSeconds: [10, 120],
    hrvThresholdPercent: [5, 80],
    hrvSustainSeconds: [0, 30],
    hrvBaselineSeconds: [15, 300],
    hrvBaselineMs: [0, 300],
    hrvWeight: [0, 100],
    hrvStrongAlonePercent: [100, 300],
    hrvSlightHrPercent: [0, 80],
    hrvSlightHrvPercent: [0, 100]
});

function clamp(value, lo, hi) {
    return Math.max(lo, Math.min(hi, value));
}

function clampWhole(value, lo, hi, fallback) {
    const n = typeof value === 'number' ? value : parseInt(String(value ?? ''), 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, Math.round(n)));
}

function whole(value, name) {
    const n = typeof value === 'number' ? value : parseInt(String(value ?? ''), 10);
    if (!Number.isFinite(n)) return HRV_DEFAULTS[name];
    if (name === 'hrvBaselineMs' && n <= 0) return 0;
    const [lo, hi] = HRV_BOUNDS[name];
    return clamp(Math.round(n), lo, hi);
}

export const clampHrvWindowSeconds = (v) => whole(v, 'hrvWindowSeconds');
export const clampHrvThresholdPercent = (v) => {
    // Live calibration can save tenths of a percent. Whole values stay as before.
    const decimal = typeof v === 'number' && Number.isFinite(v) && !Number.isInteger(v)
        ? v
        : (typeof v === 'string' && /^\s*\d+\.\d+\s*$/.test(v) ? Number(v) : null);
    if (decimal !== null) return clamp(Math.round(decimal * 10) / 10, 5, 80);
    return whole(v, 'hrvThresholdPercent');
};
export const clampHrvSustainSeconds = (v) => whole(v, 'hrvSustainSeconds');
export const clampHrvBaselineSeconds = (v) => whole(v, 'hrvBaselineSeconds');
export const clampHrvBaselineMs = (v) => whole(v, 'hrvBaselineMs');
export const clampHrvWeight = (v) => whole(v, 'hrvWeight');
export const clampHrvStrongAlonePercent = (v) => whole(v, 'hrvStrongAlonePercent');
export const clampHrvSlightHrPercent = (v) => whole(v, 'hrvSlightHrPercent');
export const clampHrvSlightHrvPercent = (v) => whole(v, 'hrvSlightHrvPercent');
export const resolveHrvCombine = (v) => (HRV_COMBINE_MODES.includes(v) ? v : HRV_DEFAULTS.hrvCombine);
export const resolveHrvDirection = (v) => (HRV_DIRECTIONS.includes(v) ? v : HRV_DEFAULTS.hrvDirection);

export function readHrvSettings(settings = {}) {
    return {
        enabled: settings.hrvEnabled === true,
        windowSeconds: clampHrvWindowSeconds(settings.hrvWindowSeconds),
        thresholdPercent: clampHrvThresholdPercent(settings.hrvThresholdPercent),
        sustainSeconds: clampHrvSustainSeconds(settings.hrvSustainSeconds),
        baselineSeconds: clampHrvBaselineSeconds(settings.hrvBaselineSeconds),
        baselineMs: clampHrvBaselineMs(settings.hrvBaselineMs),
        weight: clampHrvWeight(settings.hrvWeight),
        combine: resolveHrvCombine(settings.hrvCombine),
        direction: resolveHrvDirection(settings.hrvDirection),
        strongAlonePercent: clampHrvStrongAlonePercent(settings.hrvStrongAlonePercent),
        slightHrPercent: clampHrvSlightHrPercent(settings.hrvSlightHrPercent),
        slightHrvPercent: clampHrvSlightHrvPercent(settings.hrvSlightHrvPercent)
    };
}

export function createHrvTracker() {
    return {
        beats: [],            // { t, rr, breakBefore }
        lastAccepted: null,
        lastRejected: null,
        pendingBreak: false,
        rejected: 0,
        accepted: 0,
        sawRr: false,
        lastRrAt: null,
        // baseline
        baselineStartedAt: null,
        baselineSamples: [],
        baselineMs: null,
        baselineLocked: false,
        baselineAdaptAt: null,
        // The minute-one lock. Drift may not fall below 60% of this.
        baselineAnchor: null,
        // signal latch
        pastSince: null,
        signal: false,
        // "agree" mode latch
        agreeSince: null,
        agreeHold: false
    };
}

// Forget everything (sensor disconnected).
export function resetHrvTracker(tracker) {
    Object.assign(tracker, createHrvTracker());
}

// Start a new baseline for a new session. Beat history is kept so the RMSSD
// readout does not go blank at START.
export function restartHrvBaseline(tracker) {
    tracker.baselineStartedAt = null;
    tracker.baselineSamples = [];
    tracker.baselineMs = null;
    tracker.baselineLocked = false;
    tracker.baselineAdaptAt = null;
    tracker.baselineAnchor = null;
    tracker.pastSince = null;
    tracker.signal = false;
    tracker.agreeSince = null;
    tracker.agreeHold = false;
}

// Add the RR intervals carried by one notification. `contact` false means
// the strap reports no skin contact: those intervals are ignored.
export function pushRrIntervals(tracker, rrIntervalsMs, now = Date.now(), contact = null) {
    if (!Array.isArray(rrIntervalsMs) || rrIntervalsMs.length === 0) return 0;
    tracker.sawRr = true;
    if (contact === false) return 0;
    let added = 0;
    for (const raw of rrIntervalsMs) {
        const rr = Number(raw);
        const inRange = Number.isFinite(rr) && rr >= MIN_RR_MS && rr <= MAX_RR_MS;
        const near = (ref) => ref !== null && Math.abs(rr - ref) / ref <= ARTIFACT_RATIO;
        let accept = inRange && (tracker.lastAccepted === null || near(tracker.lastAccepted));
        if (!accept && inRange && tracker.pendingBreak && near(tracker.lastRejected)) accept = true;
        if (!accept) {
            tracker.rejected += 1;
            tracker.pendingBreak = true;
            tracker.lastRejected = inRange ? rr : null;
            continue;
        }
        tracker.beats.push({ t: now, rr, breakBefore: tracker.pendingBreak || tracker.beats.length === 0 });
        tracker.pendingBreak = false;
        tracker.lastRejected = null;
        tracker.lastAccepted = rr;
        tracker.accepted += 1;
        tracker.lastRrAt = now;
        added += 1;
    }
    const cutoff = now - KEEP_MS;
    while (tracker.beats.length && tracker.beats[0].t < cutoff) tracker.beats.shift();
    return added;
}

// RMSSD over the beats that arrived in the last windowSeconds.
export function computeRmssd(tracker, now = Date.now(), windowSeconds = HRV_DEFAULTS.hrvWindowSeconds) {
    const from = now - windowSeconds * 1000;
    let sumSq = 0;
    let diffs = 0;
    let beats = 0;
    let prev = null;
    for (const beat of tracker.beats) {
        if (beat.t < from) { prev = beat; continue; }
        beats += 1;
        if (prev && !beat.breakBefore) {
            const d = beat.rr - prev.rr;
            sumSq += d * d;
            diffs += 1;
        }
        prev = beat;
    }
    const rmssd = diffs >= MIN_DIFFS ? Math.sqrt(sumSq / diffs) : null;
    return { rmssd, diffs, beats };
}

function median(values) {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Advance baseline and signal. Call on every engine tick.
//   sessionRunning: baseline only collects while the session runs.
export function updateHrvState(tracker, settings, { now = Date.now(), sessionRunning = false, hrScore = null } = {}) {
    const cfg = readHrvSettings(settings);
    const { rmssd, diffs } = computeRmssd(tracker, now, cfg.windowSeconds);
    // Stale: no accepted RR for longer than the window means the number on
    // screen is old. Treat HRV as unavailable rather than acting on it.
    const fresh = tracker.lastRrAt !== null && now - tracker.lastRrAt <= Math.max(10, cfg.windowSeconds) * 1000;

    if (cfg.baselineMs > 0) {
        tracker.baselineMs = cfg.baselineMs;
        tracker.baselineLocked = true;
    } else if (sessionRunning && rmssd !== null && fresh) {
        if (tracker.baselineStartedAt === null) tracker.baselineStartedAt = now;
        if (!tracker.baselineLocked) {
            if (now - tracker.baselineStartedAt <= cfg.baselineSeconds * 1000) {
                tracker.baselineSamples.push(rmssd);
            } else if (tracker.baselineSamples.length > 0) {
                tracker.baselineMs = median(tracker.baselineSamples);
                tracker.baselineLocked = true;
                tracker.baselineAdaptAt = now;
                tracker.baselineAnchor = tracker.baselineMs;
            }
        }
    }

    const baseline = tracker.baselineLocked && tracker.baselineMs > 0 ? tracker.baselineMs : null;
    let changePercent = null;
    if (baseline !== null && rmssd !== null && fresh) {
        changePercent = cfg.direction === 'rise'
            ? ((rmssd - baseline) / baseline) * 100
            : ((baseline - rmssd) / baseline) * 100;
    }

    if (changePercent === null) {
        tracker.pastSince = null;
        tracker.signal = false;
        tracker.agreeSince = null;
        tracker.agreeHold = false;
    } else if (tracker.signal) {
        if (changePercent < cfg.thresholdPercent / 2) {
            tracker.signal = false;
            tracker.pastSince = null;
        }
    } else if (changePercent >= cfg.thresholdPercent) {
        if (tracker.pastSince === null) tracker.pastSince = now;
        if (now - tracker.pastSince >= cfg.sustainSeconds * 1000) tracker.signal = true;
    } else {
        tracker.pastSince = null;
    }

    // The first minute sets the baseline. After that, calm readings drift it
    // slowly so a later session state is not judged against minute one.
    // A manual baseline stays fixed. An active signal does not teach the
    // baseline, or the edge would erase itself. Drift can be turned off;
    // a missing flag stays on, which is what older saves already did.
    const driftOn = settings.hrvBaselineDrift !== false;
    const driftMinutes = clampWhole(settings.hrvDriftMinutes, 1, 15, 3);
    const resting = Number.isFinite(hrScore) && hrScore < 0.5;
    const collapsed = tracker.baselineAnchor > 0 && tracker.baselineMs > 0
        && tracker.baselineMs < tracker.baselineAnchor * 0.75;
    const recover = collapsed && resting && rmssd !== null && rmssd > tracker.baselineMs;
    if (recover && tracker.signal) {
        tracker.signal = false;
        tracker.pastSince = null;
    }
    const calmEnough = tracker.baselineLocked && !(cfg.baselineMs > 0) && sessionRunning && rmssd !== null && fresh
        && (!tracker.signal || recover) && changePercent !== null && (recover || changePercent < cfg.thresholdPercent * 0.35);
    if (driftOn && calmEnough) {
        const prev = tracker.baselineAdaptAt ?? now;
        const dt = Math.min(5000, Math.max(0, now - prev));
        tracker.baselineAdaptAt = now;
        if (dt > 0 && tracker.baselineMs > 0) {
            const minutes = recover ? 1 : driftMinutes;
            const alpha = 1 - Math.exp(-dt / (minutes * 60000));
            let next = tracker.baselineMs * (1 - alpha) + rmssd * alpha;
            if (tracker.baselineAnchor > 0) next = Math.max(tracker.baselineAnchor * 0.6, next);
            tracker.baselineMs = next;
        }
    } else if (tracker.baselineLocked) {
        tracker.baselineAdaptAt = now;
    }

    let status = 'off';
    if (cfg.enabled) {
        if (!tracker.sawRr) status = 'no-rr';
        else if (rmssd === null || !fresh) status = 'collecting';
        else if (baseline === null) status = sessionRunning ? 'baseline' : 'ready';
        else status = 'live';
    }

    return {
        enabled: cfg.enabled,
        rmssd,
        diffs,
        baselineMs: baseline,
        changePercent,
        signal: tracker.signal,
        usable: cfg.enabled && baseline !== null && rmssd !== null && fresh,
        status,
        config: cfg
    };
}

// How the HRV signal combines with the heart-rate edge decision.
//
//   either : an edge when HR reaches the ceiling, OR when HRV is past its
//            threshold. With weight below 100, HRV alone is not enough: the
//            HR position in the resting-to-ceiling band plus weight/100 must
//            reach 1. Weight 100 lets HRV call an edge by itself.
//   both   : an edge only when HR is at the ceiling AND HRV is past its
//            threshold (stricter, fewer edges).
//   hrv    : HRV decides; the HR ceiling no longer counts an edge.
//
// Returns null when HRV must not change anything (off, or no usable
// baseline yet), so the engine keeps its original HR-only decision.
export function hrvEdgeDecision(snapshot, { hr, minHr, maxHr, tracker = null, now = Date.now() } = {}) {
    if (!snapshot || !snapshot.enabled || !snapshot.usable) return null;
    const cfg = snapshot.config;
    if (cfg.combine === 'agree') {
        // No usable change, or nowhere to keep the hold timer: HR only.
        if (!Number.isFinite(snapshot.changePercent) || !tracker) return null;
        const agree = updateAgreeLatch(tracker, cfg, {
            hr, minHr, maxHr, changePercent: snapshot.changePercent, now
        });
        return {
            combine: 'agree',
            signal: Boolean(snapshot.signal),
            hrvMet: agree.agreeHold,
            agreeHold: agree.agreeHold,
            hrScore: agree.hrScore,
            hrvScore: agree.hrvScore,
            effectiveHrv: agree.effectiveHrv,
            strongAloneMet: agree.strongAloneMet
        };
    }
    const span = Math.max(1, maxHr - minHr);
    const hrProgress = clamp((hr - minHr) / span, 0, 1);
    const hrvMet = snapshot.signal && (cfg.weight >= 100 || hrProgress + cfg.weight / 100 >= 1);
    return {
        combine: cfg.combine,
        signal: Boolean(snapshot.signal),
        hrvMet: Boolean(hrvMet)
    };
}

// "Agree unless one is strong" (combine = 'agree').
//
// Continuous scores instead of the on/off HRV signal:
//   hrScore      = clamp((hr - minHr) / (maxHr - minHr), 0, 1); 1 = at the ceiling
//   hrvScore     = max(0, changePercent / thresholdPercent); 1 = at the HRV threshold
//   effectiveHrv = hrvScore * weight / 100
//
// The blended condition is true when
//   effectiveHrv >= strongAlone (default 1.5), OR
//   hrScore >= slightHr (0.20) AND effectiveHrv >= slightHrv (0.40)
//     AND hrScore + effectiveHrv >= 1.
// It must stay true for Hold For seconds before it latches. Once latched it
// keeps holding while effectiveHrv >= half of strongAlone, OR both scores are
// still at least half their slight floors and their sum is still >= 0.5.
// Heart rate at the ceiling is an edge by itself and is handled by the engine.
function updateAgreeLatch(tracker, cfg, { hr, minHr, maxHr, changePercent, now }) {
    const span = Math.max(1, maxHr - minHr);
    const hrScore = clamp((hr - minHr) / span, 0, 1);
    const hrvScore = Math.max(0, changePercent / cfg.thresholdPercent);
    const effectiveHrv = hrvScore * (cfg.weight / 100);
    const strong = cfg.strongAlonePercent / 100;
    const slightHr = cfg.slightHrPercent / 100;
    const slightHrv = cfg.slightHrvPercent / 100;
    const enter = effectiveHrv >= strong
        || (hrScore >= slightHr && effectiveHrv >= slightHrv && hrScore + effectiveHrv >= 1);
    const keep = hr >= maxHr
        || effectiveHrv >= strong / 2
        || (hrScore >= slightHr / 2 && effectiveHrv >= slightHrv / 2 && hrScore + effectiveHrv >= 0.5);
    if (tracker.agreeHold) {
        if (!keep) {
            tracker.agreeHold = false;
            tracker.agreeSince = null;
        }
    } else if (enter) {
        if (tracker.agreeSince === null || tracker.agreeSince === undefined) tracker.agreeSince = now;
        if (now - tracker.agreeSince >= cfg.sustainSeconds * 1000) tracker.agreeHold = true;
    } else {
        tracker.agreeSince = null;
    }
    return { hrScore, hrvScore, effectiveHrv, agreeHold: Boolean(tracker.agreeHold), strongAloneMet: effectiveHrv >= strong };
}

// Apply the combination to the edge flag. `hrAtCeiling` and `hrReleased`
// are the original HR answers. Returns { trigger, release }.
export function combineEdge({ combine, hrvMet, signal, agreeHold }, { hrAtCeiling, hrReleased }) {
    if (combine === 'both') {
        return { trigger: hrAtCeiling && signal, release: hrReleased || !signal };
    }
    if (combine === 'hrv') {
        return { trigger: hrvMet, release: !signal };
    }
    if (combine === 'agree') {
        // Same shape as "either": HR at the ceiling is immediate; otherwise
        // the held blended condition. Release only when HR has released AND
        // the blended hold has faded.
        const hold = Boolean(agreeHold);
        return { trigger: hrAtCeiling || hold, release: hrReleased && !hold };
    }
    // either: HRV holds an edge it could have called. A signal that the
    // weight says is not enough on its own does not hold an HR edge.
    return { trigger: hrAtCeiling || hrvMet, release: hrReleased && !hrvMet };
}

export function formatRmssd(rmssd) {
    return Number.isFinite(rmssd) ? String(Math.round(rmssd)) : '--';
}

// What called a new edge, for the screen and the session log. This only
// describes a decision that was already made; it does not change detection.
// Returns 'hr', 'hrv' or 'both'.
export function describeEdgeTrigger({ hr, maxHr, decision } = {}) {
    const hrAtCeiling = Number.isFinite(hr) && Number.isFinite(maxHr) && hr >= maxHr;
    if (!decision || typeof decision !== 'object') return 'hr';
    const combine = decision.combine;
    if (combine === 'hrv') return 'hrv';
    if (combine === 'both') return 'both';
    if (combine === 'agree') {
        const hold = Boolean(decision.agreeHold);
        if (hrAtCeiling && hold) return 'both';
        if (hrAtCeiling) return 'hr';
        if (!hold) return 'hrv';
        // Strong alone means HRV passed its strong mark, so HRV called it
        // even if heart rate had also moved a little.
        return decision.strongAloneMet ? 'hrv' : 'both';
    }
    // either
    const hrvMet = Boolean(decision.hrvMet);
    if (hrAtCeiling && hrvMet) return 'both';
    if (hrAtCeiling) return 'hr';
    return 'hrv';
}

export function edgeTriggerLabel(source) {
    if (source === 'hrv') return 'HRV';
    if (source === 'both') return 'HR + HRV';
    if (source === 'manual') return 'Manual';
    if (source === 'hr') return 'HR';
    return '';
}
