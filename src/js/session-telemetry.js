// A session log: what the session did, so a later look can tune it.
// Pure. The file it builds is an allowlist. A connection key, a device
// token, a video address, or a script file name cannot ride along, even
// when a caller hands one in.

import { cleanLiveEvent, MAX_LIVE_EVENTS } from './live-calibration.js';

export const TELEMETRY_VERSION = 3;
export const SERIES_INTERVAL_MS = 1000;
export const MAX_SERIES = 4 * 60 * 60;
export const MAX_EVENTS = 500;

const SETTING_KEYS = Object.freeze([
    'minHr', 'maxHr', 'dualMaxHr',
    'durationMode', 'durationFixedMinutes', 'durationMinMinutes', 'durationMaxMinutes',
    'endgameType', 'gammaCurve', 'warmupMinutes', 'warmupEnabled', 'orgasmSettleSeconds',
    'edgeStrokeDepth', 'cadenceBreathing', 'milkingWave',
    'handyHwMin', 'handyHwMax', 'handyEndMargin', 'handyConnection', 'proportionalCalibration', 'spikeBrake',
    'spikeBrakeNearPercent', 'spikeBrakeHorizon', 'spikeBrakeFloorPercent',
    'edgeRiderHoldPercent', 'edgeRiderPushCap',
    'resumeCrawl', 'resumeCrawlSeconds',
    'falseEdgeLoosen', 'falseEdgeWindowMinutes', 'falseEdgeStep', 'falseEdgeHrCap', 'falseEdgeHrvCap',
    'stallGuard', 'stallGuardSeconds', 'stallPauseSeconds', 'ceilingBehaviour', 'crawlPercent', 'edgeHoldPercent',
    'trainHoldSeconds', 'trainEdges', 'calibrationPrimaryHr',
    'hrStaleSeconds', 'hrAutoResume',
    'speedSlowest', 'speedFastest',
    'scriptStrokeModel', 'scriptReactBpm', 'scriptFloorPercent', 'scriptApproach',
    'scriptEdgeAction', 'scriptRejoinSeconds', 'scriptMaxSpeed', 'scriptInvert',
    'scriptSecondChannel', 'scriptVideoEnd', 'scriptContinueAfterVideo', 'scriptClimaxRampSeconds', 'scriptClimaxSeconds', 'scriptClimaxEaseSeconds', 'playerHudPin',
    'vacuglideRole', 'vacuglideMaxCap', 'vacuglideValvePulseMs',
    'adaptiveDecay', 'decayEdgeCount', 'decayBpm', 'decayFloor',
    'voiceEnabled', 'micEnabled', 'micSensitivityThreshold', 'micBoostMaxBpm',
    'hrvBaselineDrift', 'hrvDriftMinutes'
]);

const ROLES = Object.freeze(['primary', 'secondary', 'off']);

// Why a pause happened. Banner sources that are not already one of these
// words are mapped in pauseReasonFromSource. Anything else is dropped, so a
// device name or a connection key cannot land in the file.
export const PAUSE_REASONS = Object.freeze([
    'button', 'player', 'remote',
    'hr-signal', 'hr-link',
    'handy', 'handy-stop',
    'vacuglide', 'intiface', 'tcode',
    'video', 'beat-sync', 'edged', 'power',
    'device'
]);

const PAUSE_SOURCE = Object.freeze({
    hrSignal: 'hr-signal',
    vacuglideStop: 'vacuglide',
    vacuglideLink: 'vacuglide',
    vacuglidePaused: 'vacuglide',
    'video-stall': 'video'
});
const MAC = /(?:[0-9a-f]{2}:){5}[0-9a-f]{2}/i;

// The footer DEV badge is this host. Recording a session log is not: History
// offers that switch on the live site too, and it stays off until turned on.
export function isDevTelemetryHost(hostname) {
    return String(hostname || '').toLowerCase() === 'dev.edgeloop.app';
}

function finite(n) {
    return typeof n === 'number' && Number.isFinite(n);
}

function num(value, fallback = 0) {
    const n = Number(value);
    return finite(n) ? n : fallback;
}

function pct(value) {
    return Math.max(0, Math.min(100, Math.round(num(value, 0))));
}

function flag(value) {
    return value ? 1 : 0;
}

function shortText(value, max = 24) {
    const text = String(value ?? '').replace(/[\r\n\t]/g, ' ').trim();
    return text.slice(0, max);
}

// A product name is useful. A Bluetooth address, a long hex token, or a
// URL is not.
export function publicDeviceName(value) {
    const text = shortText(value, 80);
    if (!text) return '';
    if (MAC.test(text)) return '';
    if (/^[0-9a-f]{16,}$/i.test(text)) return '';
    if (/^[a-z]+:\/\//i.test(text)) return '';
    if (text.includes('@')) return '';
    return text;
}

function roleOf(value) {
    const role = String(value || '');
    return ROLES.includes(role) ? role : 'off';
}

export function pauseReasonFromSource(source) {
    const key = String(source ?? '').trim();
    if (PAUSE_REASONS.includes(key)) return key;
    return PAUSE_SOURCE[key] || '';
}

function cleanPoint(point) {
    const src = point && typeof point === 'object' ? point : {};
    const status = shortText(src.status, 16);
    return {
        t: Math.max(0, Math.round(num(src.t, 0))),
        hr: Math.round(num(src.hr, 0)),
        engineHr: Math.round(num(src.engineHr, 0)),
        mic: Math.round(num(src.mic, 0)),
        speed: pct(src.speed),
        secondary: pct(src.secondary),
        strokeMin: pct(src.strokeMin),
        strokeMax: pct(src.strokeMax),
        edged: flag(src.edged),
        orgasm: flag(src.orgasm),
        stall: flag(src.stall),
        edges: Math.max(0, Math.round(num(src.edges, 0))),
        mode: shortText(src.mode, 24),
        game: shortText(src.game, 24),
        status,
        hrSignal: shortText(src.hrSignal, 16),
        scriptMs: Math.round(num(src.scriptMs, 0)),
        offsetMs: Math.round(num(src.offsetMs, 0)),
        expand: Math.max(0, Math.min(250, Math.round(num(src.expand, 100)))),
        climax: pct(src.climax),
        ceiling: Math.round(num(src.ceiling, 0)),
        primaryOn: flag(src.primaryOn),
        intensity: pct(src.intensity),
        pauseReason: status === 'PAUSED' ? pauseReasonFromSource(src.pauseReason) : '',
        ...(['hr', 'hrv', 'both', 'manual'].includes(src.edgeSource) ? { edgeSource: src.edgeSource } : {}),
        // Handy button session values and what reached the device.
        ...(src.handy && typeof src.handy === 'object' ? { handy: cleanHandySample(src.handy) } : {}),
        ...(finite(src.hrvChange) && src.liveCalibration !== true ? { hrvChange: Math.round(src.hrvChange * 10) / 10 } : {}),
        ...(src.liveCalibration === true ? {
            liveCalibration: true,
            hrvChange: finite(src.hrvChange) ? Math.round(src.hrvChange * 10) / 10 : null,
            hrvThreshold: finite(src.hrvThreshold) ? Math.round(src.hrvThreshold * 10) / 10 : null
        } : {})
    };
}

function optPct(v) {
    return finite(v) ? pct(v) : null;
}

function cleanHandySample(h) {
    const range = (r) => (r && typeof r === 'object' && finite(r.min) && finite(r.max) ? { min: pct(r.min), max: pct(r.max) } : null);
    return {
        connected: flag(h.connected),
        mode: finite(h.mode) ? Math.round(h.mode) : null,
        beatSync: flag(h.beatSync),
        sessionIntensity: optPct(h.sessionIntensity),
        sessionRange: range(h.sessionRange),
        strokeSent: range(h.strokeSent),
        pauses: Math.max(0, Math.round(num(h.pauses, 0)))
    };
}

const HANDY_LOG_KINDS = Object.freeze([
    'stroke-readback', 'stroke-readback-skipped', 'speed-readback', 'range-adopted', 'intensity-adopted',
    'power-button', 'power-button-session', 'mode', 'api-error', 'button-event', 'stroke-sent', 'session'
]);

function cleanHandyEvent(e) {
    const src = e && typeof e === 'object' ? e : {};
    const out = { t: Math.max(0, Math.round(num(src.t, 0))), kind: HANDY_LOG_KINDS.includes(src.kind) ? src.kind : 'session' };
    for (const k of ['action', 'origin', 'status', 'reason', 'path', 'message', 'source']) {
        if (src[k] !== undefined && src[k] !== null) out[k] = shortText(src[k], 80);
    }
    for (const k of ['mode', 'previous', 'hampState', 'device', 'sent', 'sessionIntensity', 'pauses']) {
        if (finite(src[k])) out[k] = Math.round(src[k] * 10) / 10;
    }
    for (const k of ['device', 'sent', 'sessionRange', 'strokeSent']) {
        const r = src[k];
        if (r && typeof r === 'object' && finite(r.min) && finite(r.max)) out[k] = { min: pct(r.min), max: pct(r.max) };
    }
    if (finite(src.hrvChange)) out.hrvChange = Math.round(src.hrvChange * 10) / 10;
    if (typeof src.liveCalibration === 'boolean') out.liveCalibration = src.liveCalibration;
    return out;
}

const MAX_HANDY_EVENTS = 1500;

function signature(point) {
    return [point.status, point.mode, point.game, point.edged, point.orgasm, point.stall, point.edges, point.hrSignal, point.pauseReason].join('|');
}

// One running session. `observe` every sample tick; the series keeps one
// point a second, and an event whenever the session changes shape.
export function createSessionLog({ intervalMs = SERIES_INTERVAL_MS, maxSeries = MAX_SERIES, maxEvents = MAX_EVENTS } = {}) {
    let series = [];
    let events = [];
    let calibration = [];
    let handy = [];
    let lastAt = -Infinity;
    let lastSig = null;
    const gap = finite(intervalMs) && intervalMs > 0 ? intervalMs : SERIES_INTERVAL_MS;
    const seriesCap = finite(maxSeries) && maxSeries > 0 ? Math.floor(maxSeries) : MAX_SERIES;
    const eventCap = finite(maxEvents) && maxEvents > 0 ? Math.floor(maxEvents) : MAX_EVENTS;

    function pushEvent(event) {
        events.push(event);
        if (events.length > eventCap) events.splice(0, events.length - eventCap);
    }

    return {
        reset() {
            series = [];
            events = [];
            calibration = [];
            handy = [];
            lastAt = -Infinity;
            lastSig = null;
        },
        observe(point) {
            const clean = cleanPoint(point);
            const sig = signature(clean);
            if (sig !== lastSig) {
                pushEvent({
                    t: clean.t,
                    status: clean.status,
                    mode: clean.mode,
                    game: clean.game,
                    edged: clean.edged,
                    orgasm: clean.orgasm,
                    stall: clean.stall,
                    edges: clean.edges,
                    hrSignal: clean.hrSignal,
                    pauseReason: clean.pauseReason,
                    intensity: clean.intensity
                });
                lastSig = sig;
            }
            if (series.length === 0 || clean.t - lastAt >= gap) {
                series.push(clean);
                if (series.length > seriesCap) series.splice(0, series.length - seriesCap);
                lastAt = clean.t;
            }
        },
        calibration(event) {
            calibration.push(cleanLiveEvent(event));
            if (calibration.length > MAX_LIVE_EVENTS) calibration.splice(0, calibration.length - MAX_LIVE_EVENTS);
        },
        handy(event) {
            handy.push(cleanHandyEvent(event));
            if (handy.length > MAX_HANDY_EVENTS) handy.splice(0, handy.length - MAX_HANDY_EVENTS);
        },
        snapshot() {
            return {
                ...(handy.length ? { handy: handy.map((e) => ({ ...e })) } : {}),
                ...(calibration.length ? { calibration: calibration.map((e) => cleanLiveEvent(e)) } : {}),
                series: series.map((p) => ({ ...p })),
                events: events.map((e) => ({ ...e }))
            };
        }
    };
}

function pickSettings(settings) {
    const src = settings && typeof settings === 'object' ? settings : {};
    const out = {};
    for (const key of SETTING_KEYS) {
        if (!Object.prototype.hasOwnProperty.call(src, key)) continue;
        const value = src[key];
        if (typeof value === 'boolean') out[key] = value;
        else if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
        else if (typeof value === 'string') out[key] = shortText(value, 32);
        else if (value === null) out[key] = null;
    }
    return out;
}

function cleanSession(session) {
    const src = session && typeof session === 'object' ? session : {};
    return {
        id: Math.round(num(src.id, 0)),
        date: shortText(src.date, 40),
        duration: Math.max(0, Math.round(num(src.duration, 0))),
        edges: Math.max(0, Math.round(num(src.edges, 0))),
        pauses: Math.max(0, Math.round(num(src.pauses, 0))),
        peakHr: Math.round(num(src.peakHr, 0)),
        outcome: shortText(src.outcome, 40),
        intensity: pct(src.intensity),
        targetSeconds: Math.max(0, Math.round(num(src.targetSeconds, 0))),
        videoClock: Boolean(src.videoClock)
    };
}

function cleanScript(script) {
    const src = script && typeof script === 'object' ? script : {};
    const hash = typeof src.hash === 'string' && /^[0-9a-f]{64}$/.test(src.hash) ? src.hash : '';
    const marks = (Array.isArray(src.climaxMarks) ? src.climaxMarks : [])
        .map((m) => Number(m))
        .filter((m) => Number.isFinite(m) && m >= 0)
        .map((m) => Math.round(m))
        .slice(0, 12);
    return {
        loaded: Boolean(src.loaded),
        actions: Math.max(0, Math.round(num(src.actions, 0))),
        durationMs: Math.max(0, Math.round(num(src.durationMs, 0))),
        offsetMs: Math.round(num(src.offsetMs, 0)),
        hash,
        secondary: Boolean(src.secondary),
        secondaryActions: Math.max(0, Math.round(num(src.secondaryActions, 0))),
        secondaryDurationMs: Math.max(0, Math.round(num(src.secondaryDurationMs, 0))),
        climaxMarks: marks,
        videoSeconds: Math.max(0, Math.round(num(src.videoSeconds, 0))),
        strokeModel: shortText(src.strokeModel, 16)
    };
}

const VIBE_MODES = Object.freeze(['constant', 'pulsed']);
const PULSE_PERIODS_MS = Object.freeze([800, 1600, 2400]);

function cleanAxis(axis) {
    const src = axis && typeof axis === 'object' ? axis : {};
    const out = {
        kind: shortText(src.kind || src.type, 24),
        role: roleOf(src.role),
        maxCap: pct(src.maxCap)
    };
    const mode = VIBE_MODES.includes(src.vibeMode) ? src.vibeMode : '';
    if (mode) out.vibeMode = mode;
    if (mode === 'pulsed' && PULSE_PERIODS_MS.includes(src.pulsePeriodMs)) out.pulsePeriodMs = src.pulsePeriodMs;
    return out;
}

export function deviceSnapshot(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const handy = src.handy && typeof src.handy === 'object' ? src.handy : {};
    const hr = src.heartRate && typeof src.heartRate === 'object' ? src.heartRate : {};
    const vacu = src.vacuglide && typeof src.vacuglide === 'object' ? src.vacuglide : {};
    const tcode = src.tcode && typeof src.tcode === 'object' ? src.tcode : {};
    const intiface = Array.isArray(src.intiface) ? src.intiface.slice(0, 8) : [];
    return {
        handy: {
            connected: Boolean(handy.connected),
            role: roleOf(handy.role),
            maxCap: pct(handy.maxCap),
            beatSync: Boolean(handy.beatSync),
            firmware: publicDeviceName(handy.firmware).slice(0, 24),
            model: publicDeviceName(handy.model).slice(0, 24)
        },
        heartRate: {
            connected: Boolean(hr.connected),
            simulator: Boolean(hr.simulator),
            name: publicDeviceName(hr.name)
        },
        intiface: intiface.map((dev) => {
            const d = dev && typeof dev === 'object' ? dev : {};
            const axes = Array.isArray(d.axes) ? d.axes.slice(0, 8).map(cleanAxis) : [];
            return { name: publicDeviceName(d.name), axes };
        }),
        vacuglide: {
            connected: Boolean(vacu.connected),
            role: roleOf(vacu.role),
            maxCap: pct(vacu.maxCap)
        },
        tcode: {
            connected: Boolean(tcode.connected),
            name: publicDeviceName(tcode.name),
            axes: (Array.isArray(tcode.axes) ? tcode.axes.slice(0, 12) : []).map((axis) => {
                const a = axis && typeof axis === 'object' ? axis : {};
                return { id: publicDeviceName(a.id).slice(0, 16), role: roleOf(a.role), maxCap: pct(a.maxCap) };
            })
        }
    };
}

function summarize(series) {
    if (!series.length) return { points: 0, hrMin: 0, hrMax: 0, hrMean: 0, edgedSeconds: 0, stallSeconds: 0 };
    let hrMin = Infinity;
    let hrMax = 0;
    let hrSum = 0;
    let hrCount = 0;
    let edged = 0;
    let stall = 0;
    for (const point of series) {
        if (point.hr > 0) {
            hrMin = Math.min(hrMin, point.hr);
            hrMax = Math.max(hrMax, point.hr);
            hrSum += point.hr;
            hrCount += 1;
        }
        if (point.edged) edged += 1;
        if (point.stall) stall += 1;
    }
    return {
        points: series.length,
        hrMin: hrCount ? hrMin : 0,
        hrMax,
        hrMean: hrCount ? Math.round(hrSum / hrCount) : 0,
        edgedSeconds: edged,
        stallSeconds: stall
    };
}

// The downloadable log. Anything not on the allowlist is dropped.
export function buildSessionExport(input = {}) {
    const trace = input.trace && typeof input.trace === 'object' ? input.trace : {};
    const series = (Array.isArray(trace.series) ? trace.series : []).slice(0, MAX_SERIES).map(cleanPoint);
    const events = (Array.isArray(trace.events) ? trace.events : []).slice(0, MAX_EVENTS).map((event) => {
        const clean = cleanPoint(event);
        return {
            t: clean.t,
            status: clean.status,
            mode: clean.mode,
            game: clean.game,
            edged: clean.edged,
            orgasm: clean.orgasm,
            stall: clean.stall,
            edges: clean.edges,
            hrSignal: clean.hrSignal,
            pauseReason: clean.pauseReason,
            intensity: clean.intensity
        };
    });
    const calibration = (Array.isArray(trace.calibration) ? trace.calibration : []).slice(-MAX_LIVE_EVENTS).map(cleanLiveEvent);
    const handy = (Array.isArray(trace.handy) ? trace.handy : []).slice(-MAX_HANDY_EVENTS).map(cleanHandyEvent);
    return {
        telemetryVersion: TELEMETRY_VERSION,
        appVersion: shortText(input.appVersion, 16),
        note: 'This file stays on your device until you choose to share it. It has the pulse, the toy speeds, the intensity slider, why a pause happened, the script clock, how far a funscript was opened, and the make and model of the toys. It has no Handy key, device token, Bluetooth address, video address, or script file name.',
        session: cleanSession(input.session),
        summary: summarize(series),
        settings: pickSettings(input.settings),
        devices: deviceSnapshot(input.devices),
        script: cleanScript(input.script),
        series,
        events,
        ...(calibration.length ? { liveCalibration: calibration } : {}),
        ...(handy.length ? { handyLog: handy } : {})
    };
}
