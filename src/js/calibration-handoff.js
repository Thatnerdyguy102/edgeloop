// Calibration finds a first line. Live Edge corrects a line that already
// exists. They must not edit the same press. This decides what a press means
// while the climb is still on, and when that climb hands the same session
// to Live Edge.
import { MIN_CEILING_GAP, calibrationReading } from './session-rules.js';

// A pause is "a bit past the edge", so the line sits under the reading.
// An orgasm is further past, so it sits further under. Edged is the reading.
export const CALIBRATION_PAUSE_OFFSET = 4;
export const CALIBRATION_ORGASM_OFFSET = 8;
// One pause holds the climb. The next one locks, so a Handy power button
// can finish without Edged, and one accidental pause cannot.
export const CALIBRATION_PAUSES_TO_LOCK = 2;

// How far under the reading a proportional first line sits. The gap is the
// reading minus the line already in use. Half of a pause gap, a bit more of
// an orgasm gap, never less than 1 and never past the cap.
export function calibrationMissOffset(reading, line, kind) {
    const observed = Number(reading);
    const current = Number(line);
    const gap = Number.isFinite(observed) && Number.isFinite(current) ? Math.max(0, Math.round(observed) - Math.round(current)) : 0;
    const cap = kind === 'orgasm' ? 12 : 8;
    const fraction = kind === 'orgasm' ? 0.6 : 0.5;
    return Math.max(1, Math.min(cap, Math.round(gap * fraction) || 1));
}

function restingFloor(minHr) {
    const min = Number.isFinite(Number(minHr)) ? Math.round(Number(minHr)) : 70;
    return min + MIN_CEILING_GAP;
}

function underReading(reading, offset, floor) {
    return calibrationReading(Math.max(floor, reading - offset));
}

// action: 'edge' | 'pause' | 'orgasm'
// hr is the reading the button should judge. Edged and Pause use the heart
// rate right now. Finished me uses the higher of now and the peak.
export function calibrationHandoffDecision({
    action,
    hr,
    minHr,
    pauseCount = 0,
    provisionalHr = null,
    proportional = false,
    line = null
} = {}) {
    const reading = calibrationReading(hr);
    const floor = restingFloor(minHr);
    const threshold = Number.isFinite(Number(line)) ? Number(line) : reading;
    if (action === 'edge') {
        if (reading === null) return { effect: 'reject', reason: 'no-reading' };
        if (reading < floor) return { effect: 'reject', reason: 'too-close' };
        return { effect: 'lock', hr: reading, reason: 'edge', countEdge: true, settle: false };
    }
    if (action === 'orgasm') {
        if (reading === null) return { effect: 'reject', reason: 'no-reading' };
        if (reading < floor) return { effect: 'reject', reason: 'too-close' };
        const offset = proportional ? calibrationMissOffset(reading, threshold, 'orgasm') : CALIBRATION_ORGASM_OFFSET;
        const locked = underReading(reading, offset, floor);
        if (locked === null) return { effect: 'reject', reason: 'no-reading' };
        return { effect: 'lock', hr: locked, reason: 'orgasm', countEdge: false, settle: true };
    }
    if (action === 'pause') {
        if (reading === null) return { effect: 'ignore', reason: 'no-reading' };
        if (reading < floor) return { effect: 'ignore', reason: 'too-close' };
        const offset = proportional ? calibrationMissOffset(reading, threshold, 'pause') : CALIBRATION_PAUSE_OFFSET;
        const adjusted = underReading(reading, offset, floor);
        if (adjusted === null) return { effect: 'ignore', reason: 'no-reading' };
        const nextCount = Math.max(0, Math.round(Number(pauseCount) || 0)) + 1;
        const prior = calibrationReading(provisionalHr);
        const locked = prior === null ? adjusted : Math.min(prior, adjusted);
        if (nextCount >= CALIBRATION_PAUSES_TO_LOCK) {
            return { effect: 'lock', hr: locked, reason: 'pause', countEdge: true, settle: false, pauseCount: nextCount };
        }
        return { effect: 'hold', hr: adjusted, reason: 'pause', pauseCount: nextCount };
    }
    return { effect: 'ignore', reason: 'unknown' };
}

export function calibrationHandoffMessage(decision, { asDual = false, savedAsPrimary = false } = {}) {
    if (!decision || decision.effect === 'ignore' || decision.effect === 'reject') {
        if (decision && decision.reason === 'no-reading') {
            return 'That needs a heart-rate reading between 40 and 220 before it can set a line.';
        }
        return 'Heart rate is still too close to resting to set a line. Keep going, then pause or tap Edged.';
    }
    const which = asDual ? 'dual max' : 'single max';
    const moved = savedAsPrimary ? ' The secondary was off, so this saved the single max.' : '';
    if (decision.effect === 'hold') {
        return `Pause read as a bit past the edge. Holding this climb at ${decision.hr}. Resume, then pause once more to keep it and switch this session to Live Edge. Or tap Edged to lock the exact heart rate. The on-screen pause button ends the session while you are stopped.`;
    }
    if (decision.reason === 'edge') {
        return `Edge locked at ${decision.hr} as the ${which}. This session is on Live Edge now.${moved}`;
    }
    if (decision.reason === 'pause') {
        return `Pause locked the line at ${decision.hr} as the ${which}, under the heart rate you paused at. This session is on Live Edge now.${moved}`;
    }
    return `That was past the edge. The line is ${decision.hr} as the ${which}, under the orgasm. The toys ease down, then this session continues on Live Edge.${moved}`;
}
