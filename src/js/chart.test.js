import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { computeChartScale, shouldDrawPullbackLine, hrvGuideLevels, HRV_TRACE, CHART_SAMPLES } from './chart.js';

describe('computeChartScale', () => {
    it('places resting near 15% and max near 85% of the graph', () => {
        const scale = computeChartScale(60, 90);
        const span = scale.hi - scale.lo;
        assert.ok(Math.abs((60 - scale.lo) / span - 0.15) < 0.01);
        assert.ok(Math.abs((90 - scale.lo) / span - 0.85) < 0.01);
    });

    it('extends the top so a Climax HR above 180 stays on the chart', () => {
        const scale = computeChartScale(70, 195);
        assert.ok(scale.hi >= 195, 'ceiling guide line must sit inside the scale');
        assert.ok(scale.lo < 70);
    });

    it('extends the top for an overshoot trigger above the typed climax', () => {
        const scale = computeChartScale(70, 140, 210);
        assert.ok(scale.hi >= 210 + 5);
    });

    it('extends the bottom for a very low resting HR', () => {
        const scale = computeChartScale(40, 140);
        assert.ok(scale.lo < 40);
        assert.ok(scale.hi > 140);
    });

    it('tolerates non-finite limits', () => {
        assert.deepEqual(computeChartScale(NaN, undefined), { lo: 50, hi: 180 });
    });

    it('keeps the 60-sample history window', () => {
        assert.equal(CHART_SAMPLES, 60);
    });
});

describe('shouldDrawPullbackLine', () => {
    it('draws the line whenever the pullback mark is not the ceiling', () => {
        // 95% of a 140 ceiling: the HOLD TO badge shows 133, so the chart
        // must show where that is.
        assert.equal(shouldDrawPullbackLine(133, 140), true);
        // A mark sent by a host that allows overshoot is still drawn.
        assert.equal(shouldDrawPullbackLine(147, 140), true);
    });

    it('draws nothing at 100%, where the mark IS the ceiling line', () => {
        assert.equal(shouldDrawPullbackLine(140, 140), false);
    });

    it('draws nothing without a usable mark', () => {
        // A remote page that has not been told the host's mark yet must not
        // invent one.
        assert.equal(shouldDrawPullbackLine(undefined, 140), false);
        assert.equal(shouldDrawPullbackLine(NaN, 140), false);
        assert.equal(shouldDrawPullbackLine(null, 140), false);
        assert.equal(shouldDrawPullbackLine(133, undefined), true);
    });
});

describe('hrvGuideLevels', () => {
    it('puts the edge under the average when HRV is expected to drop', () => {
        const guide = hrvGuideLevels(40, 60, 'drop');
        assert.equal(guide.baseline, 40);
        assert.equal(guide.edge, 16);
    });

    it('puts the edge above the average when HRV is expected to rise', () => {
        const guide = hrvGuideLevels(40, 25, 'rise');
        assert.equal(guide.edge, 50);
    });

    it('draws nothing until there is an average', () => {
        assert.equal(hrvGuideLevels(0, 60), null);
        assert.equal(hrvGuideLevels(null, 60), null);
    });

    it('paints HRV purple and its average as dots, not the teal resting dash', () => {
        assert.equal(HRV_TRACE, '#e879f9');
        const src = readFileSync(new URL('./chart.js', import.meta.url), 'utf8');
        assert.match(src, /setLineDash\(\[1,\s*3\]\)/);
        assert.match(src, /strokeStyle = '#14b8a6'/);
        assert.doesNotMatch(src, /HRV_TRACE = '#14b8a6'/);
        assert.doesNotMatch(src, /HRV_TRACE = '#2dd4bf'/);
    });
});
