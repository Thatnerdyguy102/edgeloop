import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { approachMultiplier } from './approach.js';

describe('approach multiplier', () => {
    it('leaves a calm or already-edged session alone', () => {
        assert.equal(approachMultiplier({ hrScore: 0.2, hrRate: 0.1 }), 1);
        assert.equal(approachMultiplier({ hrScore: 0.8, hrRate: 0.001 }), 1);
        assert.equal(approachMultiplier({ hrScore: 0.9, hrRate: 0.2, atEdge: true }), 1);
    });

    it('eases off when the line is close and the score is still rising', () => {
        const ease = approachMultiplier({ hrScore: 0.85, hrRate: 0.05 });
        assert.ok(ease < 1, String(ease));
        assert.ok(ease >= 0.4, String(ease));
    });

    it('uses whichever of HR or HRV is closing faster', () => {
        const fromHrv = approachMultiplier({ hrScore: 0.2, hrvScore: 0.9, hrvRate: 0.08 });
        assert.ok(fromHrv < 1, String(fromHrv));
    });
});
