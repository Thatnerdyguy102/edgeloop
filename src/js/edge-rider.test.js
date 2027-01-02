import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { edgeRiderFrame } from './edge-rider.js';
import { SETTING_DEFAULTS } from './state.js';

describe('edge rider', () => {
    it('pushes harder far under the line than close to it', () => {
        const far = edgeRiderFrame({ sensor: 0.3 });
        const near = edgeRiderFrame({ sensor: 0.9 });
        assert.ok(far.primary > near.primary, `${far.primary} should beat ${near.primary}`);
        assert.ok(far.primary <= 88);
        assert.ok(near.primary >= 12);
        assert.ok(far.strokeMax - far.strokeMin >= 55);
    });

    it('holds on the line instead of crawling or stopping', () => {
        const held = edgeRiderFrame({ sensor: 1, overBpm: 0 });
        assert.ok(held.primary > 10, `parked at ${held.primary}`);
        assert.ok(held.primary < 60, `sat at ${held.primary}`);
        assert.ok(held.secondary > 10);
        assert.ok(held.strokeMax - held.strokeMin >= 55);
    });

    it('eases and shortens once the pulse is over the line', () => {
        const held = edgeRiderFrame({ sensor: 1, overBpm: 0 });
        const over = edgeRiderFrame({ sensor: 1, overBpm: 6 });
        assert.ok(over.primary < held.primary, `${over.primary} did not ease under ${held.primary}`);
        assert.ok(over.primary >= 12);
        assert.ok(over.strokeMax < held.strokeMax);
    });

    it('cuts a fast climb and only adds a capped push while stuck well under', () => {
        const calm = edgeRiderFrame({ sensor: 0.7, hrRate: 0 });
        const rising = edgeRiderFrame({ sensor: 0.7, hrRate: 0.1 });
        assert.ok(rising.primary < calm.primary, 'a fast climb should ease');
        const stuck = edgeRiderFrame({ sensor: 0.4, underSeconds: 0 });
        const longer = edgeRiderFrame({ sensor: 0.4, underSeconds: 20 });
        const capped = edgeRiderFrame({ sensor: 0.4, underSeconds: 200 });
        assert.ok(longer.primary > stuck.primary);
        assert.ok(capped.primary - stuck.primary <= 12, `integral added ${capped.primary - stuck.primary}`);
        const close = edgeRiderFrame({ sensor: 0.9, underSeconds: 40 });
        const closeStill = edgeRiderFrame({ sensor: 0.9, underSeconds: 0 });
        assert.equal(close.primary, closeStill.primary, 'the push does not wind up near the line');
    });

    it('uses an early HRV brake and does not treat a quiet reading as one', () => {
        const plain = edgeRiderFrame({ sensor: 0.7, hrvScore: 0 });
        const early = edgeRiderFrame({ sensor: 0.7, hrvScore: 0.95 });
        assert.ok(early.primary < plain.primary);
    });

    it('a push cap of 0 adds nothing, and a lower hold is slower at the same pulse', () => {
        const stuck = edgeRiderFrame({ sensor: 0.4, underSeconds: 0, pushCap: 0 });
        const longer = edgeRiderFrame({ sensor: 0.4, underSeconds: 20, pushCap: 0 });
        assert.equal(longer.primary, stuck.primary);
        const usual = edgeRiderFrame({ sensor: 0.9, setpoint: 0.96 });
        const lower = edgeRiderFrame({ sensor: 0.9, setpoint: 0.9 });
        assert.ok(lower.primary < usual.primary, `${lower.primary} should be slower than ${usual.primary}`);
    });
});

describe('factory defaults for the new toggles', () => {
    it('leaves the spike brake on and the optional extras off', () => {
        assert.equal(SETTING_DEFAULTS.spikeBrake, true);
        assert.equal(SETTING_DEFAULTS.spikeBrakeNearPercent, 50);
        assert.equal(SETTING_DEFAULTS.spikeBrakeHorizon, 12);
        assert.equal(SETTING_DEFAULTS.spikeBrakeFloorPercent, 40);
        assert.equal(SETTING_DEFAULTS.edgeRiderHoldPercent, 96);
        assert.equal(SETTING_DEFAULTS.edgeRiderPushCap, 12);
        assert.equal(SETTING_DEFAULTS.resumeCrawl, true);
        assert.equal(SETTING_DEFAULTS.resumeCrawlSeconds, 5);
        assert.equal(SETTING_DEFAULTS.falseEdgeLoosen, true);
        assert.equal(SETTING_DEFAULTS.hrvBaselineDrift, true);
        assert.equal(SETTING_DEFAULTS.hrvDriftMinutes, 3);
        assert.equal(SETTING_DEFAULTS.creepStopNear, false);
        assert.equal(SETTING_DEFAULTS.creepStopPercent, 15);
        assert.equal(SETTING_DEFAULTS.intensityCreep, false);
        assert.equal(SETTING_DEFAULTS.proportionalCalibration, false);
        assert.equal(SETTING_DEFAULTS.hrvEnabled, false);
        assert.equal(SETTING_DEFAULTS.adaptiveDecay, true);
    });
});
