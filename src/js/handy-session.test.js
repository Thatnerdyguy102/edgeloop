import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    createHandySession, beginHandySession, endHandySession, currentIntensity, intensityChanged,
    strokeChanged, adoptDeviceRange, mapStrokeToSessionRange, currentStroke, setStartingStroke,
    intensityForDeviceSpeed, intensityForPlaybackRate, setSessionIntensity, savedStartingValues,
    markSaved, parseSlideRead, parseVelocityRead, setStartingIntensity, parseModeRead, parseHampState
} from './handy-session.js';
import { calculateEngineOutputs } from './engine.js';

function fresh(intensity = 50, stroke = { min: 0, max: 100 }) {
    const s = createHandySession();
    beginHandySession(s, { intensity, stroke });
    return s;
}

describe('Handy session stroke range limits', () => {
    it('adopts the min and max the device reports as the session range limits', () => {
        const s = fresh();
        // Full stroke sent as 5-95 (margin 5). Buttons move it to 20-70.
        const next = adoptDeviceRange(s, { min: 20, max: 70 }, { min: 5, max: 95 });
        assert.deepEqual(next, { min: 15, max: 75 });
        assert.equal(strokeChanged(s), true);
        assert.deepEqual(s.startStroke, { min: 0, max: 100 });
    });

    it('allows the buttons to widen the range past the saved starting range', () => {
        const s = fresh(50, { min: 20, max: 80 });
        const next = adoptDeviceRange(s, { min: 10, max: 90 }, { min: 20, max: 80 });
        assert.deepEqual(next, { min: 10, max: 90 });
        const mapped = mapStrokeToSessionRange({ min: 20, max: 80 }, { min: 20, max: 80 }, next);
        assert.deepEqual(mapped, { min: 10, max: 90 });
    });

    it('keeps the range inside 0-100 and at least 10 wide', () => {
        const s = fresh();
        adoptDeviceRange(s, { min: 0, max: 100 }, { min: 5, max: 95 });
        assert.deepEqual(currentStroke(s), { min: 0, max: 100 });
        const t = fresh(50, { min: 40, max: 60 });
        const narrowed = adoptDeviceRange(t, { min: 48, max: 52 }, { min: 40, max: 60 });
        assert.ok(narrowed.max - narrowed.min >= 10);
        assert.ok(narrowed.min >= 0 && narrowed.max <= 100);
    });

    it('moves the limits by the change even when the running stroke was partial', () => {
        const s = fresh(50, { min: 20, max: 80 });
        // Pattern was sending 30-70. Buttons shift it up by 5.
        const next = adoptDeviceRange(s, { min: 35, max: 75 }, { min: 30, max: 70 });
        assert.deepEqual(next, { min: 25, max: 85 });
    });

    it('places EdgeLoop strokes inside the session range, keeping their shape', () => {
        const saved = { min: 0, max: 100 };
        const session = { min: 20, max: 60 };
        assert.deepEqual(mapStrokeToSessionRange({ min: 0, max: 100 }, saved, session), { min: 20, max: 60 });
        assert.deepEqual(mapStrokeToSessionRange({ min: 0, max: 50 }, saved, session), { min: 20, max: 40 });
    });

    it('leaves the stroke alone when the session range is the saved range', () => {
        const s = fresh();
        assert.equal(strokeChanged(s), false);
        assert.deepEqual(mapStrokeToSessionRange({ min: 12, max: 66 }, { min: 0, max: 100 }, currentStroke(s)), { min: 12, max: 66 });
    });
});

describe('Handy session speed as intensity', () => {
    const running = {
        hr: 135, minHr: 70, maxHr: 140, activeMode: 'classic', sessionStatus: 'RUNNING',
        sessionSeconds: 600, warmupMinutes: 0
    };
    const speedAt = (intensity) => calculateEngineOutputs({ ...running, intensityValue: intensity }).primaryPercent;

    it('maps a faster device speed to a 10 point intensity increase', () => {
        const mapped = intensityForDeviceSpeed({ lastSent: 20, device: 80, current: 50 });
        assert.equal(mapped.intensity, 60);
        const small = intensityForDeviceSpeed({ lastSent: 70, device: 74, current: 12 });
        assert.equal(small.intensity, 22);
    });

    it('maps a slower device speed to a 10 point intensity decrease', () => {
        const mapped = intensityForDeviceSpeed({ lastSent: 80, device: 15, current: 50 });
        assert.equal(mapped.intensity, 40);
        const floor = intensityForDeviceSpeed({ lastSent: 30, device: 5, current: 4 });
        assert.equal(floor.intensity, 0);
    });

    it('maps a beat-sync playback rate change and ignores rate 1', () => {
        assert.equal(intensityForPlaybackRate({ rate: 1, current: 50 }), null);
        assert.equal(intensityForPlaybackRate({ rate: 1.2, current: 50 }).intensity, 60);
        assert.equal(intensityForPlaybackRate({ rate: 0.8, current: 50 }).intensity, 40);
    });
});

describe('starting vs current, and saving', () => {
    it('does not change the starting values when buttons change the session', () => {
        const s = fresh(50);
        setSessionIntensity(s, 65);
        adoptDeviceRange(s, { min: 20, max: 70 }, { min: 5, max: 95 });
        assert.equal(s.startIntensity, 50);
        assert.equal(currentIntensity(s), 65);
        assert.deepEqual(s.startStroke, { min: 0, max: 100 });
        assert.equal(intensityChanged(s), true);
    });

    it('a new session drops unsaved adjustments', () => {
        const s = fresh(50);
        setSessionIntensity(s, 65);
        adoptDeviceRange(s, { min: 20, max: 70 }, { min: 5, max: 95 });
        endHandySession(s);
        assert.equal(currentIntensity(s), 65, 'still visible after the session for saving');
        beginHandySession(s, { intensity: 50, stroke: { min: 0, max: 100 } });
        assert.equal(currentIntensity(s), 50);
        assert.equal(strokeChanged(s), false);
    });

    it('saving on request returns the current values and makes them the start', () => {
        const s = fresh(50);
        setSessionIntensity(s, 65);
        adoptDeviceRange(s, { min: 20, max: 70 }, { min: 5, max: 95 });
        const vals = savedStartingValues(s);
        assert.equal(vals.intensity, 65);
        assert.deepEqual(vals.stroke, { min: 15, max: 75 });
        markSaved(s, { strokeSaved: true });
        assert.equal(s.startIntensity, 65);
        assert.equal(intensityChanged(s), false);
        assert.equal(strokeChanged(s), false);
        assert.deepEqual(s.startStroke, { min: 15, max: 75 });
    });

    it('moving the slider or editing the setup range sets a new start', () => {
        const s = fresh(50);
        setSessionIntensity(s, 65);
        setStartingIntensity(s, 40);
        assert.equal(s.startIntensity, 40);
        adoptDeviceRange(s, { min: 20, max: 70 }, { min: 5, max: 95 });
        setStartingStroke(s, { min: 10, max: 90 });
        assert.deepEqual(s.startStroke, { min: 10, max: 90 });
        assert.equal(strokeChanged(s), false);
    });

    it('parses read-backs and modes', () => {
        assert.deepEqual(parseSlideRead({ min: 10, max: 90 }), { min: 10, max: 90 });
        assert.equal(parseVelocityRead({ velocity: 42 }), 42);
        assert.equal(parseModeRead({ result: { mode: 9, mode_session_id: 3 } }), 9);
        assert.equal(parseModeRead({ result: 0, mode: 0 }), 0);
        assert.equal(parseModeRead({ error: { code: 1 } }), null);
        assert.equal(parseHampState({ result: 0, state: 1 }), 1);
        assert.equal(parseHampState({ result: 0, state: 2 }), 2);
    });
});
