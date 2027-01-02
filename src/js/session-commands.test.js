import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { greenCommand, clearButtonLabel } from './session-commands.js';

describe('green / clear command', () => {
    it('raises intensity only when the session is clear of the line', () => {
        assert.deepEqual(greenCommand({ status: 'RUNNING', hrScore: 0.2, hrvScore: 0.1 }), { action: 'intensity', step: 10 });
    });

    it('raises intensity when a score is only somewhat close', () => {
        assert.equal(greenCommand({ status: 'RUNNING', hrScore: 0.7 }).action, 'intensity');
    });

    it('does not raise intensity when a score is already at the line', () => {
        assert.equal(greenCommand({ status: 'RUNNING', hrScore: 0.9 }).action, 'hold');
    });

    it('lifts a decay line that is the only reason the reading looks near', () => {
        assert.equal(greenCommand({ status: 'RUNNING', hrScore: 0.9, typedHrScore: 0.4, decayed: true }).action, 'undo-decay');
        assert.equal(greenCommand({ status: 'RUNNING', isEdged: true, hrScore: 0.95, typedHrScore: 0.5, decayed: true }).action, 'undo-decay');
        assert.equal(greenCommand({ status: 'RUNNING', isEdged: true, hrScore: 0.95, typedHrScore: 0.9, decayed: true }).action, 'false-edge');
    });

    it('undoes a latched edge instead of raising intensity', () => {
        assert.equal(greenCommand({ status: 'RUNNING', isEdged: true, hrScore: 0.2 }).action, 'false-edge');
    });

    it('resumes a pause, and ignores an idle page', () => {
        assert.equal(greenCommand({ status: 'PAUSED', isEdged: true }).action, 'resume');
        assert.equal(greenCommand({ status: 'IDLE' }).action, 'ignore');
    });

    it('names the action a tap will take', () => {
        assert.equal(clearButtonLabel('intensity'), 'Raise +10%');
        assert.equal(clearButtonLabel('hold'), 'No raise');
        assert.equal(clearButtonLabel('undo-decay'), 'Lift line');
        assert.equal(clearButtonLabel('false-edge'), 'False edge');
        assert.equal(clearButtonLabel('resume'), 'Resume');
        assert.equal(clearButtonLabel('ignore'), 'No session');
        assert.equal(clearButtonLabel('nope'), 'No session');
    });
});
