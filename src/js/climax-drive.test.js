import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    FORCE_CANCEL_MS,
    sanitizeClimaxDrive,
    climaxDriveDiffers,
    policyFor,
    pushRelease
} from './climax-drive.js';

describe('climax drive', () => {
    it('ships the rising wave and a short stroke at the base', () => {
        const d = sanitizeClimaxDrive(null);
        assert.equal(d.forceSpeed, 'wave');
        assert.equal(d.forceStroke, 'short-base');
        assert.equal(d.climaxCustom, false);
        assert.equal(d.climaxExit, 'ease');
        assert.equal(d.cameEarlyMirrors, false);
    });

    it('drops a word it does not know', () => {
        const d = sanitizeClimaxDrive({ forceSpeed: 'slam', forceStroke: 'sideways', climaxExit: 'fly' });
        assert.equal(d.forceSpeed, 'wave');
        assert.equal(d.forceStroke, 'short-base');
        assert.equal(d.climaxExit, 'ease');
    });

    it('uses the force setup for the climax until a custom one differs', () => {
        const shared = sanitizeClimaxDrive({ forceSpeed: 'full', forceStroke: 'full' });
        assert.equal(climaxDriveDiffers(shared), false);
        assert.deepEqual(policyFor(shared, 'climax'), {
            speed: 'full', stroke: 'full', speedPercent: null, strokeMin: null, strokeMax: null
        });
        const split = sanitizeClimaxDrive({
            forceSpeed: 'wave',
            forceStroke: 'short-base',
            climaxCustom: true,
            climaxSpeed: 'full',
            climaxStroke: 'short-head'
        });
        assert.equal(climaxDriveDiffers(split), true);
        assert.deepEqual(policyFor(split, 'push'), {
            speed: 'wave', stroke: 'short-base', speedPercent: null, strokeMin: null, strokeMax: null
        });
        assert.deepEqual(policyFor(split, 'climax'), {
            speed: 'full', stroke: 'short-head', speedPercent: null, strokeMin: null, strokeMax: null
        });
    });

    it('a moment on Force is a cancel, and a held shared setup counts', () => {
        const shared = sanitizeClimaxDrive({});
        assert.deepEqual(pushRelease(shared, FORCE_CANCEL_MS - 1), { count: false, exit: 'drop' });
        assert.deepEqual(pushRelease(shared, FORCE_CANCEL_MS), { count: true, exit: 'ease' });
        const drop = sanitizeClimaxDrive({ climaxExit: 'drop' });
        assert.deepEqual(pushRelease(drop, 10000), { count: true, exit: 'drop' });
    });

    it('a different climax setup does not count when Force is turned off', () => {
        const split = sanitizeClimaxDrive({
            climaxCustom: true,
            forceSpeed: 'wave',
            climaxSpeed: 'full'
        });
        assert.deepEqual(pushRelease(split, 60000), { count: false, exit: 'drop' });
    });

    it('advanced numbers replace the lists, and a shared climax copies them', () => {
        const force = sanitizeClimaxDrive({
            forceAdvanced: true,
            forceSpeedPercent: 80,
            forceStrokeMin: 10,
            forceStrokeMax: 40
        });
        assert.deepEqual(policyFor(force, 'push'), {
            speed: 'custom', stroke: 'custom', speedPercent: 80, strokeMin: 10, strokeMax: 40
        });
        assert.deepEqual(policyFor(force, 'climax'), policyFor(force, 'push'));
        assert.equal(climaxDriveDiffers(force), false);
        const split = sanitizeClimaxDrive({
            forceAdvanced: true,
            forceSpeedPercent: 80,
            forceStrokeMin: 10,
            forceStrokeMax: 40,
            climaxCustom: true,
            climaxAdvanced: true,
            climaxSpeedPercent: 100,
            climaxStrokeMin: 0,
            climaxStrokeMax: 100
        });
        assert.equal(climaxDriveDiffers(split), true);
        assert.equal(policyFor(split, 'climax').speedPercent, 100);
        assert.equal(policyFor(split, 'climax').strokeMax, 100);
    });

    it('keeps a custom stroke window at least 10 wide and inside 0 to 100', () => {
        const d = sanitizeClimaxDrive({ forceAdvanced: true, forceStrokeMin: 90, forceStrokeMax: 92 });
        assert.equal(d.forceStrokeMax - d.forceStrokeMin, 10);
        assert.ok(d.forceStrokeMin >= 0 && d.forceStrokeMax <= 100);
        const flipped = sanitizeClimaxDrive({ forceStrokeMin: 70, forceStrokeMax: 20 });
        assert.equal(flipped.forceStrokeMin, 20);
        assert.equal(flipped.forceStrokeMax, 70);
    });
});
