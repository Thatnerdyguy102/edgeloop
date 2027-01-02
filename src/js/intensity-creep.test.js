import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { creepSettings, creepLimit, nextCreepExtra, playingIntensity, creepFrozen } from './intensity-creep.js';

describe('intensity creep', () => {
    it('stays off and keeps the factory pace unless turned on', () => {
        const off = creepSettings({});
        assert.equal(off.intensityCreep, false);
        assert.equal(off.intensityCreepSeconds, 45);
        assert.equal(off.intensityCreepStep, 2);
        assert.equal(off.intensityCreepCap, 15);
        assert.equal(off.creepStopNear, false);
        assert.equal(off.creepStopPercent, 15);
        assert.equal(creepSettings({ creepStopNear: true, creepStopPercent: 2 }).creepStopPercent, 5);
        assert.equal(creepSettings({ creepStopPercent: 99 }).creepStopPercent, 40);
        assert.equal(creepSettings({ intensityCreep: true, intensityCreepSeconds: 9, intensityCreepStep: 40, intensityCreepCap: 0 }).intensityCreepSeconds, 15);
        assert.equal(creepSettings({ intensityCreepSeconds: 999 }).intensityCreepSeconds, 180);
        assert.equal(creepSettings({ intensityCreepStep: 99 }).intensityCreepStep, 10);
        assert.equal(creepSettings({ intensityCreepCap: 99 }).intensityCreepCap, 40);
    });

    it('adds the step on top of the set intensity and stops at the cap', () => {
        assert.equal(nextCreepExtra(0, { base: 50, step: 2, cap: 15 }), 2);
        assert.equal(nextCreepExtra(14, { base: 50, step: 2, cap: 15 }), 15);
        assert.equal(nextCreepExtra(15, { base: 50, step: 2, cap: 15 }), 15);
        assert.equal(nextCreepExtra(15, { base: 50, step: 2, cap: 5 }), 5);
    });

    it('never pushes the playing intensity past 100', () => {
        assert.equal(creepLimit(95, 15), 5);
        assert.equal(nextCreepExtra(4, { base: 95, step: 2, cap: 15 }), 5);
        assert.equal(playingIntensity(95, 5), 100);
        assert.equal(playingIntensity(50, 8), 58);
    });

    it('freezes new steps near the edge only when that stop is on', () => {
        assert.equal(creepFrozen({ creepStopNear: false, hrScore: 0.99 }), false);
        assert.equal(creepFrozen({ creepStopNear: true, creepStopPercent: 15, hrScore: 0.84 }), false);
        assert.equal(creepFrozen({ creepStopNear: true, creepStopPercent: 15, hrScore: 0.85 }), true);
        assert.equal(creepFrozen({ creepStopNear: true, creepStopPercent: 15, hrvScore: 0.9, hrScore: 0.2 }), true);
    });
});
