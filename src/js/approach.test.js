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

    it('a longer look-ahead eases a climb the usual 12 seconds would ignore', () => {
        const usual = approachMultiplier({ hrScore: 0.55, hrRate: 0.02 });
        const longer = approachMultiplier({ hrScore: 0.55, hrRate: 0.02, horizonS: 30 });
        assert.equal(usual, 1);
        assert.ok(longer < 1, String(longer));
        assert.ok(longer >= 0.4, String(longer));
    });

    it('a higher floor eases less than the usual 40 percent', () => {
        const usual = approachMultiplier({ hrScore: 0.85, hrRate: 0.05, floor: 0.4 });
        const higher = approachMultiplier({ hrScore: 0.85, hrRate: 0.05, floor: 0.8 });
        assert.ok(higher > usual, `${higher} should ease less than ${usual}`);
        assert.ok(higher < 1);
    });
});
