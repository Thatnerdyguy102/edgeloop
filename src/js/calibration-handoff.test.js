import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    calibrationHandoffDecision,
    calibrationHandoffMessage,
    CALIBRATION_PAUSE_OFFSET,
    CALIBRATION_ORGASM_OFFSET
} from './calibration-handoff.js';
import { MIN_CEILING_GAP } from './session-rules.js';

const minHr = 70;
const floor = minHr + MIN_CEILING_GAP;

describe('calibration hands off without fighting Live Edge', () => {
    it('locks Edged at the exact heart rate', () => {
        const decision = calibrationHandoffDecision({ action: 'edge', hr: 128.4, minHr });
        assert.deepEqual(decision, { effect: 'lock', hr: 128, reason: 'edge', countEdge: true, settle: false });
    });

    it('refuses an edge that is still inside the resting gap', () => {
        const decision = calibrationHandoffDecision({ action: 'edge', hr: floor - 1, minHr });
        assert.equal(decision.effect, 'reject');
        assert.equal(decision.reason, 'too-close');
    });

    it('a first risen pause holds under the reading and does not lock', () => {
        const decision = calibrationHandoffDecision({ action: 'pause', hr: 140, minHr, pauseCount: 0 });
        assert.equal(decision.effect, 'hold');
        assert.equal(decision.hr, 140 - CALIBRATION_PAUSE_OFFSET);
        assert.equal(decision.pauseCount, 1);
    });

    it('a calm pause is only a pause', () => {
        const decision = calibrationHandoffDecision({ action: 'pause', hr: minHr + 5, minHr });
        assert.equal(decision.effect, 'ignore');
        assert.equal(decision.reason, 'too-close');
    });

    it('the second pause locks the lower line', () => {
        const decision = calibrationHandoffDecision({
            action: 'pause', hr: 130, minHr, pauseCount: 1, provisionalHr: 136
        });
        assert.equal(decision.effect, 'lock');
        assert.equal(decision.reason, 'pause');
        assert.equal(decision.hr, 130 - CALIBRATION_PAUSE_OFFSET);
        assert.equal(decision.settle, false);
    });

    it('a second pause cannot raise the line the first pause already held', () => {
        const decision = calibrationHandoffDecision({
            action: 'pause', hr: 150, minHr, pauseCount: 1, provisionalHr: 120
        });
        assert.equal(decision.hr, 120);
    });

    it('a pause can sit on the floor when the reading has no room under it', () => {
        const decision = calibrationHandoffDecision({ action: 'pause', hr: floor, minHr });
        assert.equal(decision.effect, 'hold');
        assert.equal(decision.hr, floor);
    });

    it('Finished me locks further under the orgasm and eases down', () => {
        const decision = calibrationHandoffDecision({ action: 'orgasm', hr: 150, minHr });
        assert.equal(decision.effect, 'lock');
        assert.equal(decision.hr, 150 - CALIBRATION_ORGASM_OFFSET);
        assert.equal(decision.countEdge, false);
        assert.equal(decision.settle, true);
    });

    it('refuses a reading the app would not store', () => {
        assert.equal(calibrationHandoffDecision({ action: 'edge', hr: 20, minHr }).reason, 'no-reading');
        assert.equal(calibrationHandoffDecision({ action: 'pause', hr: null, minHr }).effect, 'ignore');
    });

    it('says what the press did', () => {
        const hold = calibrationHandoffDecision({ action: 'pause', hr: 140, minHr });
        assert.match(calibrationHandoffMessage(hold), /Holding this climb at 136/);
        const locked = calibrationHandoffDecision({ action: 'edge', hr: 128, minHr });
        assert.match(calibrationHandoffMessage(locked, { asDual: true }), /dual max/);
        assert.match(calibrationHandoffMessage(locked, { savedAsPrimary: true }), /secondary was off/);
        assert.match(calibrationHandoffMessage({ effect: 'reject', reason: 'too-close' }), /too close to resting/);
    });
});

describe('the session wires the handoff', () => {
    const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');

    it('a calibration pause is not also a Live Edge tune', () => {
        assert.match(app, /function noteSessionPause/);
        assert.match(app, /if \(state\.activeMode === 'calibrate'\) noteCalibrationPause\(source\)/);
        assert.match(app, /else notePauseForLiveCalibration\(source\)/);
    });

    it('Edged, Pause, and Finished me all ask the handoff, and the lock does not end the session', () => {
        assert.match(app, /action: 'edge'/);
        assert.match(app, /action: 'pause'/);
        assert.match(app, /action: 'orgasm'/);
        assert.match(app, /finishHr\(\)/);
        assert.match(app, /liveCalibrationHr\(\)/);
        const save = app.match(/function commitCalibrationReading[\s\S]*?function markCalibrationEdge/);
        assert.ok(save, 'calibration lock left the page');
        assert.equal(save[0].includes('confirm('), false);
        assert.equal(save[0].includes('endsSession: true'), false);
        assert.match(save[0], /setLiveCalibration\(liveCalibration, true/);
        assert.match(save[0], /ensureLiveLogging\(\)/);
        assert.match(save[0], /resumeEdgePainted/);
        assert.match(save[0], /beginSettle\(\{ endsSession: false/);
        assert.match(app, /hands this session here\.'\s*\+/);
        assert.match(app, /!isUncappedClimb\(\) && climaxK > 0/);
    });

    it('the open climb is capped once a pause is holding, and the timer cannot end it', () => {
        assert.match(app, /calibrationHeld:/);
        assert.match(app, /activeMode !== 'survival' && state\.activeMode !== 'calibrate'/);
        assert.match(app, /state\.activeMode === 'survival' \|\| state\.activeMode === 'calibrate'/);
    });
});
