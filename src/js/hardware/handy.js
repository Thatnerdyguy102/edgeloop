// The Handy Wi-Fi driver (REST API v2, HAMP mode).
//
// Design rules, in priority order:
//   1. Fail safe: any doubt about the device state ends in a verified stop.
//      A stop is retried with backoff until the API confirms it; a device
//      that went offline keeps being sent stops in the background until one
//      is confirmed; a start that may have reached the device after a stop
//      is followed by another stop; the key the start was issued with is the
//      key that stop uses, so Disconnect or a reconnect can never orphan a
//      moving device.
//   2. Never exceed the user's hardware envelope; the stroke range sent to
//      PUT /slide is always normalised through handy-protocol.js, then inset
//      from the mechanical ends by the end-stop margin (a subset of the
//      normalised range, so the envelope still bounds it), and the range is
//      confirmed by the API before the motor is started.
//   3. Stay under the API rate limit: velocity is throttled to one call per
//      400 ms and the slide range to one call per second unless it changed.
//
// All fetch calls go through handyRequest(), which classifies the reply and
// reports failures through the error handler installed by app.js.

import { parseSlideRead, parseVelocityRead, parseModeRead, parseHampState, HANDY_MODE_HRPP, HANDY_MODE_HAMP, HANDY_MODE_HSP } from '../handy-session.js';
import { HANDY_V3_BASE, v3Headers } from './handy-hsp-protocol.js';

import {
    HANDY_API_BASE,
    HANDY_MODE,
    HANDY_DEFAULT_END_MARGIN,
    applyEndMargin,
    classifyHandyResponse,
    clampVelocity,
    describeDeviceStop,
    describeSlideAdjustment,
    isHampModeError,
    normalizeSlideRange,
    parseBatteryLevel,
    describeHandyInfo
} from './handy-protocol.js';

export let handyConnected = false;

const VELOCITY_THROTTLE_MS = 400;
const STROKE_THROTTLE_MS = 1000;
const OFFLINE_POLL_MS = 10000;
// How often the device's own stroke and speed are read back, so a change the
// wearer made with the up/down or left/right buttons is noticed before the
// next stroke refresh could overwrite it.
const DEVICE_READ_MS = 700;
// A read that lands just after EdgeLoop sent a new value may still show the
// old one; reads inside this window after a send are not trusted.
const READ_SETTLE_MS = 500;
// Read-back differences smaller than this are rounding, not a button.
const READ_TOLERANCE = 1;
const OFFLINE_POLL_FAILURES = 3;
// Consecutive dispatch TICKS (not requests: one tick may send /slide and
// /hamp/velocity together) that must fail before the device is offline.
const OFFLINE_DISPATCH_FAILURES = 5;
// How many background stop rounds an offline device gets before giving up
// (60 rounds at the default 5 s spacing: five minutes).
const OFFLINE_STOP_MAX_ROUNDS = 60;

// Mutable so tests can shorten the waits.
export const HANDY_TIMINGS = {
    requestTimeoutMs: 6000,
    // PUT /hamp/stop backoff between the four attempts of one verified stop.
    stopRetryDelaysMs: [250, 500, 1000],
    // Pause between rounds of the background stop sent to an offline device.
    offlineStopRetryMs: 5000
};

let handyKey = '';
let handyInfo = null;
let handyIsHampRunning = false;
let handyStartInFlight = false;
// True while the driver cannot tell whether the device is moving (a start
// timed out on our side but may still have reached the device): the next
// zero-speed dispatch then sends a verified stop instead of nothing.
let handyMotionUnknown = false;
// True while a reconnect has stopped the old device and is about to swap
// keys: engine ticks must not restart the old device in that window.
let handySwitching = false;
// The in-flight verified stop for the CURRENT device: { key, generation,
// promise }. Only reused by a caller that asks for the same key with no
// command issued in between; a stop for an old key never masks a new one.
let stopInFlight = null;
let handyLastSend = 0;
let handyLastStrokeSend = 0;
let handyLastStrokeSent = { min: -1, max: -1 };
let handyLastVelocitySent = -1;
let handyPendingVelocity = 0;
// One notice per connection each: the device's own HAMP error band, and a
// PUT /slide the device rounded to numbers of its own.
let hampFaultNotified = false;
let slideAdjustNotified = false;
let deviceReadTimer = null;
let deviceReadInFlight = false;
let lastSlideSendAt = 0;
let lastVelocitySendAt = 0;
let slideSendInFlight = 0;
// Set when the last PUT /slide was rounded by the device: the device then
// holds numbers of its own, which must not be mistaken for a button press.
let slideRounded = false;
// The range the device is known to hold after a button change, until
// EdgeLoop sends a different one.
let deviceHeldRange = null;
// Mode watch: the action button switches the device to its built-in patterns
// (HRPP). v3 GET /mode reports that; v2 is the fallback.
const MODE_READ_MS = 1500;
let lastModeReadAt = 0;
let patternModeSeen = false;
let modeReadUnsupported = false;
// Set after a button change was adopted, so the next dispatch sends
// EdgeLoop's stroke for the new range straight away.
let strokeResendWanted = false;
let buttonChangeAdoptedAt = 0;
// The range the wearer set with the up/down buttons. While this is set,
// EdgeLoop must not PUT /slide with its own pattern stroke, because on the
// normal connection /slide is that same window. Cleared when a new session
// starts or the session ends.
let buttonHeldRange = null;
// A speed read that differs from what EdgeLoop sent is adopted only if the
// next read still shows that same different speed. A pattern speed change
// that the device has not applied yet goes away on the next read.
let pendingSpeedRead = null;
// Ranges and speeds EdgeLoop sent recently, newest last: { min, max, at }.
// A read-back that matches one of them is EdgeLoop's own value arriving or
// lingering, not a button.
let slideHistory = [];
let velocityHistory = [];
const SENT_HISTORY_MS = 6000;
let slideSeq = 0;
let velocitySeq = 0;
// Power button watch (normal HAMP connection). The power button's single
// click stops and starts the motion on the device; /hamp/state shows which.
const POWER_POLL_MS = 700;
// A stop seen within this long after a range/speed button change is that
// button leaving HAMP stopped, not the power button.
const BUTTON_STOP_WINDOW_MS = 4000;
let lastPowerPollAt = 0;
let powerStoppedSeen = 0;
let pausedSawStopped = false;
let powerPausedDevice = false;
let ownStopAt = 0;
// Set when EdgeLoop itself starts HAMP, so the start is not read as the
// power button starting the motion.
let ownStartAt = 0;
const OWN_COMMAND_WINDOW_MS = 5000;
let lastKnownMode = null;

// Every start/stop bumps this. A start promise that resolves after a later
// command sees a different generation and must not touch the running flag.
let commandGeneration = 0;
// Bumped by every start so a stale start's cleanup cannot clear the
// in-flight flag of a newer start.
let startSequence = 0;

// Dispatch ticks are numbered so the offline counter advances once per
// failed tick, however many requests that tick issued.
let dispatchSequence = 0;
let lastFailedDispatch = -1;
let consecutiveDispatchFailures = 0;
let consecutivePollFailures = 0;
let offlinePollTimer = null;
// The background stop job for a device that went offline: { key, timer,
// rounds, active }. Cancelled by Connect and Disconnect.
let offlineStop = null;
// The last error shown to the user: { path, message }. Only a success on
// the SAME path clears it, so a /connected poll or a slide reply cannot
// hide a velocity call that keeps failing.
let lastReportedError = null;

const handlers = {
    onError: null,
    onOffline: null,
    onStopUnconfirmed: null,
    onNotice: null,
    isSessionActive: null,
    onDeviceStroke: null,
    onDeviceSpeed: null,
    deviceButtonsWatched: null,
    onPatternMode: null,
    getAppId: null,
    hspOwns: null,
    onPowerButton: null,
    sessionPaused: null,
    onLog: null
};

// app.js installs UI callbacks here:
//   onError(message | null)     -> non-null: show the API error; null: the failing call succeeded again
//   onOffline(reason)           -> the device stopped answering; motors must be treated as stopped
//   onStopUnconfirmed(message)  -> a stop the device may have needed was never confirmed by the API
//   onNotice(message)           -> the device said something worth reading; not an error, not a fault
//   isSessionActive()           -> true while a session is RUNNING or RAMPDOWN
//   onDeviceStroke(device, sent) -> range|null  the stroke read back differs from `sent`; return the range to keep (clamped), or null
//   onDeviceSpeed(device, sent)  -> the speed read back differs from `sent`
//   deviceButtonsWatched()       -> true while button changes should be adopted (a session is running or paused)
//   onPowerButton(action)        -> 'pause' (the power button stopped the motion) or 'resume' (it started it again)
//   sessionPaused()              -> true while the session is PAUSED
//   onLog(entry)                 -> a diagnostic entry for the local session log
export function setHandyHandlers({ onError, onOffline, onStopUnconfirmed, onNotice, isSessionActive, onDeviceStroke, onDeviceSpeed, deviceButtonsWatched, onPatternMode, getAppId, hspOwns, onPowerButton, sessionPaused, onLog } = {}) {
    if (onPowerButton !== undefined) handlers.onPowerButton = onPowerButton;
    if (sessionPaused !== undefined) handlers.sessionPaused = sessionPaused;
    if (onLog !== undefined) handlers.onLog = onLog;
    if (onPatternMode !== undefined) handlers.onPatternMode = onPatternMode;
    if (getAppId !== undefined) handlers.getAppId = getAppId;
    if (hspOwns !== undefined) handlers.hspOwns = hspOwns;
    if (onDeviceStroke !== undefined) handlers.onDeviceStroke = onDeviceStroke;
    if (onDeviceSpeed !== undefined) handlers.onDeviceSpeed = onDeviceSpeed;
    if (deviceButtonsWatched !== undefined) handlers.deviceButtonsWatched = deviceButtonsWatched;
    if (onError !== undefined) handlers.onError = onError;
    if (onOffline !== undefined) handlers.onOffline = onOffline;
    if (onStopUnconfirmed !== undefined) handlers.onStopUnconfirmed = onStopUnconfirmed;
    if (onNotice !== undefined) handlers.onNotice = onNotice;
    if (isSessionActive !== undefined) handlers.isSessionActive = isSessionActive;
}

export function getHandyKey() {
    return handyKey;
}

export function getHandyInfo() {
    return handyInfo;
}

export function isHandyMoving() {
    return handyIsHampRunning;
}

// True while the driver cannot vouch for the device being stopped.
export function isHandyMotionUnknown() {
    return handyMotionUnknown;
}

// Every "once per connection" latch, cleared when the link changes.
function resetDeviceNotices() {
    hampFaultNotified = false;
    slideAdjustNotified = false;
}

function logHandy(entry) {
    if (typeof handlers.onLog !== 'function') return;
    try { handlers.onLog({ ...entry, mode: entry.mode !== undefined ? entry.mode : lastKnownMode }); } catch (e) {}
}

function remember(list, item) {
    const now = Date.now();
    list.push({ ...item, at: now });
    while (list.length > 12 || (list.length && now - list[0].at > SENT_HISTORY_MS)) list.shift();
}

function matchesRecentSlide(dev) {
    const now = Date.now();
    return slideHistory.some((h) => now - h.at <= SENT_HISTORY_MS
        && Math.abs(dev.min - h.min) <= READ_TOLERANCE && Math.abs(dev.max - h.max) <= READ_TOLERANCE);
}

function matchesRecentVelocity(v) {
    const now = Date.now();
    return velocityHistory.some((h) => now - h.at <= SENT_HISTORY_MS && Math.abs(v - h.v) <= READ_TOLERANCE);
}

function callHandler(name, ...args) {
    const fn = handlers[name];
    if (typeof fn !== 'function') return;
    try { fn(...args); } catch (e) {}
}

function reportError(path, message) {
    lastReportedError = { path, message };
    logHandy({ kind: 'api-error', path, message: String(message || '') });
    callHandler('onError', message);
}

function reportRecovered(path) {
    if (lastReportedError === null || lastReportedError.path !== path) return;
    lastReportedError = null;
    callHandler('onError', null);
}

function reportStopUnconfirmed(path, error) {
    const message = `Stop not confirmed: ${error && error.message ? error.message : 'unknown error'}`;
    reportError(path, message);
    callHandler('onStopUnconfirmed', message);
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function unref(timer) {
    // Never keep a node:test process alive; a no-op in browsers.
    if (timer && typeof timer.unref === 'function') timer.unref();
    return timer;
}

// One API call. Resolves with the parsed body on success, throws an Error with
// a human-readable message on any failure (network, HTTP status, error object,
// result -1). A timeout or network error is flagged `ambiguous`: the request
// may still have reached the device. Tracks the consecutive-failure counter
// that drives offline detection while connected.
async function handyRequest(path, { method = 'GET', body = undefined, key = handyKey, countFailure = true } = {}) {
    if (!key) throw new Error('No Handy connection key');
    const headers = { 'X-Connection-Key': key };
    const init = { method, headers };
    if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(body);
    }
    const tick = dispatchSequence;
    let abortTimer = null;
    if (typeof AbortController === 'function') {
        const controller = new AbortController();
        init.signal = controller.signal;
        abortTimer = setTimeout(() => controller.abort(), HANDY_TIMINGS.requestTimeoutMs);
    }

    let res;
    let data = null;
    try {
        res = await fetch(`${HANDY_API_BASE}${path}`, init);
        try { data = await res.json(); } catch (e) { data = null; }
    } catch (e) {
        const msg = (e && e.name === 'AbortError') ? `Request timed out (${path})` : `Network error (${path})`;
        noteFailure(path, msg, countFailure, tick);
        const err = new Error(msg);
        err.ambiguous = true;
        throw err;
    } finally {
        if (abortTimer !== null) clearTimeout(abortTimer);
    }

    const verdict = classifyHandyResponse(res.ok, res.status, data, path);
    if (!verdict.ok) {
        noteFailure(path, verdict.message, countFailure, tick);
        // Every call the driver makes is one the session asked for, so a HAMP
        // refusal of it is worth explaining to the wearer.
        noteHampFault(verdict.code);
        throw new Error(verdict.message);
    }
    if (countFailure) consecutiveDispatchFailures = 0;
    reportRecovered(path);
    return data;
}

function noteFailure(path, message, countFailure, tick) {
    reportError(path, message);
    if (!countFailure) return;
    // One failed tick counts once, however many of its requests failed.
    if (tick === lastFailedDispatch) return;
    lastFailedDispatch = tick;
    consecutiveDispatchFailures += 1;
    if (handyConnected && consecutiveDispatchFailures >= OFFLINE_DISPATCH_FAILURES) {
        markOffline(`The Handy stopped responding (${consecutiveDispatchFailures} failed commands).`);
    }
}

// API v2 has exactly one HAMP error code, ERROR(3000) "Unspecified HAMP
// error", so a slider the firmware has locked out arrives - if it arrives at
// all - as that and nothing else. We cannot claim which fault it was, only
// say what the device does and what the wearer can change. Once per
// connection: a device that keeps refusing would otherwise repeat it every
// tick, and the failure itself is already on the status line.
function noteHampFault(code) {
    if (!isHampModeError(code) || hampFaultNotified) return;
    hampFaultNotified = true;
    callHandler('onNotice', describeDeviceStop(`The Handy refused a motion command (HAMP error ${code}).`));
}

// The retry loop behind every verified stop: PUT /hamp/stop for `key`, up
// to four attempts with backoff. Pure I/O, touches no driver state, never
// throws. Resolves { ok, error }.
async function attemptStop(key, { countFailure = true } = {}) {
    const delays = HANDY_TIMINGS.stopRetryDelaysMs;
    let lastErr = null;
    for (let attempt = 0; attempt <= delays.length; attempt++) {
        try {
            await handyRequest('/hamp/stop', { method: 'PUT', key, countFailure });
            return { ok: true, error: null };
        } catch (e) {
            lastErr = e;
            if (attempt < delays.length) await sleep(delays[attempt]);
        }
    }
    return { ok: false, error: lastErr };
}

// Verified stop for a device this driver no longer owns (the key of a
// disconnected, replaced or stale link). Reports when it is never confirmed.
async function stopForeignDevice(key) {
    const result = await attemptStop(key);
    if (!result.ok) reportStopUnconfirmed('/hamp/stop', result.error);
    return result.ok;
}

// Drop the connection from our side and tell app.js. Motors are assumed to be
// in an unknown state, so the UI path pauses the session and the device
// keeps receiving stops in the background until one is confirmed.
function markOffline(reason) {
    if (!handyConnected) return;
    const key = handyKey;
    handyConnected = false;
    handyIsHampRunning = false;
    handyStartInFlight = false;
    handyMotionUnknown = false;
    handySwitching = false;
    commandGeneration += 1;
    stopOfflinePolling();
    if (key) beginOfflineStop(key);
    callHandler('onOffline', reason);
}

// Keep sending PUT /hamp/stop to an offline device (one verified-stop round
// per HANDY_TIMINGS.offlineStopRetryMs) until the API confirms one, the job
// is cancelled by Connect / Disconnect, or the round cap is reached. A device
// that was merely slow, or comes back after a Wi-Fi blip, is brought to rest
// by this even though the app already gave up on it.
function beginOfflineStop(key) {
    cancelOfflineStop();
    const job = { key, timer: null, rounds: 0, active: true };
    offlineStop = job;
    const round = async () => {
        if (!job.active) return;
        job.rounds += 1;
        const result = await attemptStop(key, { countFailure: false });
        if (!job.active) return;
        if (result.ok || job.rounds >= OFFLINE_STOP_MAX_ROUNDS) {
            job.active = false;
            if (offlineStop === job) offlineStop = null;
            return;
        }
        if (job.rounds === 1) reportStopUnconfirmed('/hamp/stop', result.error);
        job.timer = unref(setTimeout(round, HANDY_TIMINGS.offlineStopRetryMs));
    };
    round();
}

function cancelOfflineStop() {
    if (!offlineStop) return;
    offlineStop.active = false;
    if (offlineStop.timer) clearTimeout(offlineStop.timer);
    offlineStop = null;
}

// True while a background stop for an offline device is still unconfirmed.
export function isHandyOfflineStopPending() {
    return Boolean(offlineStop && offlineStop.active);
}

function startOfflinePolling() {
    stopOfflinePolling();
    consecutivePollFailures = 0;
    offlinePollTimer = unref(setInterval(pollHandyConnected, OFFLINE_POLL_MS));
}

function stopOfflinePolling() {
    if (offlinePollTimer !== null) {
        clearInterval(offlinePollTimer);
        offlinePollTimer = null;
    }
    consecutivePollFailures = 0;
}

// One offline-check tick. Exported so the timer logic stays testable.
export async function pollHandyConnected() {
    if (!handyConnected) { stopOfflinePolling(); return; }
    const active = typeof handlers.isSessionActive === 'function' ? Boolean(handlers.isSessionActive()) : false;
    if (!active) { consecutivePollFailures = 0; return; }
    try {
        const data = await handyRequest('/connected', { countFailure: false });
        if (!data || data.connected !== true) {
            markOffline('The Handy reports it is no longer connected to Wi-Fi.');
            return;
        }
        consecutivePollFailures = 0;
    } catch (e) {
        consecutivePollFailures += 1;
        if (consecutivePollFailures >= OFFLINE_POLL_FAILURES) {
            markOffline('The Handy API is unreachable.');
        }
    }
}

// Verify a key without touching the live state: the device must be online,
// switch to HAMP mode and accept a stop. Resolves the /info body (null when
// unavailable); throws a descriptive Error on any failure.
async function verifyKey(key) {
    const conn = await handyRequest('/connected', { key, countFailure: false });
    if (!conn || conn.connected !== true) {
        throw new Error('The Handy is offline. Check its Wi-Fi status on the device.');
    }

    const mode = await handyRequest('/mode', { method: 'PUT', body: { mode: HANDY_MODE.HAMP }, key, countFailure: false });
    if (!mode || typeof mode.result !== 'number' || mode.result < 0) {
        throw new Error('Could not switch The Handy into HAMP mode.');
    }

    await handyRequest('/hamp/stop', { method: 'PUT', key, countFailure: false });

    try {
        return await handyRequest('/info', { key, countFailure: false });
    } catch (e) {
        return null;
    }
}

// Connect: verify the new key first (online, HAMP mode, stopped, info), and
// only then replace the current link. A live device is brought to a
// confirmed stop before its key is dropped; if that stop is never confirmed
// the current link is left exactly as it was and the error says so, so
// STOP keeps reaching the device that is moving. Resolves with { battery,
// info, description }; throws a descriptive Error on any failure.
export async function connectHandy(key) {
    const trimmed = (key || '').trim();
    if (!trimmed) throw new Error('Connection key is empty');

    // Nothing below touches the live link until the new key has passed.
    const info = await verifyKey(trimmed);

    if (handyConnected && handyKey) {
        const oldKey = handyKey;
        const oldMayMove = handyIsHampRunning || handyStartInFlight || handyMotionUnknown;
        if (oldMayMove) {
            // Freeze the engine's motion commands to the old device while it
            // is stopped; zero-speed dispatches still go through.
            handySwitching = true;
            let confirmed = false;
            try {
                confirmed = await stopWithRetry(oldKey);
            } finally {
                handySwitching = false;
            }
            if (!confirmed) {
                throw new Error('The connected Handy did not confirm a stop; the connection was left unchanged.');
            }
        }
    }

    cancelOfflineStop();
    stopOfflinePolling();
    handyKey = trimmed;
    handyInfo = info;
    handyConnected = true;
    handyIsHampRunning = false;
    handyStartInFlight = false;
    handyMotionUnknown = false;
    handySwitching = false;
    commandGeneration += 1;
    startSequence += 1;
    consecutiveDispatchFailures = 0;
    lastFailedDispatch = -1;
    lastReportedError = null;
    handyLastStrokeSent = { min: -1, max: -1 };
    handyLastVelocitySent = -1;
    handyLastSend = 0;
    handyLastStrokeSend = 0;
    resetDeviceNotices();
    deviceHeldRange = null;
    slideRounded = false;
    patternModeSeen = false;
    lastModeReadAt = 0;
    slideHistory = [];
    velocityHistory = [];
    buttonHeldRange = null;
    pendingSpeedRead = null;
    lastKnownMode = null;
    powerStoppedSeen = 0;
    pausedSawStopped = false;
    powerPausedDevice = false;
    lastPowerPollAt = 0;
    startOfflinePolling();
    startDeviceReads();

    return {
        battery: parseBatteryLevel(info),
        info,
        description: describeHandyInfo(info)
    };
}

// Disconnect from our side. Sends a verified stop with the stored key first
// so the device is never left moving, and resolves with whether the API
// confirmed it (true when there was nothing to stop). The link is dropped
// immediately; further dispatches are ignored.
export function disconnectHandy() {
    const wasConnected = handyConnected;
    const key = handyKey;
    cancelOfflineStop();
    stopOfflinePolling();
    handyConnected = false;
    handyStartInFlight = false;
    handyMotionUnknown = false;
    handySwitching = false;
    commandGeneration += 1;
    startSequence += 1;
    handyIsHampRunning = false;
    handyKey = '';
    handyInfo = null;
    handyLastStrokeSent = { min: -1, max: -1 };
    handyLastVelocitySent = -1;
    deviceHeldRange = null;
    stopDeviceReads();
    resetDeviceNotices();
    if (!wasConnected || !key) return Promise.resolve(true);
    return stopForeignDevice(key);
}

// PUT /hamp/stop with up to three retries (250 / 500 / 1000 ms backoff).
// Resolves true only when the API confirmed the stop; running=false is set
// exclusively on that path. Concurrent callers asking for the same key with
// no command in between share the in-flight promise.
function stopWithRetry(key = handyKey) {
    if (stopInFlight && stopInFlight.key === key && stopInFlight.generation === commandGeneration) {
        return stopInFlight.promise;
    }
    const generation = ++commandGeneration;
    const promise = (async () => {
        const result = await attemptStop(key);
        if (result.ok) {
            if (generation === commandGeneration) {
                handyIsHampRunning = false;
                handyMotionUnknown = false;
                handyLastVelocitySent = -1;
            }
            return true;
        }
        reportStopUnconfirmed('/hamp/stop', result.error);
        return false;
    })();
    const record = { key, generation, promise };
    stopInFlight = record;
    promise.catch(() => {}).finally(() => {
        if (stopInFlight === record) stopInFlight = null;
    });
    return promise;
}

// Public verified stop. Used by app.js STOP paths; safe to call at any time.
export async function stopHandy() {
    if (!handyConnected || !handyKey) return false;
    return stopWithRetry(handyKey);
}

// A stop or disconnect happened while a start was in flight. The device may
// now be moving even though we asked it to stop, so wait for any stop that
// is still in flight for that key (it may have reached the device before
// this start did) and then send a fresh verified stop rather than trusting
// the earlier one. The key is the one the start was issued with, so this
// still reaches a device that has since been disconnected or replaced.
function restopAfterStaleStart(key) {
    const pending = stopInFlight && stopInFlight.key === key ? stopInFlight.promise : Promise.resolve();
    pending.catch(() => {}).then(() => {
        if (handyConnected && handyKey === key) return stopWithRetry(key);
        return stopForeignDevice(key);
    }).catch(() => {});
}

// Start HAMP motion. `rangeConfirmed` resolves once PUT /slide for the
// current range has been answered (true on success): the motor is only
// started after the range landed, so the first strokes can never run at a
// stale range the device still holds.
async function startHamp(velocity, rangeConfirmed = Promise.resolve(true)) {
    if (handyStartInFlight) {
        handyPendingVelocity = velocity;
        return;
    }
    handyStartInFlight = true;
    handyPendingVelocity = velocity;
    const key = handyKey;
    const generation = ++commandGeneration;
    const sequence = ++startSequence;
    try {
        const rangeOk = await rangeConfirmed.then((ok) => ok !== false, () => false);
        // A stop or disconnect while the range was in flight: nothing has been
        // started, so there is nothing to undo.
        if (generation !== commandGeneration) return;
        // The range never reached the device: do not move at an unknown
        // range; the next tick re-sends it and tries again.
        if (!rangeOk) return;
        await handyRequest('/hamp/start', { method: 'PUT', key });
        if (generation !== commandGeneration) {
            restopAfterStaleStart(key);
            return;
        }
        handyIsHampRunning = true;
        handyMotionUnknown = false;
        ownStartAt = Date.now();
        sendVelocity(handyPendingVelocity);
    } catch (e) {
        if (generation !== commandGeneration) {
            // The start failed on our side after a stop had been issued; a
            // timed-out or lost request may still be delivered by the relay.
            if (e && e.ambiguous) restopAfterStaleStart(key);
            return;
        }
        handyIsHampRunning = false;
        // A timeout leaves the device state unknown: the next zero-speed
        // dispatch sends a verified stop rather than nothing.
        if (e && e.ambiguous) handyMotionUnknown = true;
    } finally {
        if (sequence === startSequence) handyStartInFlight = false;
    }
}

function sendVelocity(velocity) {
    const v = clampVelocity(velocity);
    if (v === handyLastVelocitySent) return;
    handyLastVelocitySent = v;
    lastVelocitySendAt = Date.now();
    velocitySeq += 1;
    remember(velocityHistory, { v });
    handyRequest('/hamp/velocity', { method: 'PUT', body: { velocity: v } }).catch((e) => {
        // Force a resend on the next tick; a lost velocity update must not
        // leave the device stuck at the previous speed.
        handyLastVelocitySent = -1;
    });
}

// PUT /slide. Resolves true when the API accepted the range, false when it
// did not (the range is then re-sent on the next tick).
function sendSlide(range) {
    handyLastStrokeSent = { min: range.min, max: range.max };
    lastSlideSendAt = Date.now();
    slideSeq += 1;
    remember(slideHistory, { min: range.min, max: range.max });
    slideSendInFlight += 1;
    slideRounded = false;
    deviceHeldRange = null;
    return handyRequest('/slide', { method: 'PUT', body: { min: range.min, max: range.max } })
        .then((body) => {
            slideSendInFlight -= 1;
            lastSlideSendAt = Date.now();
            slideRounded = Boolean(describeSlideAdjustment(body, range));
            // The device reports when it did not take our numbers. Said once
            // per connection: it is the same news every tick afterwards.
            const adjusted = describeSlideAdjustment(body, range);
            if (adjusted && !slideAdjustNotified) {
                slideAdjustNotified = true;
                callHandler('onNotice', adjusted);
            }
            return true;
        })
        .catch(() => {
            slideSendInFlight -= 1;
            handyLastStrokeSent = { min: -1, max: -1 };
            return false;
        });
}

function buttonsWatched() {
    return typeof handlers.deviceButtonsWatched === 'function' ? Boolean(handlers.deviceButtonsWatched()) : false;
}

function startDeviceReads() {
    if (deviceReadTimer !== null) return;
    deviceReadTimer = unref(setInterval(() => { readDeviceButtons().catch(() => {}); }, DEVICE_READ_MS));
}

function stopDeviceReads() {
    if (deviceReadTimer !== null) clearInterval(deviceReadTimer);
    deviceReadTimer = null;
}

// Read back the stroke and speed the device holds. A difference from what
// EdgeLoop last sent is a change made with the device's buttons. Reads never
// count toward offline detection and never report errors: a failed read only
// means this check is skipped. Exported for tests.
export async function readDeviceButtons() {
    if (!handyConnected || !handyKey || deviceReadInFlight) return;
    if (handySwitching) return;
    const key = handyKey;
    deviceReadInFlight = true;
    try {
        await checkPatternMode(key);
        if (!handyConnected || handyKey !== key) return;
        const paused = sessionPaused();
        if (!buttonsWatched()) return;
        // While paused EdgeLoop has stopped HAMP, so only the power watch
        // runs: the device starting to move again is the power button.
        if (paused) {
            await watchPowerButton(key);
            return;
        }
        if (!handyIsHampRunning) return;
        if (patternModeSeen || (lastKnownMode !== null && lastKnownMode !== HANDY_MODE_HAMP)) return;
        let adopted = false;
        const now = Date.now();
        if (slideSendInFlight === 0 && handyLastStrokeSent.min >= 0 && !slideRounded && now - lastSlideSendAt > READ_SETTLE_MS) {
            // Compare with what had been sent when the read STARTED. A new
            // stroke sent while the read waited must not be compared with a
            // reply that describes the stroke before it.
            const seq = slideSeq;
            const sent = { ...handyLastStrokeSent };
            let body = null;
            try { body = await handyRequest('/slide', { key, countFailure: false }); } catch (e) { body = null; }
            const dev = parseSlideRead(body);
            const stable = seq === slideSeq && slideSendInFlight === 0;
            if (dev && handyConnected && handyKey === key && handyIsHampRunning && sent.min >= 0 && stable
                && (Math.abs(dev.min - sent.min) > READ_TOLERANCE || Math.abs(dev.max - sent.max) > READ_TOLERANCE)
                && !matchesRecentSlide(dev)) {
                logHandy({ kind: 'stroke-readback', device: { min: dev.min, max: dev.max }, sent });
                if (typeof handlers.onDeviceStroke === 'function') {
                    try { handlers.onDeviceStroke({ min: dev.min, max: dev.max }, { min: sent.min, max: sent.max }); } catch (e) {}
                }
                // Do not resend anything now: the range the buttons set
                // stays on the device. EdgeLoop's next stroke goes out
                // placed in the new session range when that stroke changes.
                // Taking the button range as the last sent one keeps a
                // later read of it from being adopted twice.
                adopted = true;
                handyLastStrokeSent = { min: dev.min, max: dev.max };
                buttonHeldRange = { min: dev.min, max: dev.max };
                remember(slideHistory, { min: dev.min, max: dev.max });
                buttonChangeAdoptedAt = Date.now();
            } else if (dev && !stable) {
                logHandy({ kind: 'stroke-readback-skipped', reason: 'stroke sent while reading', device: dev });
            }
        }
        const now2 = Date.now();
        if (handyLastVelocitySent > 0 && now2 - lastVelocitySendAt > READ_SETTLE_MS) {
            const seq = velocitySeq;
            const sentBefore = handyLastVelocitySent;
            let body = null;
            try { body = await handyRequest('/hamp/velocity', { key, countFailure: false }); } catch (e) { body = null; }
            const v = parseVelocityRead(body);
            const stable = seq === velocitySeq;
            // A speed of 0 is a stopped device, not a speed button.
            if (v !== null && v > 0 && handyConnected && handyKey === key && handyIsHampRunning && stable
                && Math.abs(v - sentBefore) > READ_TOLERANCE && !matchesRecentVelocity(v)) {
                const rounded = Math.round(v);
                const confirmed = pendingSpeedRead !== null && Math.abs(pendingSpeedRead - rounded) <= READ_TOLERANCE;
                if (!confirmed) {
                    pendingSpeedRead = rounded;
                    logHandy({ kind: 'speed-readback', device: rounded, sent: sentBefore, reason: 'waiting for a second read' });
                } else {
                    pendingSpeedRead = null;
                    handyLastVelocitySent = rounded;
                    remember(velocityHistory, { v: rounded });
                    logHandy({ kind: 'speed-readback', device: rounded, sent: sentBefore });
                    if (typeof handlers.onDeviceSpeed === 'function') {
                        try { handlers.onDeviceSpeed(rounded, sentBefore); } catch (e) {}
                    }
                    adopted = true;
                    buttonChangeAdoptedAt = Date.now();
                }
            } else if (v !== null && stable && Math.abs(v - sentBefore) <= READ_TOLERANCE) {
                pendingSpeedRead = null;
            }
        }
        if (adopted) await restartIfButtonPaused(key);
        else if (buttonChangeAdoptedAt && Date.now() - buttonChangeAdoptedAt < BUTTON_STOP_WINDOW_MS) await restartIfButtonPaused(key);
        // Power watch runs after the stroke and speed reads, so a range or
        // speed button that left the device stopped is adopted first and is
        // not taken as a power-button pause.
        if (!adopted && handyConnected && handyKey === key && handyIsHampRunning && !sessionPaused()) {
            await watchPowerButton(key);
        }
    } finally {
        deviceReadInFlight = false;
    }
}

function sessionPaused() {
    return typeof handlers.sessionPaused === 'function' ? Boolean(handlers.sessionPaused()) : false;
}

function powerButton(action, detail) {
    logHandy({ kind: 'power-button', action, ...detail });
    if (typeof handlers.onPowerButton === 'function') {
        try { handlers.onPowerButton(action); } catch (e) {}
    }
}

// The power button's single click stops the motion, and the next click
// starts it again. While a session runs, a stop the device made on its own
// (not one EdgeLoop sent, and not a range/speed button leaving HAMP stopped)
// is a pause. While the session is paused, the device moving again is a
// resume, but only after the device was seen stopped during that pause, so
// motion still winding down after EdgeLoop's own stop is not a resume.
async function watchPowerButton(key) {
    if (hspOwnsDevice()) return;
    const now = Date.now();
    if (now - lastPowerPollAt < POWER_POLL_MS) return;
    lastPowerPollAt = now;
    if (lastKnownMode !== null && lastKnownMode !== HANDY_MODE_HAMP) return;
    let body = null;
    try { body = await handyRequest('/hamp/state', { key, countFailure: false }); } catch (e) { return; }
    const st = parseHampState(body);
    if (st === null || !handyConnected || handyKey !== key) return;
    if (sessionPaused()) {
        powerStoppedSeen = 0;
        if (st === 1) { pausedSawStopped = true; return; }
        // A start EdgeLoop sent itself (a resume from the screen) is not
        // the power button.
        if (handyStartInFlight || (ownStartAt && now - ownStartAt < OWN_COMMAND_WINDOW_MS)) return;
        if (st === 2 && pausedSawStopped) {
            pausedSawStopped = false;
            powerPausedDevice = false;
            powerButton('resume', { hampState: st });
        }
        return;
    }
    pausedSawStopped = false;
    if (!sessionActive() || !handyIsHampRunning || handyStartInFlight) { powerStoppedSeen = 0; return; }
    if (st !== 1) { powerStoppedSeen = 0; return; }
    if (buttonChangeAdoptedAt && now - buttonChangeAdoptedAt < BUTTON_STOP_WINDOW_MS) {
        // Left stopped by a range/speed button: restartIfButtonPaused handles it.
        powerStoppedSeen = 0;
        return;
    }
    // A stop EdgeLoop sent itself while the session keeps running (a speed
    // of 0 from the engine, a forced stop) is not the power button. The
    // stop is still being confirmed while handyIsHampRunning is true.
    if (stopInFlight || (ownStopAt && now - ownStopAt < OWN_COMMAND_WINDOW_MS)) {
        powerStoppedSeen = 0;
        return;
    }
    // Two stopped reads in a row, so a momentary stop is not a pause.
    powerStoppedSeen += 1;
    if (powerStoppedSeen < 2) return;
    powerStoppedSeen = 0;
    powerPausedDevice = true;
    handyIsHampRunning = false;
    handyLastVelocitySent = -1;
    powerButton('pause', { hampState: st });
}

function sessionActive() {
    return typeof handlers.isSessionActive === 'function' ? Boolean(handlers.isSessionActive()) : false;
}

function hspOwnsDevice() {
    return typeof handlers.hspOwns === 'function' ? Boolean(handlers.hspOwns()) : false;
}

// A button can leave HAMP stopped until the next command starts it again.
// Only looked at just after a button change was adopted, so a stop from the
// power button is not fought.
async function restartIfButtonPaused(key) {
    if (!sessionActive() || !handyIsHampRunning || handyStartInFlight || hspOwnsDevice()) return;
    let body = null;
    try { body = await handyRequest('/hamp/state', { key, countFailure: false }); } catch (e) { return; }
    const st = parseHampState(body);
    if (st !== 1 || !handyConnected || handyKey !== key || !sessionActive() || !handyIsHampRunning) return;
    const velocity = handyLastVelocitySent > 0 ? handyLastVelocitySent : handyPendingVelocity;
    if (!(velocity > 0)) return;
    handyIsHampRunning = false;
    // Restart at the range the device holds now (the buttons may have set
    // it); do not put EdgeLoop's previous stroke back over it.
    startHamp(velocity, Promise.resolve(true));
}

async function readModeV3(key) {
    const appId = typeof handlers.getAppId === 'function' ? handlers.getAppId() : '';
    if (!appId || typeof fetch !== 'function') return null;
    try {
        const res = await fetch(`${HANDY_V3_BASE}/mode`, { method: 'GET', headers: v3Headers(appId, key) });
        let data = null;
        try { data = await res.json(); } catch (e) { data = null; }
        if (!res.ok && (res.status === 401 || res.status === 403)) { modeReadUnsupported = true; return null; }
        return parseModeRead(data);
    } catch (e) {
        return null;
    }
}

async function readModeV2(key) {
    try {
        const body = await handyRequest('/mode', { key, countFailure: false });
        return parseModeRead(body);
    } catch (e) {
        return null;
    }
}

// The action button's single click switches the device into its built-in
// pattern mode (HRPP). EdgeLoop does not intercept it: the mode is only
// noted for the session log, and the device is left as the button set it,
// as it was before this fork. Exported for tests.
export function notePatternModeFromEvents() {
    if (!handyConnected || !handyKey) return Promise.resolve(false);
    lastKnownMode = HANDY_MODE_HRPP;
    logHandy({ kind: 'mode', mode: HANDY_MODE_HRPP, source: 'events' });
    return Promise.resolve(false);
}

export async function checkPatternMode(key = handyKey, { force = false } = {}) {
    if (!handyConnected || !key) return false;
    const now = Date.now();
    if (!force && now - lastModeReadAt < MODE_READ_MS) return false;
    lastModeReadAt = now;
    let mode = modeReadUnsupported ? null : await readModeV3(key);
    if (mode === null) mode = await readModeV2(key);
    if (mode === null || !handyConnected || handyKey !== key) return false;
    if (mode !== lastKnownMode) {
        logHandy({ kind: 'mode', mode, previous: lastKnownMode });
        lastKnownMode = mode;
    }
    patternModeSeen = mode === HANDY_MODE_HRPP;
    return false;
}

function finiteRange(r) {
    return r && Number.isFinite(r.min) && Number.isFinite(r.max);
}

// Main dispatch entry point. strokeMin/strokeMax are physical sleeve percents
// that app.js has ALREADY mapped into the hardware envelope (engine.js does
// the mapping); the envelope arguments are used only to widen a too-narrow
// range in the right direction without leaving the user's bounds.
// `endMargin` is the wearer's end-stop margin in percent of travel (0 = off):
// it can only inset the normalised range, never widen it, so the envelope
// still bounds everything that reaches the device.
export function clearButtonHeldRange() {
    buttonHeldRange = null;
    pendingSpeedRead = null;
}

export function dispatchHandy(primarySpeed, strokeMin, strokeMax, force = false, envMin = 0, envMax = 100, endMargin = HANDY_DEFAULT_END_MARGIN) {
    if (!handyConnected || !handyKey) return;
    const now = Date.now();
    if (!force && (now - handyLastSend < VELOCITY_THROTTLE_MS)) return;
    handyLastSend = now;
    dispatchSequence += 1;

    const velocity = clampVelocity(primarySpeed);

    if (velocity === 0) {
        if (handyIsHampRunning || force || handyStartInFlight || handyMotionUnknown) {
            ownStopAt = Date.now();
            stopWithRetry(handyKey).catch(() => {});
            handyLastStrokeSent = { min: -1, max: -1 };
            deviceHeldRange = null;
        }
        return;
    }

    // A reconnect is stopping this device before replacing it: no motion.
    if (handySwitching) return;

    const range = applyEndMargin(normalizeSlideRange(strokeMin, strokeMax, envMin, envMax), endMargin);
    const rangeChanged = range.min !== handyLastStrokeSent.min || range.max !== handyLastStrokeSent.max;
    let rangeConfirmed = Promise.resolve(true);
    // The stroke range is sent when it changes (or on a forced dispatch, or
    // right after a button change was adopted). It is NOT refreshed every
    // second: that refresh put EdgeLoop's range back over a range the
    // wearer had just set with the up/down buttons, before the read-back
    // could adopt it, which made the button range creep back.
    const resend = strokeResendWanted;
    strokeResendWanted = false;
    if (buttonHeldRange) {
        // Keep the window the buttons set. The pattern stroke is not written
        // over it. After a pause or stop clears the last sent stroke, put the
        // button window back once, rather than EdgeLoop's pattern stroke.
        if (handyLastStrokeSent.min < 0) {
            handyLastStrokeSend = now;
            rangeConfirmed = sendSlide(buttonHeldRange);
        }
    } else if (force || resend || rangeChanged || handyLastStrokeSent.min < 0) {
        handyLastStrokeSend = now;
        rangeConfirmed = sendSlide(range);
    }

    // The power button stopped the device and paused the session; nothing
    // restarts it until the session is resumed.
    if (powerPausedDevice && sessionPaused()) return;
    powerPausedDevice = false;

    if (!handyIsHampRunning) {
        startHamp(velocity, rangeConfirmed);
    } else {
        sendVelocity(velocity);
    }
}

// Last-resort stop when the page goes away (pagehide / freeze): a plain
// request would be cancelled with the document, so the stop is sent with
// keepalive. The device is then treated as stopped so a page that comes
// back re-sends /hamp/start on its next tick. Returns whether a stop was
// sent. Never throws.
export function stopHandyOnUnload() {
    if (!handyConnected || !handyKey) return false;
    if (!(handyIsHampRunning || handyStartInFlight || handyMotionUnknown)) return false;
    const key = handyKey;
    commandGeneration += 1;
    handyIsHampRunning = false;
    handyMotionUnknown = false;
    handyLastVelocitySent = -1;
    handyLastStrokeSent = { min: -1, max: -1 };
    try {
        const pending = fetch(`${HANDY_API_BASE}/hamp/stop`, {
            method: 'PUT',
            headers: { 'X-Connection-Key': key },
            keepalive: true
        });
        if (pending && typeof pending.catch === 'function') pending.catch(() => {});
    } catch (e) {
        return false;
    }
    return true;
}

// The v2 spec has no battery endpoint. GET /info is the only place a level
// could appear; returns null when it does not.
export async function queryHandyBattery(key = handyKey) {
    try {
        const info = await handyRequest('/info', { key, countFailure: false });
        return parseBatteryLevel(info);
    } catch (e) {
        return null;
    }
}
