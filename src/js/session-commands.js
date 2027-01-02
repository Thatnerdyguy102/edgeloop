// What the on-screen Clear button does. Voice and the Handy speed buttons
// are not wired to this yet.
//
//   resume      paused: same path as Resume
//   false-edge  a sensor edge is on: undo it, do not raise intensity
//   intensity   running and not near the line: +10
//   hold        running and near the line, but no edge is latched
//   ignore      idle, or not a session

const NEAR_SCORE = 0.85;

function finite(value) {
    return typeof value === 'number' && Number.isFinite(value);
}

export function greenCommand({ status, isEdged = false, hrScore = 0, hrvScore = 0, decayed = false, typedHrScore = null } = {}) {
    if (status === 'PAUSED') return { action: 'resume' };
    if (status !== 'RUNNING' && status !== 'RAMPDOWN') return { action: 'ignore' };
    const hr = finite(hrScore) ? hrScore : 0;
    const hrv = finite(hrvScore) ? hrvScore : 0;
    const typedHr = finite(typedHrScore) ? typedHrScore : hr;
    // A decayed line can look like the edge while the typed line is still far
    // away. Lift that temporary line. Do not loosen the sensor thresholds.
    const decayBlocking = Boolean(decayed) && hr >= NEAR_SCORE && typedHr < NEAR_SCORE;
    if (isEdged) return { action: decayBlocking ? 'undo-decay' : 'false-edge' };
    if (decayBlocking) return { action: 'undo-decay' };
    if (hr >= NEAR_SCORE || hrv >= NEAR_SCORE) return { action: 'hold' };
    return { action: 'intensity', step: 10 };
}

const CLEAR_LABELS = {
    resume: 'Resume',
    'false-edge': 'False edge',
    intensity: 'Raise +10%',
    hold: 'No raise',
    'undo-decay': 'Lift line',
    ignore: 'No session'
};

// The face of the button is the one action a tap will take right now.
export function clearButtonLabel(action) {
    return CLEAR_LABELS[action] || CLEAR_LABELS.ignore;
}

// Every use, for the tooltip. The label is the live one; this is the whole list.
export const CLEAR_BUTTON_TIP = [
    'The words on the button are what a tap does right now.',
    'Clear of the edge: raises intensity by 10 percentage points on the 50% to 150% scale. That is 10 points, not 10% of the current value. Heart rate and HRV both have to sit well below the line.',
    'Near the typed line, with no edge counted yet: does nothing. A decay line that is the only reason it looks near is lifted instead, one decay step each tap.',
    'An edge is already counted: marks a false edge and clears it. Intensity does not go up. Two false edges in a row loosen this session\'s thresholds. An edge that only exists because of decay lifts that decay line instead.',
    'Paused: resumes. A pause counts only if you resume.'
].join('\n');
