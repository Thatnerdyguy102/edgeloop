import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    createLiveCalibration, resetLiveCalibration, liveCalibrationDirty, liveCalibrationActive,
    syncLiveCalibration, appliedLiveHr, appliedLiveHrv, setLiveCalibration, recordLiveSample,
    markLiveCalibration, saveLiveCalibration, discardLiveCalibration, clampLiveEase, cleanLiveEvent,
    noteFalseEdge
} from './live-calibration.js';

const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

const ctx = (over = {}) => ({
    minHr: 70, maxHr: 140, dualMaxHr: 125, hrvThreshold: 30,
    target: 'single', baseHr: 140, mode: 'endless', idle: false, ...over
});

function session({ hrv = true } = {}) {
    const c = createLiveCalibration();
    setLiveCalibration(c, true, false, ctx());
    c.hrvOn = hrv;
    return c;
}

// Fill the recent window with steady readings, then press.
function feed(c, now, { hr = null, hrv = null } = {}, count = 8) {
    for (let i = count; i >= 0; i--) {
        recordLiveSample(c, { at: now - i * 500, hr, hrv, rmssd: hrv === null ? null : 40, hrvBaseline: hrv === null ? null : 50 });
    }
}

function press(c, now, readings, over = {}) {
    feed(c, now, readings);
    const target = over.target || 'single';
    const base = ctx({ target, ...over });
    return markLiveCalibration(c, {
        ...base,
        now,
        source: over.source || 'screen',
        sample: { at: now, hr: readings.hr ?? null, hrv: readings.hrv ?? null, rmssd: 40, hrvBaseline: 50 },
        hrThreshold: appliedLiveHr(c, base.baseHr, base.minHr, target, base.mode),
        intensity: over.intensity ?? 50,
        ease: over.ease ?? 5,
        hrvEnabled: over.hrvEnabled ?? true,
        hrvCombine: over.hrvCombine || 'agree'
    });
}

describe('live calibration toggle', () => {
    it('is off by default and does not change the thresholds', () => {
        const c = createLiveCalibration();
        assert.equal(c.enabled, false);
        assert.equal(liveCalibrationActive(c, 'endless'), false);
        assert.equal(appliedLiveHr(c, 140, 70, 'single', 'endless'), 140);
        assert.equal(appliedLiveHrv(c, 30, 'endless'), 30);
        assert.match(html, /id="liveCalibrationToggle" type="checkbox"/);
        assert.doesNotMatch(html, /id="liveCalibrationToggle"[^>]*checked/);
    });

    it('leaves the Edged button as the normal edge action, and pause feeds live calibration', () => {
        const start = app.indexOf("document.getElementById('edgedBtn')?.addEventListener('click'");
        assert.ok(start >= 0);
        const press = app.slice(start, start + 900);
        assert.match(press, /markLiveEdge\('edged'\)/);
        assert.match(press, /state\.activeMode === 'calibrate'/);
        assert.match(press, /countManualEdge\(\)/);
        assert.doesNotMatch(press, /pauseSession\(null, 'edged'\)/);
        assert.doesNotMatch(app, /pressEdged\('handy'\)/);
        assert.match(app, /function notePauseForLiveCalibration/);
        assert.match(app, /notePauseForLiveCalibration\(source\)/);
    });

    it('keeps the one-time Calibration mode on its own Edged behavior', () => {
        const c = session();
        assert.equal(liveCalibrationActive(c, 'calibrate'), false);
        assert.equal(liveCalibrationActive(c, 'endless'), true);
        assert.equal(appliedLiveHr(c, 140, 70, 'single', 'calibrate'), 140);
    });

    it('turns session logging on, and leaves logging on when turned off', () => {
        const c = createLiveCalibration();
        const on = setLiveCalibration(c, true, false, ctx());
        assert.equal(on.changed, true);
        assert.equal(on.logging, true);
        assert.equal(on.loggingWasOn, false);
        const already = createLiveCalibration();
        assert.equal(setLiveCalibration(already, true, true, ctx()).loggingWasOn, true);
        const off = setLiveCalibration(c, false, true, ctx());
        assert.equal(off.changed, true);
        assert.equal(off.logging, true);
        assert.equal(c.enabled, false);
        const toggle = app.match(/function toggleLiveCalibration\(on\) \{[\s\S]*?\n\}/)[0];
        assert.match(toggle, /ensureLiveLogging\(\)/);
        assert.doesNotMatch(toggle, /sessionLogOptIn = false/);
        assert.doesNotMatch(toggle, /setSessionLogOptIn\(false\)/);
        assert.match(app, /liveCalibrationToggle'\)\?\.addEventListener\('change'/);
    });
});

describe('live calibration tuning', () => {
    it('lowers only the sensor that moved toward an edge', () => {
        const hrOnly = session();
        const a = press(hrOnly, 100000, { hr: 125, hrv: 1 });
        assert.equal(a.outcome, 'tuned');
        assert.equal(a.hr.status, 'partial');
        assert.ok(a.hr.after < a.hr.before, 'HR threshold lowered');
        assert.equal(a.hrv.after, a.hrv.before);
        assert.equal(hrOnly.hrvDrop, 0);
        assert.equal(appliedLiveHr(hrOnly, 140, 70, 'single', 'endless'), a.hr.after);

        const hrvOnly = session();
        const b = press(hrvOnly, 100000, { hr: 72, hrv: 18 });
        assert.equal(b.outcome, 'tuned');
        assert.equal(b.hrv.status, 'partial');
        assert.equal(b.hr.after, b.hr.before);
        assert.ok(b.hrv.after < b.hrv.before, 'HRV threshold lowered');
        assert.equal(hrvOnly.hrDrop.single, 0);
    });

    it('lowers both when both moved but neither crossed', () => {
        const c = session();
        const e = press(c, 100000, { hr: 125, hrv: 18 });
        assert.equal(e.outcome, 'tuned');
        assert.ok(e.hr.after < e.hr.before);
        assert.ok(e.hrv.after < e.hrv.before);
    });

    it('logs no visible edge and eases intensity when neither moved', () => {
        const c = session();
        const e = press(c, 100000, { hr: 72, hrv: 1 }, { intensity: 50, ease: 5 });
        assert.equal(e.outcome, 'no-visible-edge');
        assert.equal(e.hr.after, e.hr.before);
        assert.equal(e.hrv.after, e.hrv.before);
        assert.equal(e.intensity.before, 50);
        assert.equal(e.intensity.after, 45);
        assert.equal(liveCalibrationDirty(c), false);
        const off = press(session(), 100000, { hr: 72, hrv: 1 }, { intensity: 50, ease: 0 });
        assert.equal(off.intensity.after, 50);
        assert.equal(clampLiveEase(99), 20);
        assert.equal(clampLiveEase('x'), 5);
    });

    it('does not lower a sensor that already reached its threshold', () => {
        const c = session();
        const e = press(c, 100000, { hr: 141, hrv: 1 });
        assert.equal(e.outcome, 'already-reached');
        assert.equal(e.hr.status, 'crossed');
        assert.equal(e.hr.after, e.hr.before);
        assert.equal(liveCalibrationDirty(c), false);
        assert.equal(e.intensity.after, e.intensity.before);
    });

    it('makes smaller adjustments on later presses', () => {
        const c = session();
        const first = press(c, 100000, { hr: 110, hrv: 1 });
        const second = press(c, 110000, { hr: 110, hrv: 1 });
        const third = press(c, 120000, { hr: 110, hrv: 1 });
        const d1 = first.hr.before - first.hr.after;
        const d2 = second.hr.before - second.hr.after;
        const d3 = third.hr.before - third.hr.after;
        assert.ok(d1 > 0);
        assert.ok(d2 < d1, `${d2} < ${d1}`);
        assert.ok(d3 <= d2, `${d3} <= ${d2}`);
        assert.equal(third.press, 3);
    });

    it('ignores a repeated press within two seconds', () => {
        const c = session();
        press(c, 100000, { hr: 125, hrv: 1 });
        const drop = c.hrDrop.single;
        const dup = press(c, 101000, { hr: 125, hrv: 1 });
        assert.equal(dup.outcome, 'duplicate');
        assert.equal(c.hrDrop.single, drop);
    });

    it('tunes heart rate only when HRV is off or unavailable', () => {
        const off = session();
        const a = press(off, 100000, { hr: 125, hrv: 18 }, { hrvEnabled: false });
        assert.equal(a.hrv.status, 'off');
        assert.ok(a.hr.after < a.hr.before);
        assert.equal(off.hrvDrop, 0);

        const missing = session();
        const b = press(missing, 100000, { hr: 72, hrv: null }, { hrvEnabled: true });
        assert.equal(b.hrv.status, 'unavailable');
        assert.equal(b.outcome, 'no-visible-edge');
        assert.equal(missing.hrvDrop, 0);
    });

    it('never lowers the heart-rate ceiling below the minimum gap', () => {
        const c = session();
        for (let i = 0; i < 30; i++) press(c, 100000 + i * 5000, { hr: 86, hrv: 1 });
        assert.ok(appliedLiveHr(c, 140, 70, 'single', 'endless') >= 85);
    });

    it('goes back to the starting thresholds when switched off, keeping them for saving', () => {
        const c = session();
        press(c, 100000, { hr: 125, hrv: 18 });
        assert.ok(liveCalibrationDirty(c));
        setLiveCalibration(c, false, true, ctx());
        assert.equal(appliedLiveHr(c, 140, 70, 'single', 'endless'), 140);
        assert.equal(appliedLiveHrv(c, 30, 'endless'), 30);
        assert.ok(liveCalibrationDirty(c));
    });
});

describe('live calibration saving', () => {
    it('does not save tuned values by itself', () => {
        const c = session();
        let writes = 0;
        press(c, 100000, { hr: 125, hrv: 18 });
        assert.ok(liveCalibrationDirty(c));
        assert.equal(writes, 0);
        const mod = readFileSync(new URL('./live-calibration.js', import.meta.url), 'utf8');
        assert.doesNotMatch(mod, /localStorage|safeSet|persistSettings/);
        // The app writes settings only inside the Save handler.
        const calls = [...app.matchAll(/saveLiveCalibration\(/g)].map((m) => m.index);
        assert.equal(calls.length, 1);
        const saver = app.indexOf('function saveLiveCalibrationValues');
        assert.ok(calls[0] > saver);
        assert.match(app, /liveCalibrationSaveBtn'\)\?\.addEventListener\('click', \(\) => saveLiveCalibrationValues\(\)\)/);
        const end = app.match(/function endLiveCalibrationSession\(\) \{[\s\S]*?\n\}/)[0];
        assert.doesNotMatch(end, /persistSettings|saveLiveCalibration\(/);
    });

    it('saves the tuned values as the next starting values on request', () => {
        const c = session();
        press(c, 100000, { hr: 125, hrv: 18 });
        const hrNow = appliedLiveHr(c, 140, 70, 'single', 'endless');
        const hrvNow = appliedLiveHrv(c, 30, 'endless');
        let written = null;
        const plan = saveLiveCalibration(c, { minHr: 70, maxHr: 140, dualMaxHr: 125, hrvThreshold: 30 }, (p) => { written = p; return true; });
        assert.ok(plan);
        assert.equal(written.maxHr, hrNow);
        assert.equal(written.hrvThresholdPercent, hrvNow);
        assert.equal(written.dualMaxHr, undefined);
        assert.equal(liveCalibrationDirty(c), false);
    });

    it('keeps the tuning when saving fails', () => {
        const c = session();
        press(c, 100000, { hr: 125, hrv: 1 });
        const plan = saveLiveCalibration(c, { minHr: 70, maxHr: 140, dualMaxHr: 125, hrvThreshold: 30 }, () => false);
        assert.equal(plan, null);
        assert.ok(liveCalibrationDirty(c));
    });

    it('discards tuning without touching the starting values', () => {
        const c = session();
        press(c, 100000, { hr: 125, hrv: 18 });
        discardLiveCalibration(c);
        assert.equal(liveCalibrationDirty(c), false);
        assert.equal(appliedLiveHr(c, 140, 70, 'single', 'endless'), 140);
    });

    it('starts the next session from the starting thresholds again', () => {
        const c = session();
        press(c, 100000, { hr: 125, hrv: 18 });
        resetLiveCalibration(c);
        assert.equal(c.enabled, true);
        assert.equal(liveCalibrationDirty(c), false);
        assert.equal(c.presses, 0);
    });
});

describe('live calibration logging and display', () => {
    it('records each press with what the sensors did and what changed', () => {
        const c = session();
        const e = press(c, 100000, { hr: 125, hrv: 1 }, { source: 'handy' });
        const clean = cleanLiveEvent({ ...e, t: 1234, hrStart: 140, hrCurrent: e.hr.after });
        assert.equal(clean.type, 'press');
        assert.equal(clean.source, 'handy');
        assert.equal(clean.outcome, 'tuned');
        assert.equal(clean.hr.status, 'partial');
        assert.equal(clean.hr.after, e.hr.after);
        assert.equal(clean.hrv.status, 'flat');
        assert.match(app, /logLiveCalibration\(event, now\)/);
        assert.match(app, /sessionLog\.calibration\(/);
    });

    it('shows the toggle, starting and current thresholds, and save controls', () => {
        for (const id of ['liveCalibrationPanel', 'liveCalibrationToggle', 'liveCalibrationHrStart', 'liveCalibrationHrNow',
            'liveCalibrationHrvStart', 'liveCalibrationHrvNow', 'liveCalibrationSaveBtn', 'liveCalibrationDiscardBtn', 'liveCalibrationEaseInput']) {
            assert.match(html, new RegExp(`id="${id}"`), id);
        }
    });

    it('defines every live calibration function the app calls', () => {
        for (const name of ['renderLiveCalibration', 'markLiveEdge', 'endLiveCalibrationSession', 'ensureLiveLogging', 'logLiveCalibration', 'recordLiveSampleThrottled']) {
            assert.match(app, new RegExp(`function ${name}\\(`), name);
        }
    });
});

describe('false edges', () => {
    it('leaves thresholds alone once, and raises them on the second', () => {
        const c = createLiveCalibration();
        c.enabled = true;
        syncLiveCalibration(c, { minHr: 70, maxHr: 140, dualMaxHr: 125, hrvThreshold: 30, target: 'single', baseHr: 140 });
        const first = noteFalseEdge(c, 1000);
        assert.equal(first.loosened, false);
        assert.equal(appliedLiveHr(c, 140, 70, 'single', 'endless'), 140);
        const second = noteFalseEdge(c, 2000);
        assert.equal(second.loosened, true);
        assert.equal(appliedLiveHr(c, 140, 70, 'single', 'endless'), 143);
        assert.equal(appliedLiveHrv(c, 30, 'endless'), 33);
        const later = noteFalseEdge(c, 2000 + 180001);
        assert.equal(later.loosened, false);
    });

    it('a lower cap stops the raise, and a zero HRV cap leaves HRV alone', () => {
        const c = createLiveCalibration();
        c.enabled = true;
        syncLiveCalibration(c, { minHr: 70, maxHr: 140, dualMaxHr: 125, hrvThreshold: 30, target: 'single', baseHr: 140 });
        noteFalseEdge(c, 1000, { hrStep: 3, hrvStep: 3, hrCap: 3, hrvCap: 0 });
        const second = noteFalseEdge(c, 2000, { hrStep: 3, hrvStep: 3, hrCap: 3, hrvCap: 0 });
        assert.equal(second.loosened, true);
        assert.equal(appliedLiveHr(c, 140, 70, 'single', 'endless'), 143);
        assert.equal(appliedLiveHrv(c, 30, 'endless'), 30);
        noteFalseEdge(c, 3000, { hrStep: 3, hrvStep: 3, hrCap: 3, hrvCap: 0 });
        const fourth = noteFalseEdge(c, 4000, { hrStep: 3, hrvStep: 3, hrCap: 3, hrvCap: 0 });
        assert.equal(fourth.loosened, true);
        assert.equal(fourth.hrLift, 3);
        assert.equal(appliedLiveHr(c, 140, 70, 'single', 'endless'), 143);
    });
});
