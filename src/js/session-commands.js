// What the on-screen Clear button does. Voice and the Handy speed buttons
// are not wired to this yet.
//
//   resume      paused: same path as Resume
//   false-edge  a sensor edge is on: undo it, do not raise intensity
//   intensity   running and not near the line: +10
//   hold        running and near the line, but no edge is latched
//   ignore      idle, or not a session

const NEAR_SCORE = 0.65;

function finite(value) {
    return typeof value === 'number' && Number.isFinite(value);
}

export function greenCommand({ status, isEdged = false, hrScore = 0, hrvScore = 0 } = {}) {
    if (status === 'PAUSED') return { action: 'resume' };
    if (status !== 'RUNNING' && status !== 'RAMPDOWN') return { action: 'ignore' };
    if (isEdged) return { action: 'false-edge' };
    const hr = finite(hrScore) ? hrScore : 0;
    const hrv = finite(hrvScore) ? hrvScore : 0;
    if (hr >= NEAR_SCORE || hrv >= NEAR_SCORE) return { action: 'hold' };
    return { action: 'intensity', step: 10 };
}
