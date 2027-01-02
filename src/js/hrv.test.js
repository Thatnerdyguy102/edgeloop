import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    createHrvTracker,
    pushRrIntervals,
    computeRmssd,
    updateHrvState,
    restartHrvBaseline,
    hrvEdgeDecision,
    combineEdge,
    readHrvSettings,
    clampHrvWindowSeconds
} from './hrv.js';
import { calculateEngineOutputs } from './engine.js';

function feed(tracker, rrs, start = 0, step = 1000) {
    let t = start;
    for (const rr of rrs) {
        pushRrIntervals(tracker, [rr], t);
        t += step;
    }
    return t - step;
}

const varied = (n, base = 1000, amp = 40) => Array.from({ length: n }, (_, i) => base + (i % 2 ? amp : -amp));

describe('RMSSD from RR intervals', () => {
    it('matches the textbook value for alternating intervals', () => {
        const tr = createHrvTracker();
        const end = feed(tr, varied(20));
        const { rmssd, diffs } = computeRmssd(tr, end, 30);
        assert.ok(diffs >= 5);
        assert.ok(Math.abs(rmssd - 80) < 1e-6, String(rmssd));
    });

    it('is not ready with too few beats', () => {
        const tr = createHrvTracker();
        const end = feed(tr, varied(4));
        assert.equal(computeRmssd(tr, end, 30).rmssd, null);
    });

    it('drops out-of-range intervals and >20% jumps without bridging the gap', () => {
        const tr = createHrvTracker();
        let t = 0;
        for (const rr of [1000, 1040, 1000, 1500, 1000, 100, 1010, 990]) {
            pushRrIntervals(tr, [rr], t);
            t += 1000;
        }
        assert.equal(tr.accepted, 6);
        assert.equal(tr.rejected, 2);
        const diffs = [];
        for (let i = 1; i < tr.beats.length; i++) if (!tr.beats[i].breakBefore) diffs.push(tr.beats[i].rr - tr.beats[i - 1].rr);
        assert.deepEqual(diffs, [40, -40, -20]);
    });

    it('accepts a genuine step change on the following beat', () => {
        const tr = createHrvTracker();
        feed(tr, [1000, 1000, 700, 700, 710]);
        assert.equal(tr.accepted, 4);
        assert.equal(tr.beats[2].breakBefore, true);
    });

    it('a single missed beat (doubled RR) costs only that beat', () => {
        const tr = createHrvTracker();
        feed(tr, [1000, 1010, 2000, 990, 1005]);
        assert.equal(tr.accepted, 4);
        assert.equal(tr.rejected, 1);
    });

    it('ignores intervals when the strap reports no contact', () => {
        const tr = createHrvTracker();
        pushRrIntervals(tr, [1000, 1010], 0, false);
        assert.equal(tr.accepted, 0);
    });

    it('only uses beats inside the window', () => {
        const tr = createHrvTracker();
        const end = feed(tr, [...varied(20, 1000, 100), ...varied(20, 1000, 10)]);
        const short = computeRmssd(tr, end, 15);
        const long = computeRmssd(tr, end, 60);
        assert.ok(short.beats < long.beats);
        assert.ok(Math.abs(short.rmssd - 20) < 1e-6, String(short.rmssd));
    });
});

describe('baseline and signal', () => {
    const settings = { hrvEnabled: true, hrvWindowSeconds: 30, hrvThresholdPercent: 30, hrvSustainSeconds: 5, hrvBaselineSeconds: 20, hrvBaselineMs: 0 };

    function run(tr, rrs, t0, s = settings) {
        let t = t0;
        let snap;
        for (const rr of rrs) {
            pushRrIntervals(tr, [rr], t);
            snap = updateHrvState(tr, s, { now: t, sessionRunning: true });
            t += 1000;
        }
        return { snap, t };
    }

    it('learns a baseline, then flags a sustained RMSSD drop', () => {
        const tr = createHrvTracker();
        let { t } = run(tr, varied(60, 1000, 50), 0);
        const mid = updateHrvState(tr, settings, { now: t, sessionRunning: true });
        assert.ok(mid.baselineMs > 80, String(mid.baselineMs));
        assert.equal(mid.signal, false);
        const after = run(tr, varied(40, 1000, 10), t);
        assert.equal(after.snap.signal, true);
        assert.ok(after.snap.changePercent > 30);
    });

    it('does nothing for detection until the baseline exists', () => {
        const tr = createHrvTracker();
        const { snap } = run(tr, varied(10), 0);
        assert.equal(snap.usable, false);
        assert.equal(hrvEdgeDecision(snap, { hr: 60, minHr: 55, maxHr: 100 }), null);
    });

    it('a manual baseline replaces the learned one', () => {
        const tr = createHrvTracker();
        const { snap } = run(tr, varied(12, 1000, 40), 0, { ...settings, hrvBaselineMs: 80 });
        assert.equal(snap.baselineMs, 80);
        assert.ok(Math.abs(snap.changePercent) < 1);
    });

    it('restarting the baseline keeps the readout but clears the signal', () => {
        const tr = createHrvTracker();
        run(tr, varied(12), 0);
        restartHrvBaseline(tr);
        assert.equal(tr.beats.length, 12);
        assert.equal(tr.signal, false);
    });

    it('disabled HRV never produces a decision', () => {
        const tr = createHrvTracker();
        const { snap } = run(tr, varied(12), 0, { ...settings, hrvEnabled: false, hrvBaselineMs: 200 });
        assert.equal(hrvEdgeDecision(snap, { hr: 60, minHr: 55, maxHr: 100 }), null);
    });

    it('moves a calm baseline after the first window and holds it during a drop', () => {
        const tr = createHrvTracker();
        const learned = run(tr, varied(30, 1000, 40), 0);
        const before = learned.snap.baselineMs;
        let t = learned.t;
        let snap;
        for (let i = 0; i < 40; i++) {
            pushRrIntervals(tr, [1000 + (i % 2 ? 10 : -10)], t);
            snap = updateHrvState(tr, settings, { now: t, sessionRunning: true });
            t += 5000;
        }
        assert.ok(snap.baselineMs < before, `${snap.baselineMs} should fall from ${before}`);
        const held = snap.baselineMs;
        const dropped = run(tr, varied(20, 1000, 5), t);
        assert.equal(dropped.snap.signal, true);
        assert.ok(Math.abs(dropped.snap.baselineMs - held) < 1, String(dropped.snap.baselineMs));
    });

    it('does not let a calm stretch fall below 60% of the minute-one baseline', () => {
        const tr = createHrvTracker();
        const learned = run(tr, varied(30, 1000, 40), 0);
        const anchor = learned.snap.baselineMs;
        let t = learned.t;
        let snap;
        for (let i = 0; i < 80; i++) {
            pushRrIntervals(tr, [1000 + (i % 2 ? 8 : -8)], t);
            snap = updateHrvState(tr, settings, { now: t, sessionRunning: true });
            t += 5000;
        }
        assert.ok(snap.baselineMs + 0.01 >= anchor * 0.6, `${snap.baselineMs} fell through ${anchor * 0.6}`);
        assert.ok(snap.baselineMs < anchor, 'it still follows a calmer stretch down to that floor');
    });

    it('a collapsed baseline can climb back while resting, and a signal with no heart rate still freezes it', () => {
        const tr = createHrvTracker();
        const learned = run(tr, varied(30, 1000, 40), 0);
        const anchor = learned.snap.baselineMs;
        tr.baselineMs = anchor * 0.5;
        tr.baselineAnchor = anchor;
        tr.signal = true;
        let t = learned.t;
        let snap;
        for (let i = 0; i < 30; i++) {
            pushRrIntervals(tr, [1000 + (i % 2 ? 40 : -40)], t);
            snap = updateHrvState(tr, settings, { now: t, sessionRunning: true, hrScore: 0.2 });
            t += 5000;
        }
        assert.ok(snap.baselineMs > anchor * 0.5, `${snap.baselineMs} did not climb`);
        assert.equal(snap.signal, false);
        const frozen = snap.baselineMs;
        tr.signal = true;
        for (let i = 0; i < 40; i++) {
            pushRrIntervals(tr, [1000 + (i % 2 ? 4 : -4)], t);
            t += 1000;
        }
        const held = updateHrvState(tr, settings, { now: t, sessionRunning: true });
        assert.equal(held.signal, true);
        assert.ok(Math.abs(held.baselineMs - frozen) < 1, String(held.baselineMs));
    });

    it('leaves the learned baseline put when drift is off', () => {
        const tr = createHrvTracker();
        const learned = run(tr, varied(30, 1000, 40), 0);
        const before = learned.snap.baselineMs;
        let t = learned.t;
        let snap;
        for (let i = 0; i < 40; i++) {
            pushRrIntervals(tr, [1000 + (i % 2 ? 10 : -10)], t);
            snap = updateHrvState(tr, { ...settings, hrvBaselineDrift: false }, { now: t, sessionRunning: true });
            t += 5000;
        }
        assert.ok(Math.abs(snap.baselineMs - before) < 0.01, `${snap.baselineMs} moved from ${before}`);
    });
});

describe('combining HRV with HR', () => {
    const snap = (signal, weight = 100, combine = 'either') => ({
        enabled: true, usable: true, signal,
        config: readHrvSettings({ hrvEnabled: true, hrvWeight: weight, hrvCombine: combine })
    });

    it('weight 100 lets HRV call an edge alone; lower weight needs HR partway up', () => {
        assert.equal(hrvEdgeDecision(snap(true, 100), { hr: 57, minHr: 55, maxHr: 120 }).hrvMet, true);
        assert.equal(hrvEdgeDecision(snap(true, 50), { hr: 57, minHr: 55, maxHr: 120 }).hrvMet, false);
        assert.equal(hrvEdgeDecision(snap(true, 50), { hr: 90, minHr: 55, maxHr: 120 }).hrvMet, true);
    });

    it('either / both / hrv truth table', () => {
        assert.deepEqual(combineEdge({ combine: 'either', hrvMet: true, signal: true }, { hrAtCeiling: false, hrReleased: true }), { trigger: true, release: false });
        assert.deepEqual(combineEdge({ combine: 'either', hrvMet: false, signal: false }, { hrAtCeiling: false, hrReleased: true }), { trigger: false, release: true });
        assert.deepEqual(combineEdge({ combine: 'both', hrvMet: true, signal: false }, { hrAtCeiling: true, hrReleased: false }), { trigger: false, release: true });
        assert.deepEqual(combineEdge({ combine: 'both', hrvMet: true, signal: true }, { hrAtCeiling: true, hrReleased: false }), { trigger: true, release: false });
        assert.deepEqual(combineEdge({ combine: 'hrv', hrvMet: true, signal: true }, { hrAtCeiling: false, hrReleased: true }), { trigger: true, release: false });
        assert.deepEqual(combineEdge({ combine: 'hrv', hrvMet: false, signal: false }, { hrAtCeiling: true, hrReleased: false }), { trigger: false, release: true });
    });

    it('settings clamp to their bounds', () => {
        assert.equal(clampHrvWindowSeconds(5), 10);
        assert.equal(clampHrvWindowSeconds(999), 120);
        assert.equal(clampHrvWindowSeconds('abc'), 30);
    });
});

describe('engine with HRV', () => {
    const base = {
        hr: 57, edgeHr: 57, minHr: 55, maxHr: 120,
        activeMode: 'classic', sessionStatus: 'RUNNING', isEdged: false,
        orgasmMode: false, ceilingBehaviour: 'crawl', crawlSpeed: 10
    };

    it('without HRV input the HR-only decision is unchanged', () => {
        const low = calculateEngineOutputs({ ...base });
        assert.equal(low.isEdged, false);
        assert.equal(low.newEdgeTriggered, false);
        const high = calculateEngineOutputs({ ...base, hr: 120, edgeHr: 120 });
        assert.equal(high.isEdged, true);
        assert.equal(high.newEdgeTriggered, true);
        const released = calculateEngineOutputs({ ...base, hr: 110, edgeHr: 110, isEdged: true });
        assert.equal(released.isEdged, false);
        const explicitNull = calculateEngineOutputs({ ...base, hr: 120, edgeHr: 120, hrvEdge: null });
        assert.deepEqual(explicitNull, high);
    });

    it('either: HRV calls an edge while HR stays flat, and eases the primary', () => {
        const plain = calculateEngineOutputs({ ...base });
        const out = calculateEngineOutputs({ ...base, hrvEdge: { combine: 'either', signal: true, hrvMet: true } });
        assert.equal(out.newEdgeTriggered, true);
        assert.equal(out.isEdged, true);
        assert.ok(out.primaryPercent < plain.primaryPercent);
    });

    it('either: an HRV edge is not released while HRV still signals, even though HR is low', () => {
        const held = calculateEngineOutputs({ ...base, isEdged: true, hrvEdge: { combine: 'either', signal: true, hrvMet: true } });
        assert.equal(held.isEdged, true);
        const freed = calculateEngineOutputs({ ...base, isEdged: true, hrvEdge: { combine: 'either', signal: false, hrvMet: false } });
        assert.equal(freed.isEdged, false);
    });

    it('either: HR can still call an edge on its own', () => {
        const out = calculateEngineOutputs({ ...base, hr: 120, edgeHr: 120, hrvEdge: { combine: 'either', signal: false, hrvMet: false } });
        assert.equal(out.newEdgeTriggered, true);
    });

    it('both: HR at the ceiling is not an edge unless HRV agrees', () => {
        const out = calculateEngineOutputs({ ...base, hr: 120, edgeHr: 120, hrvEdge: { combine: 'both', signal: false, hrvMet: false } });
        assert.equal(out.newEdgeTriggered, false);
        const both = calculateEngineOutputs({ ...base, hr: 120, edgeHr: 120, hrvEdge: { combine: 'both', signal: true, hrvMet: true } });
        assert.equal(both.newEdgeTriggered, true);
    });

    it('hrv only: HR at the ceiling does not count an edge', () => {
        const out = calculateEngineOutputs({ ...base, hr: 125, edgeHr: 125, hrvEdge: { combine: 'hrv', signal: false, hrvMet: false } });
        assert.equal(out.newEdgeTriggered, false);
    });

    it('Force Orgasm still suppresses new edges from HRV', () => {
        const out = calculateEngineOutputs({ ...base, orgasmMode: true, hrvEdge: { combine: 'either', signal: true, hrvMet: true } });
        assert.equal(out.newEdgeTriggered, false);
    });
});

describe('agree unless one is strong', () => {
    // min 55, ceiling 120: span 65. HR 68 is exactly 20% of the way up.
    const base = { hr: 55, edgeHr: 55, minHr: 55, maxHr: 120, activeMode: 'classic', sessionStatus: 'RUNNING', isEdged: false, orgasmMode: false, ceilingBehaviour: 'crawl', crawlSpeed: 10 };
    const live = (changePercent, extra = {}) => ({
        enabled: true, usable: true, signal: false, changePercent,
        config: readHrvSettings({ hrvEnabled: true, hrvSustainSeconds: 0, hrvThresholdPercent: 30, hrvSlightHrvPercent: 40, ...extra })
    });
    const decide = (changePercent, hr, extra = {}, tracker = createHrvTracker(), now = 0) =>
        hrvEdgeDecision(live(changePercent, extra), { hr, minHr: 55, maxHr: 120, tracker, now });
    const engine = (decision, hr = 55, extra = {}) =>
        calculateEngineOutputs({ ...base, hr, edgeHr: hr, ...extra, hrvEdge: decision });

    it('is the default combine mode, and HRV itself stays off', () => {
        assert.equal(readHrvSettings({}).combine, 'agree');
        assert.equal(readHrvSettings({}).enabled, false);
        assert.equal(readHrvSettings({}).strongAlonePercent, 150);
        assert.equal(readHrvSettings({}).slightHrPercent, 20);
        assert.equal(readHrvSettings({}).slightHrvPercent, 90);
        assert.equal(readHrvSettings({}).thresholdPercent, 60);
    });

    it('HR at the ceiling with no HRV change is an edge', () => {
        const d = decide(0, 120);
        assert.equal(d.agreeHold, false);
        assert.equal(engine(d, 120).newEdgeTriggered, true);
    });

    it('HRV at its normal threshold with flat HR is not an edge', () => {
        const d = decide(30, 55);
        assert.equal(d.agreeHold, false);
        assert.equal(engine(d, 55).newEdgeTriggered, false);
    });

    it('HRV at its threshold plus a slight HR rise below the ceiling is an edge', () => {
        const d = decide(30, 68);
        assert.equal(d.agreeHold, true);
        const out = engine(d, 68);
        assert.equal(out.newEdgeTriggered, true);
        const plain = calculateEngineOutputs({ ...base, hr: 68, edgeHr: 68 });
        assert.ok(out.primaryPercent < plain.primaryPercent, 'blended edge eases the toy');
    });

    it('two partial signals that together reach the combined threshold are an edge', () => {
        // HR halfway up (0.5) and HRV at half its threshold (0.5).
        const d = decide(15, 87.5);
        assert.ok(Math.abs(d.hrScore - 0.5) < 1e-9);
        assert.ok(Math.abs(d.effectiveHrv - 0.5) < 1e-9);
        assert.equal(d.agreeHold, true);
        assert.equal(engine(d, 87.5).newEdgeTriggered, true);
    });

    it('one faint signal alone is not an edge', () => {
        assert.equal(decide(15, 55).agreeHold, false);
        assert.equal(engine(decide(15, 55), 55).newEdgeTriggered, false);
        // HR halfway up, HRV barely moved.
        assert.equal(decide(3, 87.5).agreeHold, false);
        assert.equal(engine(decide(3, 87.5), 87.5).newEdgeTriggered, false);
        // Both moved, but not enough together.
        assert.equal(decide(12, 68).agreeHold, false);
    });

    it('HRV strong enough alone with flat HR is an edge', () => {
        const d = decide(45, 55);
        assert.equal(d.agreeHold, true);
        assert.equal(engine(d, 55).newEdgeTriggered, true);
        assert.equal(decide(44, 55).agreeHold, false);
    });

    it('weight scales the HRV contribution; weight 0 leaves only the HR ceiling', () => {
        assert.equal(decide(45, 55, { hrvWeight: 50 }).agreeHold, false);
        assert.equal(decide(90, 55, { hrvWeight: 50 }).agreeHold, true);
        const zero = decide(200, 55, { hrvWeight: 0 });
        assert.equal(zero.agreeHold, false);
        assert.equal(engine(zero, 55).newEdgeTriggered, false);
        assert.equal(engine(decide(200, 120, { hrvWeight: 0 }), 120).newEdgeTriggered, true);
    });

    it('the blended paths must last Hold For seconds; HR at the ceiling stays immediate', () => {
        const tr = createHrvTracker();
        const s = { hrvSustainSeconds: 5 };
        assert.equal(decide(45, 55, s, tr, 1000).agreeHold, false);
        assert.equal(decide(45, 55, s, tr, 5000).agreeHold, false);
        assert.equal(decide(45, 55, s, tr, 6000).agreeHold, true);
        // A blip that drops out restarts the timer.
        const tr2 = createHrvTracker();
        decide(45, 55, s, tr2, 0);
        decide(0, 55, s, tr2, 3000);
        decide(45, 55, s, tr2, 4000);
        assert.equal(decide(45, 55, s, tr2, 8000).agreeHold, false);
        assert.equal(decide(45, 55, s, tr2, 9000).agreeHold, true);
    });

    it('once held, the blended edge stays until the evidence has faded, and HR release follows the either shape', () => {
        const tr = createHrvTracker();
        assert.equal(decide(45, 55, {}, tr, 0).agreeHold, true);
        // Strong-alone level is 1.5; half of it is 0.75, i.e. 22.5% change.
        const held = decide(24, 55, {}, tr, 1000);
        assert.equal(held.agreeHold, true);
        const out = engine(held, 55, { isEdged: true });
        assert.equal(out.isEdged, true);
        const faded = decide(20, 55, {}, tr, 2000);
        assert.equal(faded.agreeHold, false);
        assert.equal(engine(faded, 55, { isEdged: true }).isEdged, false);
        // HR not yet released (within 5 BPM of the ceiling) keeps the edge.
        const again = decide(45, 55, {}, tr, 3000);
        assert.equal(again.agreeHold, true);
        const gone = decide(0, 55, {}, tr, 4000);
        assert.equal(engine(gone, 117, { isEdged: true }).isEdged, true);
    });

    it('restarting the baseline or the tracker clears the agree hold', () => {
        const tr = createHrvTracker();
        decide(45, 55, {}, tr, 0);
        assert.equal(tr.agreeHold, true);
        restartHrvBaseline(tr);
        assert.equal(tr.agreeHold, false);
        assert.equal(tr.agreeSince, null);
    });

    it('without a usable HRV change, agree mode falls back to HR only', () => {
        const snap = { enabled: true, usable: true, signal: false, changePercent: null, config: readHrvSettings({ hrvEnabled: true }) };
        assert.equal(hrvEdgeDecision(snap, { hr: 55, minHr: 55, maxHr: 120, tracker: createHrvTracker() }), null);
        assert.equal(hrvEdgeDecision(live(60), { hr: 55, minHr: 55, maxHr: 120 }), null);
        const off = { ...live(60), enabled: false };
        assert.equal(hrvEdgeDecision(off, { hr: 55, minHr: 55, maxHr: 120, tracker: createHrvTracker() }), null);
    });

    it('existing either / both / hrv modes are unchanged by the new settings', () => {
        for (const combine of ['either', 'both', 'hrv']) {
            const cfg = readHrvSettings({ hrvEnabled: true, hrvCombine: combine });
            assert.equal(cfg.combine, combine);
        }
        const either = hrvEdgeDecision({ enabled: true, usable: true, signal: true, changePercent: 30, config: readHrvSettings({ hrvEnabled: true, hrvCombine: 'either' }) }, { hr: 55, minHr: 55, maxHr: 120 });
        assert.equal(either.hrvMet, true);
        assert.equal(engine({ combine: 'either', signal: true, hrvMet: true }, 55).newEdgeTriggered, true);
        assert.equal(engine({ combine: 'both', signal: true, hrvMet: true }, 55).newEdgeTriggered, false);
        assert.equal(engine({ combine: 'hrv', signal: false, hrvMet: false }, 125).newEdgeTriggered, false);
    });

    it('new settings clamp to their bounds', () => {
        const cfg = readHrvSettings({ hrvStrongAlonePercent: 50, hrvSlightHrPercent: 99, hrvSlightHrvPercent: -4 });
        assert.equal(cfg.strongAlonePercent, 100);
        assert.equal(cfg.slightHrPercent, 80);
        assert.equal(cfg.slightHrvPercent, 0);
        assert.equal(readHrvSettings({ hrvStrongAlonePercent: 'x' }).strongAlonePercent, 150);
    });
});
