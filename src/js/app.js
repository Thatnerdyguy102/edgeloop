import { state, advancedSettings, SETTING_KEYS, SETTING_DEFAULTS } from './state.js';
import { MIRROR_SETTING_KEYS } from './peer-messages.js';
import {
    calculateEngineOutputs,
    resolveEngineMode,
    gameEdgeReleased,
    clampEdgeHoldPercent,
    clampSpeedBound,
    resolveEdgeTriggerHr,
    describeEdgeHoldPreview,
    micBoostReachesMotors,
    clampCrawlPercent
} from './engine.js';
import {
    KEYBIND_ACTIONS,
    KEYBIND_LABELS,
    defaultKeybinds,
    sanitizeKeybinds,
    describeBind,
    bindFromKey,
    bindFromPad,
    actionForKey,
    actionForPad,
    keyEventIsTyping
} from './keybinds.js';
import {
    NNN_STORAGE_KEY,
    freshNnn,
    sanitizeNnn,
    catchUpNnn,
    setNnnDates,
    describeNnn,
    nnnCalendar,
    addMissedDay,
    clearNnn,
    tickNnnHold,
    recordNnnEdge
} from './nnn.js';
import {
    ORGASM_BOOST_CAP,
    computeEffectiveCeiling,
    toHrCeiling,
    sanitizeHrLimits,
    parseSessionDuration,
    oracleTiming,
    rollOracleFate,
    tickEdgeTraining,
    clampTrainHoldSeconds,
    clampTrainEdges,
    survivalDrive,
    calibrationReading,
    ORGASM_SETTLE_SECONDS,
    clampOrgasmSettleSeconds,
    SURVIVAL_START_FLOOR,
    DEFAULT_MIN_HR,
    clampStallGuardSeconds,
    clampStallPauseSeconds,
    tickStallGuard,
    endgameKeepsOrgasmLatch,
    describeGameNotice,
    describeCutoffNotice,
    describeStallPauseNotice,
    activeDriveChips,
    sanitizeSessionLimits
} from './session-rules.js';
import { calibrationHandoffDecision, calibrationHandoffMessage } from './calibration-handoff.js';
import { safeGet, safeParse, safeSet, safeRemove, saveHistoryTrimmed } from './storage.js';
import { buildBackup, backupFilename, describeBackupExport, readBackup, describeBackupImport, mergeDeviceMaps, countDroppedOnMerge, pruneReservedKeys } from './backup.js';
import { applySettingSchema, sanitizeSetting } from './settings-schema.js';
import { createWriteCoalescer } from './write-coalescer.js';
import { planBannerUpdate, canClearBanner, hiddenBannerState, BANNER_OWNER_ANY } from './alert-banner.js';
import { pushSample, buildFunscripts, toFunscript } from './funscript.js';
import { createSessionLog, buildSessionExport, pauseReasonFromSource } from './session-telemetry.js';
import {
    createLiveCalibration, resetLiveCalibration, liveCalibrationDirty, liveCalibrationActive,
    syncLiveCalibration, appliedLiveHr, appliedLiveHrv, tunedHrv, setLiveCalibration,
    recordLiveSample, markLiveCalibration, saveLiveCalibration, discardLiveCalibration,
    describeLiveEvent, clampLiveEase, liveHrFloor, noteFalseEdge
} from './live-calibration.js';
import { formatLiveHr } from './hr-readout.js';
import {
    createHrvTracker,
    resetHrvTracker,
    restartHrvBaseline,
    pushRrIntervals,
    updateHrvState,
    hrvEdgeDecision,
    describeEdgeTrigger,
    edgeTriggerLabel,
    formatRmssd,
    clampHrvWindowSeconds,
    clampHrvThresholdPercent,
    clampHrvSustainSeconds,
    clampHrvBaselineSeconds,
    clampHrvBaselineMs,
    clampHrvWeight,
    resolveHrvCombine,
    resolveHrvDirection,
    clampHrvStrongAlonePercent,
    clampHrvSlightHrPercent,
    clampHrvSlightHrvPercent
} from './hrv.js';
import { FOCUS_LOST_TEXT, pageIsInFront } from './page-focus.js';
import { drawTelemetryChart, hrvGuideLevels, shouldDrawPullbackLine, watchChartResize } from './chart.js';
import { connectBleHeartRate, reconnectPermittedHeartRate, disconnectBle, isBleConnected, isBleReconnecting, bindBlePageLifecycle } from './hardware/ble.js';
import { describeBluetoothSupport, describeBleError } from './hardware/ble-protocol.js';
import { createHrWatchdog, clampStaleSeconds } from './hr-watchdog.js';
import {
    createHandySession, beginHandySession, endHandySession, setStartingIntensity, currentIntensity,
    intensityChanged, strokeChanged, adoptDeviceRange, mapStrokeToSessionRange, currentStroke, setStartingStroke,
    intensityForDeviceSpeed, intensityForPlaybackRate, setSessionIntensity, savedStartingValues, markSaved
} from './handy-session.js';
import { connectHandy, disconnectHandy, dispatchHandy, stopHandyOnUnload, handyConnected, setHandyHandlers, getHandyKey, getHandyInfo, clearButtonHeldRange, setHandyConnectionPreference, redecideStrokeControl, getHandyConnectionStatus } from './hardware/handy.js';
import { createHandyHsp } from './hardware/handy-hsp.js';
import { handyScriptRoute, resolveApplicationId, HANDY_APP_ID_STORAGE_KEY } from './hardware/handy-hsp-protocol.js';
import { normalizeEnvelope, applyEndMargin, clampEndMargin, normalizeSlideRange } from './hardware/handy-protocol.js';
import { RUIN_RIDE_SECONDS, RUIN_LOCK_SECONDS, calibrationPatternNote } from './patterns.js';
import { APP_VERSION, parseChangelog, GITHUB_CHANGELOG_URL, GITHUB_RELEASES_URL } from './version.js';
import { approachMultiplier } from './approach.js';
import { greenCommand, clearButtonLabel, CLEAR_BUTTON_TIP } from './session-commands.js';
import {
    FORCE_CANCEL_MS,
    sanitizeClimaxDrive,
    climaxDriveDiffers,
    policyFor,
    pushRelease
} from './climax-drive.js';
import { creepSettings, creepLimit, nextCreepExtra, playingIntensity, creepFrozen } from './intensity-creep.js';
import { nextRetryDelayMs } from './device-retry.js';
import {
    connectIntifaceServer,
    setIntifaceScriptFeed,
    disconnectIntiface,
    rescanIntiface,
    dispatchIntiface,
    stopAllIntiface,
    setAxisRole,
    setAxisMaxCap,
    setAxisInvert,
    setDeviceRotation,
    setAxisVibeMode,
    reverseIntifaceRotation,
    saveIntifaceConfig,
    testSingleAxis,
    isIntifaceConnected,
    isIntifaceScanning,
    getIntifaceStatus,
    countAssignedIntifaceDevices,
    intifaceDevices,
    DEFAULT_INTIFACE_URL,
    ALTERNATE_SECONDS_MIN,
    ALTERNATE_SECONDS_MAX,
    INTIFACE_STORAGE_KEY
} from './hardware/intiface.js';
import { PULSE_PERIODS_MS } from './hardware/vibe-pulse.js';
import {
    connectTCode,
    disconnectTCode,
    dispatchTCode,
    setTCodeScriptFeed,
    stopTCode,
    setTCodeHandlers,
    setAxisRole as setTCodeAxisRole,
    setAxisCap as setTCodeAxisCap,
    setAxisInvert as setTCodeAxisInvert,
    testAxis as testTCodeAxis,
    isTCodeConnected,
    isSerialSupported,
    getTCodeStatus,
    getTCodeDevice,
    countAssignedTCodeAxes,
    tcodeHasRole,
    TCODE_STORAGE_KEY
} from './hardware/tcode.js';
import {
    connectVacuglide,
    disconnectVacuglide,
    dispatchVacuglide,
    attachVacuglideToPage,
    setVacuglideHandlers,
    isVacuglideConnected,
    isVacuglideValveOpen,
    isVacuglideWatching,
    getValvePulse,
    pulseValve
} from './hardware/vacuglide.js';
import {
    sanitizeDeviceToken,
    sanitizeVacuglideRole,
    vacuglideSpeedFor,
    VACUGLIDE_TOKEN_STORAGE_KEY,
    pulseSecondsToMs,
    clampSpeedCap
} from './hardware/vacuglide-protocol.js';
import { describeSerialSupport } from './hardware/tcode-protocol.js';
import {
    initHostPeer,
    initRemotePeer,
    broadcastPeerTelemetry,
    sendPeerCommand,
    pruneStalePeers,
    getPeerCounts,
    peerLibraryAvailable
} from './webrtc.js';
import {
    cancelSpeech,
    speakNow,
    speakPrompt,
    setMindgamePrompt,
    setVoiceLinesShown,
    startMicMonitor,
    stopMicMonitor,
    sampleMicLevel,
    clearMicBoost,
    listSpeechVoices,
    clampMicGate,
    clampMicBoostBpm,
    micBoostFromLevel,
    micBoostedHr
} from './voice.js';
import {
    VOICE_CUE_CATALOG,
    mergeVoiceCues,
    resolveVoiceCue,
    applyImportedCues,
    describeImport,
    voiceImportAlert,
    parseVoiceCuesText,
    serializeVoiceCues,
    clampEncourageSeconds
} from './voice-cues.js';
import { createScriptFeed } from './player/script-feed.js';
import { createPlayer } from './player/player.js';
import { sanitizeScriptSettings, describeScriptPhase, edgeActionPausesVideo, sessionTargetForVideo, complementSecondary, scriptMotion, secondaryFromScript, climaxApproach, boostedAllowance, scriptExpand, clampClimaxSeconds, clampClimaxPhaseSeconds, DEFAULT_CLIMAX_RAMP_SECONDS, DEFAULT_CLIMAX_EASE_SECONDS } from './player/script-governor.js';
import { offsetFor, rememberOffset, readOffsets, climaxMarksFor, rememberClimaxMarks, readClimaxMarks, describeVideoStall, describePlayerHardwareWait, videoCoupled, OFFSET_NUDGE_MS, SCRIPT_OFFSETS_STORAGE_KEY, SCRIPT_CLIMAX_STORAGE_KEY, BEAT_SYNC_CONSENT_KEY, BEAT_SYNC_STORAGE_KEY, BEAT_SYNC_CONSENT_TEXT } from './player/player-rules.js';
import { rhythmAt, hampTarget } from './player/script-rhythm.js';
import { posAt } from './player/script-track.js';
import { effectiveInvert } from './player/script-shaper.js';

// Load persisted settings. The old 15/85 default envelope is migrated to
// 0/100 exactly once (flagged), so a user who deliberately types 15/85 later
// keeps it.
const storedSettings = safeParse('edgeloop_advanced_settings', null);
if (storedSettings && typeof storedSettings === 'object' && !Array.isArray(storedSettings)) {
    const parsed = storedSettings;
    let migrated = false;
    // Only a store that has never seen the migration runs it. A file can
    // carry `envelopeMigrated: false`, and re-running the migration on that
    // would wipe a 15/85 envelope the user had just restored - then write
    // the flag back and do it again to the next file.
    if (!Object.prototype.hasOwnProperty.call(parsed, 'envelopeMigrated')) {
        if (parsed.handyHwMin === 15 && parsed.handyHwMax === 85) {
            parsed.handyHwMin = 0;
            parsed.handyHwMax = 100;
        }
        parsed.envelopeMigrated = true;
        migrated = true;
    }
    // Before the explicit "At the ceiling" control, crawl was implied by the
    // stall guard toggle: keep whatever behaviour the user effectively had.
    if (parsed.ceilingBehaviour !== 'stop' && parsed.ceilingBehaviour !== 'crawl') {
        parsed.ceilingBehaviour = parsed.stallGuard === false ? 'stop' : 'crawl';
        migrated = true;
    }
    // Old builds stored an offset (0-15 meaning 100-115% of Climax HR).
    if (!Number.isFinite(Number(parsed.edgeHoldPercent))) {
        const old = Number(parsed.edgeOvershootPercent);
        parsed.edgeHoldPercent = (Number.isFinite(old) && old >= 0 && old <= 20)
            ? 100 + Math.round(old)
            : 100;
        migrated = true;
    }
    // The offset used to be a separate number. A file from that build gets
    // a dual-stim max of (single max minus that offset) the first time it
    // is opened, then the offset itself is dropped.
    if (parsed.dualMaxHr == null || parsed.dualMaxHr === '') {
        const max = Number(parsed.maxHr);
        const base = Number.isFinite(max) ? max : 140;
        const dampen = parsed.dualDampening === false ? 0 : (Number(parsed.dualDampeningBpm) || 15);
        parsed.dualMaxHr = Math.max(DEFAULT_MIN_HR + 1, Math.round(base - dampen));
        migrated = true;
    }
    delete parsed.dualDampening;
    delete parsed.dualDampeningBpm;
    Object.assign(advancedSettings, parsed);
    if (migrated) persistSettings();
}
setHandyConnectionPreference(advancedSettings.handyConnection);

// Heart-rate signal watchdog (hr-watchdog.js). Its clocks are reset on BLE
// connect and when the simulator is engaged, never on START / RESUME: a
// session may only start or resume on a fresh valid reading, so the clocks
// must tell the truth at that moment. Its settings mirror the Guards tab and
// are re-applied after load, apply and import.
const hrWatchdog = createHrWatchdog();
function syncWatchdogSettings() {
    // The two values themselves are bounded by the schema (the single place
    // every Session Setup field is checked); this only hands them to the
    // watchdog. It used to coerce them itself with `!== false`, which read
    // the string 'false' from a hand-edited file as TRUE and auto-resumed a
    // session the watchdog had paused.
    applySettingSchema(advancedSettings);
    hrWatchdog.configure({
        staleMs: advancedSettings.hrStaleSeconds * 1000,
        autoResume: advancedSettings.hrAutoResume
    });
}
// Every Session Setup field, checked the same way wherever it enters -
// typed, loaded from storage on boot, or restored from a file. One
// sanitizer per field lives in settings-schema.js, and a field with no
// sanitizer is a failing test rather than a value nothing bounds: that was
// how `gammaCurve`, which has no control at all and is read straight into
// the engine, could be set to 200 by a one-field imported file and stop the
// engine backing off as the pulse climbed.
function syncGuardSettings() {
    const corrected = applySettingSchema(advancedSettings);
    // The cross-field rules run after the per-field pass: the HR pair, the
    // duration window and the Endgame Trigger depend on each other, and a
    // stored pair is reconciled exactly as a typed one is - a hand-edited
    // store cannot raise the ceiling.
    const limits = sanitizeSessionLimits(advancedSettings);
    for (const [name, value] of Object.entries(limits)) {
        if (JSON.stringify(advancedSettings[name]) !== JSON.stringify(value) && !corrected.includes(name)) {
            corrected.push(name);
        }
        advancedSettings[name] = value;
    }
    // What the pass had to change, for the import to report honestly.
    return corrected;
}
syncWatchdogSettings();
syncGuardSettings();
hrWatchdog.reset(Date.now());

// Live funscript sample buffer: one 4 Hz timeline of { at, speed, secondary,
// strokeMin, strokeMax }. Both channel scripts are built from it on export.
let funscriptSamples = [];
let funscriptSessionStart = 0;

// Query string check for remote controller
const urlParams = new URLSearchParams(window.location.search);
const partnerRoom = urlParams.get('partner');
const viewerRoom = urlParams.get('group_sub');
const mirrorRoom = urlParams.get('vr');
// ?partner= opens a remote CONTROLLER (transport, orgasm and mode commands).
// ?vr= opens a full-control mirror for a headset. It can ask the host to
// reconnect a paired sensor, but it cannot show the host's Bluetooth chooser.
// ?group_sub= opens a read-only VIEWER. All three render the host's telemetry
// and run no engine, watchdog or hardware of their own.
export const isRemoteMirror = Boolean(mirrorRoom);
export const isRemoteController = !isRemoteMirror && Boolean(partnerRoom);
export const isRemoteViewer = !isRemoteMirror && !isRemoteController && Boolean(viewerRoom);
const isRemotePage = isRemoteController || isRemoteViewer || isRemoteMirror;
const SESSION_LOG_KEY = 'edgeloop_session_log';
const sessionLog = createSessionLog();
let sessionLogOptIn = safeParse(SESSION_LOG_KEY, false) === true;
const liveCalibration = createLiveCalibration();
let liveCalibrationMessage = '';
// A remote Pause sets this before the transport click, so the log can tell
// a partner's pause from the button on this page.
let pendingPauseReason = '';

// Off until the person running the session turns it on. A remote page does
// not record: it is watching someone else's session.
function sessionLogWanted() {
    return !isRemotePage && sessionLogOptIn;
}
let player = null;
let secondaryTrack = null;
let loadedClimaxMarks = [];
const scriptFeed = isRemotePage ? null : createScriptFeed();
if (scriptFeed) {
    setIntifaceScriptFeed(scriptFeed);
    setTCodeScriptFeed(scriptFeed);
}
const handyHsp = (!isRemotePage && scriptFeed) ? createHandyHsp({
    feed: scriptFeed,
    getKey: () => getHandyKey(),
    getAppId: () => resolveApplicationId(safeGet(HANDY_APP_ID_STORAGE_KEY, '') || ''),
    handlers: {
        onPause: (reason) => triggerDisconnectAlert(reason, 'handy'),
        onOffline: (reason) => triggerDisconnectAlert(reason || 'The Handy went offline.', 'handy'),
        onDeviceStroke: (device, sent) => adoptHandyHspStroke(device, sent),
        onPatternMode: () => { handyPatternButton(); },
        onPowerButton: () => handyPowerButton('beat-sync'),
        onLog: (type, data) => logBeatSyncEvent(type, data),
        onDeviceRate: (rate) => adoptHandyRate(rate)
    }
}) : null;
let handyHspReleasing = null;
const remoteRoom = isRemoteMirror ? mirrorRoom : (isRemoteController ? partnerRoom : viewerRoom);
const remoteRoleLabel = isRemoteMirror ? '1:1 Controller' : (isRemoteViewer ? 'Viewer' : 'Remote Controller');
// Set when the host link died (peer close / error / silent telemetry).
let remoteLinkLost = false;

// Header badge on a remote page: "Viewer · Live", "Remote Controller · Disconnected"...
let remoteRoleSuffix = '';
function setRemoteRoleStatus(suffix) {
    remoteRoleSuffix = suffix || '';
    const role = document.getElementById('roleIndicator');
    if (role) role.textContent = suffix ? `${remoteRoleLabel} · ${suffix}` : remoteRoleLabel;
    applyHeaderLabels();
}

// Title buttons keep their words only while the name and the buttons fit
// on one row with a gap. Narrower than that, they are icons, before the
// words can sit on the name.
function applyHeaderLabels() {
    const header = document.getElementById('appHeader');
    const tools = document.getElementById('headerTools');
    const brand = header && header.firstElementChild;
    if (!header || !tools || !brand) return;
    const probe = tools.cloneNode(true);
    probe.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    probe.querySelectorAll('.header-label').forEach((el) => {
        el.style.display = 'inline';
    });
    probe.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;width:max-content;flex-wrap:nowrap;';
    header.appendChild(probe);
    const need = probe.getBoundingClientRect().width;
    probe.remove();
    const gap = parseFloat(getComputedStyle(header).columnGap) || 0;
    const slack = 20;
    const available = header.clientWidth - brand.getBoundingClientRect().width - gap - slack;
    header.classList.toggle('header-labels', need <= available + 0.5);
}

if (document.getElementById('appHeader')) {
    applyHeaderLabels();
    const headerFit = new ResizeObserver(() => applyHeaderLabels());
    headerFit.observe(document.getElementById('appHeader'));
    const headerBrand = document.getElementById('appHeader').firstElementChild;
    if (headerBrand) headerFit.observe(headerBrand);
    document.fonts?.ready?.then(() => applyHeaderLabels());
}

if (isRemotePage) {
    const role = document.getElementById('roleIndicator');
    if (role) {
        role.className = isRemoteViewer
            ? "text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-900 text-sky-200 uppercase"
            : isRemoteMirror
                ? "text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-900 text-emerald-200 uppercase"
                : "text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-900 text-purple-200 uppercase";
    }
    setRemoteRoleStatus('Connecting');
    const hrTag = document.getElementById('hrWarningTag');
    if (hrTag) hrTag.textContent = "WEARER TELEMETRY";
}

// Master DOM Elements
const playPauseBtn = document.getElementById('sessionPlayPauseBtn');
const playPauseText = document.getElementById('playPauseText');
const playPauseIcon = document.getElementById('playPauseIcon');
const stopBtn = document.getElementById('sessionStopBtn');
const resetBtn = document.getElementById('sessionResetBtn');
const cameEarlyBtn = document.getElementById('cameEarlyBtn');
const orgasmBtn = document.getElementById('orgasmBtn');
const orgasmBtnText = document.getElementById('orgasmBtnText');
const SHOW_IDLE_CONTROLS_KEY = 'edgeloop_show_idle_controls';
state.showIdleControls = safeGet(SHOW_IDLE_CONTROLS_KEY, '') === 'yes';

// Age Verification Handlers
const ageOverlay = document.getElementById('ageOverlay');
if (safeGet('edgeloop_age_verified') === 'true' && ageOverlay) {
    ageOverlay.classList.add('hidden');
}
document.getElementById('ageConfirmBtn')?.addEventListener('click', () => {
    safeSet('edgeloop_age_verified', 'true');
    if (ageOverlay) ageOverlay.classList.add('hidden');
});
document.getElementById('ageDenyBtn')?.addEventListener('click', () => {
    window.location.href = 'https://www.google.com';
});

// Guide Wizard (3-step setup)
let wizardStepIndex = 0;
const wizardOverlay = document.getElementById('wizardOverlay');

function markWizardSeen() {
    safeSet('edgeloop_wizard_seen', 'true');
}

function renderWizardStep() {
    document.querySelectorAll('.wizard-pane').forEach((pane, idx) => {
        pane.classList.toggle('hidden', idx !== wizardStepIndex);
    });
    document.querySelectorAll('.wizard-dot').forEach((dot, idx) => {
        dot.className = idx === wizardStepIndex
            ? 'wizard-dot h-1.5 w-6 rounded-full bg-purple-500'
            : 'wizard-dot h-1.5 w-6 rounded-full bg-slate-700';
    });
    const backBtn = document.getElementById('wizardBackBtn');
    const nextBtn = document.getElementById('wizardNextBtn');
    if (backBtn) backBtn.classList.toggle('hidden', wizardStepIndex === 0);
    if (nextBtn) nextBtn.textContent = wizardStepIndex >= 2 ? 'Get Started' : 'Next';
    if (wizardStepIndex === 2) {
        const single = document.getElementById('wizardSingleMax');
        const dual = document.getElementById('wizardDualMax');
        const max = document.getElementById('maxHr');
        const dualMax = document.getElementById('dualMaxHr');
        const resting = document.getElementById('wizardMinHr');
        const min = document.getElementById('minHr');
        if (resting && min) resting.value = min.value;
        if (single && max) single.value = max.value;
        if (dual && dualMax) dual.value = dualMax.value;
    }
}

function openWizard() {
    wizardStepIndex = 0;
    renderWizardStep();
    wizardOverlay?.classList.remove('hidden');
}

function closeWizard() {
    wizardOverlay?.classList.add('hidden');
    markWizardSeen();
}

window.dismissWizard = closeWizard;

document.getElementById('guideBtn')?.addEventListener('click', openWizard);
document.getElementById('wizardSkipBtn')?.addEventListener('click', closeWizard);
document.getElementById('wizardBackBtn')?.addEventListener('click', () => {
    wizardStepIndex = Math.max(0, wizardStepIndex - 1);
    renderWizardStep();
});
document.getElementById('wizardNextBtn')?.addEventListener('click', () => {
    if (wizardStepIndex >= 2) {
        closeWizard();
        return;
    }
    wizardStepIndex += 1;
    renderWizardStep();
});

function maybeShowFirstRunWizard() {
    const ageOk = safeGet('edgeloop_age_verified') === 'true';
    const seen = safeGet('edgeloop_wizard_seen') === 'true';
    if (ageOk && !seen) openWizard();
}

document.getElementById('ageConfirmBtn')?.addEventListener('click', () => {
    if (location.protocol === 'file:') return;
    // The wizard walks the host through pairing hardware; a partner or viewer
    // page has none.
    if (isRemotePage) return;
    setTimeout(maybeShowFirstRunWizard, 50);
});

// Disconnect / Watchdog Alert Banner
//
// One banner carries every report, so it is ranked (see alert-banner.js): an
// advisory can never overwrite a safety report, and a banner is only hidden
// again by whoever raised it or by the wearer.
let bannerState = hiddenBannerState();

document.getElementById('dismissBannerBtn')?.addEventListener('click', () => {
    hideAlertBanner(BANNER_OWNER_ANY);
});

function showAlertBanner(message, { severity = 'safety', source = 'device' } = {}) {
    const banner = document.getElementById('disconnectBanner');
    const msg = document.getElementById('disconnectMsg');
    bannerState = planBannerUpdate(bannerState, { message, severity, source });
    if (msg) msg.textContent = bannerState.text;
    if (banner) banner.classList.remove('hidden');
}

function reviseAlertBanner(message, { severity = 'safety', source = 'device' } = {}) {
    showAlertBanner(message, { severity, source });
}

function hideAlertBanner(owner) {
    if (!canClearBanner(bannerState, owner)) return;
    bannerState = hiddenBannerState();
    document.getElementById('disconnectBanner')?.classList.add('hidden');
}

function triggerDisconnectAlert(message, source = 'device') {
    showAlertBanner(message, { severity: 'safety', source });
    const reason = pauseReasonFromSource(source) || 'device';
    if (pauseSession(null, reason)) syncTelemetry();
    else if (state.sessionStatus === 'PAUSED' && state.pauseReason !== reason) {
        // Already stopped, and a second fault explains it better than the first.
        state.pauseReason = reason;
        captureSessionLog();
        syncTelemetry();
    }
    checkReadiness();
}

// Pause a RUNNING or RAMPDOWN session, remembering which one so RESUME goes
// back into the rampdown where it left off. Motors are stopped immediately.
// `source` is the pause reason stored in the session log.
// Returns false when there was nothing to pause.
function pauseSession(voiceText = 'Paused.', source = 'button') {
    if (state.sessionStatus !== 'RUNNING' && state.sessionStatus !== 'RAMPDOWN') return false;
    state.resumeStatus = state.sessionStatus;
    state.sessionStatus = 'PAUSED';
    state.pauseReason = pauseReasonFromSource(source) || 'button';
    // An edged stop is a pause the wearer asked for so the edge can be
    // counted. It does not add to the pause total.
    if (state.pauseReason !== 'edged') state.pausePendingCount = true;
    else state.pausePendingCount = false;
    clearIntensityCreep();
    renderTransport('PAUSED');
    clearMicBoost(state);
    dispatchHardware(0, 0, 0, 100, true);
    if (player && player.isPlaying()) player.pause();
    if (voiceText) cueVoice('paused');
    captureSessionLog();
    return true;
}

// Put the transport button into the look for `status`. Shared by start,
// pause, stop / reset and the remote controller's telemetry renderer.
function renderTransport(status) {
    paintEdgedButton();
    if (!playPauseBtn) return;
    playPauseBtn.disabled = false;
    if (status === 'RUNNING' || status === 'RAMPDOWN') {
        if (playPauseText) playPauseText.textContent = "PAUSE";
        if (playPauseIcon) playPauseIcon.innerHTML = `<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>`;
        playPauseBtn.className = "flex-1 bg-rose-600 hover:bg-rose-500 text-white font-bold py-3 px-3 rounded-xl text-xs sm:text-sm transition tracking-wide flex justify-center items-center gap-1.5 shadow-lg shadow-rose-950/40 cursor-pointer";
    } else if (status === 'PAUSED') {
        if (playPauseText) playPauseText.textContent = "END SESSION";
        if (playPauseIcon) playPauseIcon.innerHTML = `<path d="M6 6h12v12H6z"/>`;
        playPauseBtn.className = "flex-1 bg-rose-600 hover:bg-rose-500 text-white font-bold py-3 px-3 rounded-xl text-xs sm:text-sm transition tracking-wide flex justify-center items-center gap-1.5 shadow-lg shadow-rose-950/40 cursor-pointer";
    } else {
        if (playPauseText) playPauseText.textContent = "START SESSION";
        if (playPauseIcon) playPauseIcon.innerHTML = `<path d="M8 5v14l11-7z"/>`;
        playPauseBtn.className = "flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 px-3 rounded-xl text-xs sm:text-sm transition tracking-wide flex justify-center items-center gap-1.5 shadow-lg shadow-emerald-950/40 cursor-pointer";
    }
    paintSessionControls();
    paintPlayerChannels();
}

function paintEdgedButton() {
    const btn = document.getElementById('edgedBtn');
    if (!btn) return;
    const calibrating = state.activeMode === 'calibrate';
    btn.title = calibrating
        ? 'You are on the edge. Locks this exact heart rate and switches this session to Live Edge.'
                    : 'Stop and count an edge the pulse has not reached. Counts for NNN. Does not add a pause.';
}

function showEdgeSource(source) {
    state.lastEdgeSource = source || '';
    const el = document.getElementById('edgeSourceText');
    if (!el) return;
    const label = edgeTriggerLabel(source);
    el.textContent = label ? `Last edge: ${label}` : '';
    el.classList.toggle('hidden', !label);
}

function commitEdge({ countNnn = true, source = '' } = {}) {
    clearIntensityCreep();
    state.edges += 1;
    if (source) showEdgeSource(source);
    const edgeEl = document.getElementById('edgeCount');
    if (edgeEl) edgeEl.textContent = state.edges;
    reverseIntifaceRotation('edge');
    cueVoice('edge');
    if (countNnn && state.gameMode === 'nnn' && nnnState.holdSeconds <= 0) noteNnnEdge();
}

// The pulse never reached the mark, usually because the session was paused
// first. One tap records that edge. A crossing the engine already counted
// is left alone.
function countManualEdge() {
    if (isRemoteViewer || isRemoteController) return;
    const live = state.sessionStatus === 'RUNNING' || state.sessionStatus === 'PAUSED' || state.sessionStatus === 'RAMPDOWN';
    if (!live || state.settleSecondsLeft > 0 || state.isEdged) return false;
    state.isEdged = true;
    state.manualEdgeSlow = true;
    state.manualEdgeHoldUntil = Date.now() + 5000;
    commitEdge({ countNnn: false, source: 'manual' });
    if (state.gameMode === 'nnn') noteNnnEdge();
    syncTelemetry();
    return true;
}

// Grey out the transport with a reason while the hardware is not ready.
function renderTransportWaiting(reason) {
    paintEdgedButton();
    if (!playPauseBtn) return;
    if (state.sessionStatus === 'PAUSED') {
        playPauseBtn.disabled = false;
        if (playPauseText) playPauseText.textContent = 'END SESSION';
        if (playPauseIcon) playPauseIcon.innerHTML = `<path d="M6 6h12v12H6z"/>`;
        playPauseBtn.className = "flex-1 bg-rose-600 hover:bg-rose-500 text-white font-bold py-3 px-3 rounded-xl text-xs sm:text-sm transition tracking-wide flex justify-center items-center gap-1.5 shadow-lg shadow-rose-950/40 cursor-pointer";
        paintSessionControls(reason);
        paintPlayerChannels();
        return;
    }
    playPauseBtn.disabled = true;
    if (playPauseText) playPauseText.textContent = reason;
    playPauseBtn.className = "flex-1 bg-slate-800 text-slate-500 font-bold py-3 px-3 rounded-xl text-xs sm:text-sm transition tracking-wide flex justify-center items-center gap-1.5 border border-slate-700/50 cursor-not-allowed";
    paintSessionControls();
    paintPlayerChannels();
}

const CLEAR_CLASS = 'bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 px-3 rounded-xl text-xs transition cursor-pointer';
const EARLY_AMBER = 'bg-amber-950/60 hover:bg-amber-900 border border-amber-800 text-amber-300 font-bold rounded-xl p-1.5 transition text-xs flex flex-col items-center justify-center cursor-pointer';
const EARLY_SOFT = 'bg-rose-950/60 hover:bg-rose-900 border border-rose-800 text-rose-300 font-bold rounded-xl p-1.5 transition text-xs flex flex-col items-center justify-center cursor-pointer';
const EARLY_SOLID = 'bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl p-1.5 transition text-xs flex flex-col items-center justify-center cursor-pointer shadow-lg shadow-rose-950/40';
const CLIMAX_SOLID = 'bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-xl p-1.5 transition text-xs flex flex-col items-center justify-center cursor-pointer shadow-lg shadow-sky-950/40';
const FORCE_IDLE = 'bg-violet-600 hover:bg-violet-500 text-white font-bold rounded-xl p-1.5 transition text-xs flex flex-col items-center justify-center cursor-pointer shadow-lg shadow-violet-950/30 disabled:opacity-40 disabled:cursor-not-allowed';
const FORCE_ON = 'bg-violet-500 text-white font-bold rounded-xl p-1.5 transition text-xs flex flex-col items-center justify-center animate-pulse cursor-pointer shadow-lg shadow-violet-950/40';

function climaxDrive() {
    return sanitizeClimaxDrive(advancedSettings);
}

function paintRecap() {
    const el = document.getElementById('sessionRecapStats');
    const recap = state.recap;
    if (!el || !recap) return;
    const seconds = Math.max(0, Math.round(Number(recap.seconds) || 0));
    const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
    const secs = String(seconds % 60).padStart(2, '0');
    el.textContent = `${mins}:${secs} · ${recap.edges || 0} edges · ${recap.pauses || 0} pauses · ${recap.climaxes || 0} climaxes · ${recap.cameEarly || 0} early`;
    const logBtn = document.getElementById('recapLogBtn');
    if (logBtn && isRemotePage) {
        logBtn.disabled = true;
        logBtn.title = 'The log downloads on the device that holds the toys.';
    }
}

function paintClearFace(resumeWait) {
    const clear = document.getElementById('clearBtn');
    if (!clear) return;
    const action = currentGreenDecision().action;
    const face = clearButtonLabel(action);
    const hide = !controlsWanted();
    const nextClass = hide ? `${CLEAR_CLASS} hidden` : CLEAR_CLASS;
    if (clear.className !== nextClass) clear.className = nextClass;
    if (clear.textContent !== face) clear.textContent = face;
    let wait = '';
    if (action === 'resume') {
        const reason = resumeWait !== undefined && resumeWait !== null
            ? resumeWait
            : (isRemotePage ? '' : (transportWaitingReason() || ''));
        wait = reason || '';
    }
    if (!isRemoteViewer) clear.disabled = Boolean(wait);
    const tip = wait ? `${wait}\n\n${CLEAR_BUTTON_TIP}` : CLEAR_BUTTON_TIP;
    if (clear.title !== tip) clear.title = tip;
}

function paintIdleControlsToggle() {
    const btn = document.getElementById('idleControlsToggle');
    const live = sessionIsLive();
    if (btn) {
        btn.classList.toggle('hidden', live);
        btn.setAttribute('aria-checked', state.showIdleControls === true ? 'true' : 'false');
    }
    const row = document.getElementById('sessionTransport')?.firstElementChild;
    if (row) {
        if (live) row.removeAttribute('data-idle-row');
        else row.dataset.idleRow = controlsWanted() ? 'open' : 'only';
    }
    if (playPauseBtn) playPauseBtn.style.gridColumn = '';
}

function paintSessionControls(resumeWait) {
    const show = controlsWanted();
    const recapOn = state.sessionStatus === 'IDLE' && state.recap;
    stopBtn?.classList.add('hidden');
    const edged = document.getElementById('edgedBtn');
    const hideIdle = !show;
    edged?.classList.toggle('hidden', hideIdle);
    cameEarlyBtn?.classList.toggle('hidden', hideIdle);
    orgasmBtn?.classList.toggle('hidden', hideIdle);
    document.getElementById('sessionRecap')?.classList.toggle('hidden', !recapOn);
    if (recapOn) paintRecap();
    paintClearFace(resumeWait);
    paintIdleControlsToggle();
    paintClimaxButtons();
    if (isRemoteViewer) lockViewerControls();
}

document.getElementById('idleControlsToggle')?.addEventListener('click', () => {
    state.showIdleControls = state.showIdleControls !== true;
    safeSet(SHOW_IDLE_CONTROLS_KEY, state.showIdleControls ? 'yes' : 'no');
    paintSessionControls();
});
const idleControlsToggle = document.getElementById('idleControlsToggle');
if (idleControlsToggle) idleControlsToggle.setAttribute('aria-checked', state.showIdleControls === true ? 'true' : 'false');

function climaxSplitNow() {
    if (isRemotePage) return state.remoteClimaxSplit === true;
    return climaxDriveDiffers(climaxDrive());
}

function paintCameEarlyChrome(kind) {
    if (!cameEarlyBtn) return;
    const hidden = cameEarlyBtn.classList.contains('hidden');
    cameEarlyBtn.className = kind === 'climax' ? CLIMAX_SOLID : kind === 'solid' ? EARLY_SOLID : kind === 'soft' ? EARLY_SOFT : EARLY_AMBER;
    cameEarlyBtn.classList.toggle('hidden', hidden);
    const kicker = document.getElementById('cameEarlyKicker');
    if (kicker) {
        kicker.className = kind === 'climax'
            ? 'text-[8px] text-sky-100 font-semibold uppercase'
            : kind === 'amber'
            ? 'text-[8px] text-amber-400 font-semibold uppercase'
            : 'text-[8px] text-rose-100 font-semibold uppercase';
    }
}

function paintForceButton() {
    if (!orgasmBtn) return;
    const hidden = orgasmBtn.classList.contains('hidden');
    const phase = state.orgasmPhase || 'off';
    const on = Boolean(state.orgasmMode) && phase !== 'climax';
    orgasmBtn.disabled = phase === 'climax';
    if (orgasmBtnText) orgasmBtnText.textContent = on ? 'Forcing...' : 'Force Orgasm';
    orgasmBtn.className = on ? FORCE_ON : FORCE_IDLE;
    orgasmBtn.classList.toggle('hidden', hidden);
}

function paintClimaxButtons() {
    if (!cameEarlyBtn || !orgasmBtn) return;
    const show = controlsWanted();
    const phase = state.orgasmPhase || 'off';
    const split = climaxSplitNow();
    const finishing = !isRemotePage && (state.activeMode === 'survival' || state.activeMode === 'calibrate');
    const hideEarly = !show || (phase === 'push' && !split && !finishing);
    cameEarlyBtn.classList.toggle('hidden', hideEarly);
    const kicker = document.getElementById('cameEarlyKicker');
    const label = document.getElementById('cameEarlyLabel');
    if (phase === 'climax') {
        if (kicker) kicker.textContent = 'Climax';
        if (label) label.textContent = 'End climax';
        cameEarlyBtn.title = 'The climax stretch is over. Return to the pattern.';
        paintCameEarlyChrome('climax');
    } else if (phase === 'push' && split && !finishing) {
        if (kicker) kicker.textContent = 'Now';
        if (label) label.textContent = 'Climax';
        cameEarlyBtn.title = 'The push went over. Switch to the climax behavior and count it.';
        paintCameEarlyChrome('climax');
    } else if (!finishing) {
        if (phase !== 'push') {
            if (kicker) kicker.textContent = 'Accidental';
            if (label) label.textContent = 'Came Early';
            cameEarlyBtn.title = 'Log accidental release so local learning engine tightens limits next time.';
        }
        paintCameEarlyChrome('amber');
        if (cameEarlyArmed()) {
            if (kicker) kicker.textContent = 'Confirm';
            if (label) label.textContent = 'Came early?';
            cameEarlyBtn.title = 'Tap this button again to log it. Waiting a few seconds cancels the question.';
        }
    } else {
        paintCameEarlyChrome('soft');
    }
    paintForceButton();
}

function notePauseResume() {
    if (!state.pausePendingCount) return;
    state.pausePendingCount = false;
    state.pauses += 1;
    const pauseEl = document.getElementById('pauseCount');
    if (pauseEl) pauseEl.textContent = String(state.pauses);
}

function countClimax() {
    state.climaxes = (state.climaxes || 0) + 1;
    const climaxEl = document.getElementById('climaxCount');
    if (climaxEl) climaxEl.textContent = String(state.climaxes);
}

function climaxExitNow() {
    const selected = document.getElementById('climaxExitSelect')?.value;
    if ((selected === 'drop' || selected === 'ease') && !isRemotePage) {
        if (advancedSettings.climaxExit !== selected) advancedSettings.climaxExit = selected;
        return selected;
    }
    return climaxDrive().climaxExit;
}

function leaveClimaxPhase(exit) {
    state.orgasmPhase = 'off';
    state.orgasmArmedAt = 0;
    if (exit === 'drop') setOrgasmMode(false, { settle: false, voice: true });
    else setOrgasmMode(false, { settle: true, voice: true });
    paintClimaxButtons();
}

// Flag a numeric input as invalid (red border) or restore its normal border.
function markInputValidity(input, ok) {
    if (!input) return;
    // A ring plus tinted background, so the flag is visible even on the
    // Climax HR input whose focus border is already rose.
    input.classList.toggle('border-rose-500', !ok);
    input.classList.toggle('ring-1', !ok);
    input.classList.toggle('ring-rose-500', !ok);
    input.classList.toggle('bg-rose-950/40', !ok);
    input.classList.toggle('border-slate-700', ok);
    if (ok) input.removeAttribute('aria-invalid');
    else input.setAttribute('aria-invalid', 'true');
}

// Read and validate the typed Resting / Climax HR. A field that does not
// parse keeps the last known-good value and is flagged, so garbage can never
// raise the ceiling.
function readHrLimits() {
    const minInput = document.getElementById('minHr');
    const maxInput = document.getElementById('maxHr');
    const dualInput = document.getElementById('dualMaxHr');
    const limits = sanitizeHrLimits(minInput?.value, maxInput?.value, state.lastGoodHrLimits || {});
    const dualRaw = toHrCeiling(dualInput?.value) ?? NaN;
    const dualFallback = Number.isFinite(state.lastGoodHrLimits?.dualMaxHr)
        ? state.lastGoodHrLimits.dualMaxHr
        : (advancedSettings.dualMaxHr || 125);
    const dualOk = Number.isFinite(dualRaw) && dualRaw > limits.minHr && dualRaw <= 250;
    limits.dualMaxHr = dualOk ? dualRaw : dualFallback;
    if (!dualOk && dualInput && String(dualInput.value).trim() !== '') limits.invalid.push('dual');
    if (limits.valid && dualOk) {
        state.lastGoodHrLimits = { minHr: limits.minHr, maxHr: limits.maxHr, dualMaxHr: limits.dualMaxHr };
    }
    markInputValidity(minInput, !limits.invalid.includes('min'));
    markInputValidity(maxInput, !limits.invalid.includes('max'));
    markInputValidity(dualInput, !limits.invalid.includes('dual'));
    return limits;
}

function setBadgeState(type, status, nameLabel, batteryLabel = null) {
    const card = document.getElementById(`card${type}`);
    const dot = document.getElementById(`dot${type}`);
    const text = document.getElementById(`badge${type}Text`);
    const batBadge = document.getElementById(`badge${type}Battery`);

    if (text) text.textContent = nameLabel;
    if (batBadge) {
        if (batteryLabel) {
            batBadge.textContent = batteryLabel;
            batBadge.classList.remove('hidden');
        } else {
            batBadge.classList.add('hidden');
        }
    }

    if (card) card.dataset.link = status;
    if (card && dot) {
        if (status === 'connected') {
            card.className = "text-left p-2 rounded-xl bg-emerald-950/20 border border-emerald-800/80 hover:border-emerald-600 transition flex items-start gap-2 cursor-pointer min-w-0";
            dot.className = "h-2 w-2 rounded-full bg-emerald-400 animate-pulse shrink-0 mt-1";
        } else if (status === 'connecting') {
            card.className = "text-left p-2 rounded-xl bg-amber-950/20 border border-amber-800/80 hover:border-amber-600 transition flex items-start gap-2 cursor-pointer min-w-0";
            dot.className = "h-2 w-2 rounded-full bg-amber-400 animate-ping shrink-0 mt-1";
        } else if (status === 'warning') {
            card.className = "text-left p-2 rounded-xl bg-amber-950/20 border border-amber-700 hover:border-amber-500 transition flex items-start gap-2 cursor-pointer min-w-0";
            dot.className = "h-2 w-2 rounded-full bg-amber-400 shrink-0 mt-1";
        } else {
            card.className = "text-left p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition flex items-start gap-2 cursor-pointer min-w-0";
            dot.className = "h-2 w-2 rounded-full bg-rose-500/30 border border-rose-500 shrink-0 mt-1";
        }
    }
    layoutDeviceCards();
    checkReadiness();
}

let deviceCardsExpanded = false;
const DEVICE_CARD_TYPES = ['Ble', 'Handy', 'Intiface', 'Vacuglide', 'TCode'];

let channelConfig = null;

function sessionIsLive() {
    return state.sessionStatus === 'RUNNING' || state.sessionStatus === 'PAUSED' || state.sessionStatus === 'RAMPDOWN';
}

function controlsWanted() {
    return sessionIsLive() || state.showIdleControls === true;
}

function greenInputs() {
    const min = state.effectiveMinHr;
    const max = state.effectiveMaxHr || 100;
    const typed = Number.isFinite(state.typedCeilingHr) ? state.typedCeilingHr : max;
    const span = Math.max(1, max - (min || 60));
    const typedSpan = Math.max(1, typed - (min || 60));
    const hr = Number.isFinite(state.sensorHr) ? state.sensorHr : state.hrCurrent;
    const hrScore = Number.isFinite(hr) && Number.isFinite(min) ? (hr - min) / span : 0;
    const typedHrScore = Number.isFinite(hr) && Number.isFinite(min) ? (hr - min) / typedSpan : hrScore;
    const snap = hrvSnapshotCache;
    const hrvScore = snap && snap.usable && Number.isFinite(snap.changePercent)
        ? Math.max(0, snap.changePercent / Math.max(1, snap.config.thresholdPercent)) : 0;
    return {
        status: state.sessionStatus,
        isEdged: Boolean(state.isEdged) && !(state.resumeEdgeRecovery && Date.now() < (state.resumeEdgeHoldUntil || 0)),
        hrScore,
        hrvScore,
        typedHrScore,
        decayed: (state.decayApplied || 0) > 0
    };
}

function currentGreenDecision() {
    if (isRemotePage && state.remoteClearAction) return { action: state.remoteClearAction, step: 10 };
    return greenCommand(greenInputs());
}

function clearIntensityCreep() {
    state.intensityCreepExtra = 0;
    state.intensityCreepWait = 0;
    paintIntensityCreep();
}

function engineIntensity() {
    // Calibration is a climb. The extra would move the line it is trying to find.
    const extra = state.activeMode === 'calibrate' ? 0 : state.intensityCreepExtra;
    return playingIntensity(currentIntensity(handySession), extra);
}

function tickIntensityCreep() {
    if (isRemotePage) return;
    const cfg = creepSettings(advancedSettings);
    if (!cfg.intensityCreep) {
        if (state.intensityCreepExtra || state.intensityCreepWait) {
            clearIntensityCreep();
            updateEngine();
            syncTelemetry();
        }
        return;
    }
    if (state.sessionStatus !== 'RUNNING' || state.isEdged || state.orgasmMode || state.settleSecondsLeft > 0) return;
    if (state.activeMode === 'calibrate') {
        if (state.intensityCreepExtra || state.intensityCreepWait) {
            clearIntensityCreep();
            updateEngine();
            syncTelemetry();
        }
        return;
    }
    const limit = creepLimit(currentIntensity(handySession), cfg.intensityCreepCap);
    if ((state.intensityCreepExtra || 0) > limit) {
        state.intensityCreepExtra = limit;
        state.intensityCreepWait = 0;
        paintIntensityCreep();
        updateEngine();
        syncTelemetry();
        return;
    }
    const near = creepApproachScores();
    if (creepFrozen({
        creepStopNear: cfg.creepStopNear,
        creepStopPercent: cfg.creepStopPercent,
        hrScore: near.hrScore,
        hrvScore: near.hrvScore
    })) {
        if (state.intensityCreepWait) state.intensityCreepWait = 0;
        return;
    }
    state.intensityCreepWait = (state.intensityCreepWait || 0) + 1;
    if (state.intensityCreepWait < cfg.intensityCreepSeconds) return;
    state.intensityCreepWait = 0;
    const before = state.intensityCreepExtra || 0;
    const next = nextCreepExtra(before, {
        base: currentIntensity(handySession),
        step: cfg.intensityCreepStep,
        cap: cfg.intensityCreepCap
    });
    if (next === before) return;
    state.intensityCreepExtra = next;
    paintIntensityCreep();
    updateEngine();
    syncTelemetry();
}

function paintIntensityCreep() {
    const extra = Math.max(0, Math.round(state.intensityCreepExtra || 0));
    const badge = document.getElementById('intensityCreepBadge');
    if (badge) {
        badge.textContent = extra > 0 ? `Creep +${extra}%` : '';
        badge.classList.toggle('hidden', extra <= 0);
    }
}

function paintCreepSettings() {
    const cfg = creepSettings(advancedSettings);
    const toggle = document.getElementById('intensityCreepToggle');
    const fields = document.getElementById('intensityCreepFields');
    const write = (id, value) => {
        const el = document.getElementById(id);
        if (!el || document.activeElement === el) return;
        el.value = String(value);
    };
    if (toggle && document.activeElement !== toggle) toggle.checked = cfg.intensityCreep;
    if (fields) fields.classList.toggle('hidden', !cfg.intensityCreep);
    write('intensityCreepSecondsInput', cfg.intensityCreepSeconds);
    write('intensityCreepStepInput', cfg.intensityCreepStep);
    write('intensityCreepCapInput', cfg.intensityCreepCap);
    const stop = document.getElementById('creepStopNearToggle');
    if (stop && document.activeElement !== stop) stop.checked = cfg.creepStopNear;
    write('creepStopPercentInput', cfg.creepStopPercent);
    paintIntensityCreep();
    paintLogicMix();
}

function applyCreepForm() {
    if (isRemoteViewer) return;
    const next = creepSettings({
        intensityCreep: document.getElementById('intensityCreepToggle')?.checked === true,
        intensityCreepSeconds: document.getElementById('intensityCreepSecondsInput')?.value,
        intensityCreepStep: document.getElementById('intensityCreepStepInput')?.value,
        intensityCreepCap: document.getElementById('intensityCreepCapInput')?.value,
        creepStopNear: document.getElementById('creepStopNearToggle')?.checked === true,
        creepStopPercent: document.getElementById('creepStopPercentInput')?.value
    });
    document.getElementById('intensityCreepFields')?.classList.toggle('hidden', !next.intensityCreep);
    if (isRemoteMirror || isRemoteController) {
        sendPeerCommand({ type: 'SET_SETTINGS', settings: next });
        return;
    }
    Object.assign(advancedSettings, next);
    if (!next.intensityCreep) clearIntensityCreep();
    else {
        const limit = creepLimit(currentIntensity(handySession), next.intensityCreepCap);
        if ((state.intensityCreepExtra || 0) > limit) state.intensityCreepExtra = limit;
    }
    persistSettings();
    paintCreepSettings();
    updateEngine();
    syncTelemetry();
}

function paintPlayerChannels() {
    if (!document.getElementById('playerPrimaryConfigBtn')) return;
    const live = sessionIsLive();
    const open = live ? null : channelConfig;
    const primaryScript = player && typeof player.script === 'function' ? player.script() : null;
    const secondaryScript = player && typeof player.secondary === 'function' ? player.secondary() : null;
    const label = (script) => script ? (script.name || 'Funscript') : 'EdgeLoop';
    const setText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    };
    setText('playerPrimaryConfigName', label(primaryScript));
    setText('playerSecondaryConfigName', label(secondaryScript));
    setText('playerPrimaryConfigHint', open === 'primary' ? 'Tap to close' : 'Tap to configure');
    setText('playerSecondaryConfigHint', open === 'secondary' ? 'Tap to close' : 'Tap to configure');
    document.getElementById('playerPrimaryConfig')?.classList.toggle('hidden', open !== 'primary');
    document.getElementById('playerSecondaryConfig')?.classList.toggle('hidden', open !== 'secondary');
    document.getElementById('playerClearPrimaryBtn')?.classList.toggle('hidden', !primaryScript);
    document.getElementById('playerClearSecondaryBtn')?.classList.toggle('hidden', !secondaryScript);
    document.getElementById('playerMorph')?.classList.toggle('hidden', !(open && (primaryScript || secondaryScript)));
    const edgeOpen = (open === 'primary' && !primaryScript) || (open === 'secondary' && !secondaryScript);
    document.getElementById('playerEdgeLoopSettings')?.classList.toggle('hidden', !edgeOpen);
    document.getElementById('playerOffsetRow')?.classList.toggle('hidden', !primaryScript);
    const mark = (id, on) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.toggle('bg-sky-800', on);
        el.classList.toggle('bg-slate-800', !on);
    };
    mark('playerPrimaryEdgeBtn', !primaryScript);
    mark('playerSecondaryEdgeBtn', !secondaryScript);
}

function placeSessionControls(immersive) {
    const bar = document.getElementById('sessionControlBar');
    const home = document.getElementById('sessionControlHome');
    const slot = document.getElementById('hudSessionSlot');
    const target = immersive && slot ? slot : home;
    if (bar && target && bar.parentElement !== target) target.appendChild(bar);
    syncSessionControlChrome();
}

let sessionControlTimer = null;
function syncSessionControlChrome() {
    const bar = document.getElementById('sessionControlBar');
    const video = document.getElementById('playerVideo');
    const immersive = document.getElementById('playerStage')?.dataset.immersive === 'on';
    const playing = Boolean(video && !video.paused && !video.ended);
    if (sessionControlTimer) clearTimeout(sessionControlTimer);
    sessionControlTimer = null;
    if (bar) bar.dataset.idle = 'off';
    if (immersive || !playing) return;
    sessionControlTimer = setTimeout(() => {
        sessionControlTimer = null;
        const still = document.getElementById('playerVideo');
        const stillPlaying = Boolean(still && !still.paused && !still.ended);
        const stillImmersive = document.getElementById('playerStage')?.dataset.immersive === 'on';
        if (stillPlaying && !stillImmersive && bar) bar.dataset.idle = 'on';
    }, 4000);
}

document.getElementById('playerSection')?.addEventListener('pointermove', () => player?.showHud?.());
document.getElementById('playerSection')?.addEventListener('pointerdown', () => player?.showHud?.());

function placeSessionSetup(inPlayer) {
    const body = document.getElementById('playerBody');
    if (body) body.dataset.player = inPlayer ? 'on' : 'off';
    document.getElementById('playerFiles')?.classList.remove('hidden');
    const slot = document.getElementById('playerEdgeLoopSettings');
    const home = document.getElementById('sessionSetupHome');
    const play = document.getElementById('playStylePanel');
    const end = document.getElementById('endgamePanel');
    const target = inPlayer && slot ? slot : home;
    if (play && target && play.parentElement !== target) target.appendChild(play);
    if (end && target && end.parentElement !== target) target.appendChild(end);
    play?.classList.remove('hidden');
    end?.classList.remove('hidden');
}

function layoutDeviceCards() {
    const ready = hardwareReadiness();
    const paired = ready.hrReady && ready.toyReady;
    const hint = document.getElementById('deviceNeedHint');
    const more = document.getElementById('deviceMoreBtn');
    if (hint) hint.classList.toggle('hidden', paired);
    const optional = ['Intiface', 'Vacuglide', 'TCode'];
    let hiddenOptional = 0;
    for (const type of DEVICE_CARD_TYPES) {
        const card = document.getElementById(`card${type}`);
        if (!card) continue;
        const link = card.dataset.link || 'disconnected';
        const unused = optional.includes(type) && link === 'disconnected' && !deviceCardsExpanded;
        card.classList.toggle('hidden', unused);
        if (unused) hiddenOptional += 1;
    }
    if (more) {
        const showMore = hiddenOptional > 0 || deviceCardsExpanded;
        more.classList.toggle('hidden', !showMore);
        more.textContent = deviceCardsExpanded ? 'Hide extra devices' : 'Add a device';
    }
}

document.getElementById('deviceMoreBtn')?.addEventListener('click', () => {
    deviceCardsExpanded = !deviceCardsExpanded;
    layoutDeviceCards();
});

// Whether the host has a pulse source and a toy to drive. Sent to the remote
// controller so its transport can mirror the host's readiness.
function hardwareReadiness() {
    const hrReady = isBleConnected() || state.simEngaged;
    const toyReady = Boolean(
        handyConnected
        || isVacuglideConnected()
        || (isIntifaceConnected() && intifaceDevices.size > 0)
        || (isTCodeConnected() && countAssignedTCodeAxes() > 0)
    );
    return { hrReady, toyReady };
}

// True when the pulse source has delivered a usable reading recently enough
// for the watchdog (the simulator is never stale: its value is the slider).
function pulseIsFresh(now = Date.now()) {
    if (state.simEngaged) return true;
    return hrWatchdog.isFresh(now);
}

// Stricter than pulseIsFresh(): true only while hrCurrent is a LIVE reading.
// pulseIsFresh() stays true throughout the watchdog's hold window, where the
// pulse is frozen on the last valid packet; anything that would move the
// toys on something other than a measured beat must gate on this instead.
function pulseIsLive(now = Date.now()) {
    if (state.simEngaged) return true;
    return hrWatchdog.status(now) === 'ok';
}

// Why START / RESUME must stay disabled right now, or null when the session
// may start. Shared by checkReadiness() and startOrResumeSession() so a
// remote command can never bypass what the button shows: resuming on a
// frozen heart rate would drive the toys for a full tick (or the whole
// signal-loss timeout) before the watchdog re-paused.
function transportWaitingReason(now = Date.now()) {
    const { hrReady, toyReady } = hardwareReadiness();
    if (!hrReady && !toyReady) return "WAITING FOR HR SENSOR & TOY";
    if (!hrReady) return "WAITING FOR HR SENSOR";
    if (!toyReady) return "WAITING FOR TOY CONNECTION";
    if (state.sessionStatus === 'PAUSED' && state.hrSignalPaused) return "WAITING FOR PULSE";
    if (!pulseIsFresh(now)) return "WAITING FOR PULSE";
    if ((state.activeMode === 'script' || state.teaseMode === 'script') && !scriptFeed?.hasTrack()) return 'WAITING FOR A SCRIPT';
    const externalClock = player && typeof player.usingExternalClock === 'function' && player.usingExternalClock();
    if ((state.activeMode === 'script' || state.teaseMode === 'script') && !externalClock) {
        const video = document.getElementById('playerVideo');
        if (video && video.readyState < 2) return 'WAITING FOR THE VIDEO';
    }
    return null;
}

function renderPlayerHardwareNotice() {
    const el = document.getElementById('playerNotice');
    if (!el) return;
    const showingVideo = Boolean(player && player.hasVideo());
    const idle = state.sessionStatus === 'IDLE' || state.sessionStatus === 'PAUSED';
    const text = (!isRemotePage && showingVideo && idle) ? describePlayerHardwareWait(transportWaitingReason()) : '';
    el.textContent = text;
    el.classList.toggle('hidden', !text);
}

function checkReadiness() {
    renderSecondaryVisibility();
renderHrvSettingsVisibility();
    if (!playPauseBtn) {
        renderPlayerHardwareNotice();
        return;
    }

    const active = state.sessionStatus === 'RUNNING' || state.sessionStatus === 'PAUSED' || state.sessionStatus === 'RAMPDOWN';

    if (isRemotePage) {
        // A remote page has no hardware of its own: it mirrors the host's
        // state; a controller sends commands, a viewer can only watch.
        if (remoteLinkLost) renderTransportWaiting("HOST LINK LOST");
        else if (active || state.remoteHostReady) renderTransport(state.sessionStatus);
        else renderTransportWaiting("WAITING FOR HOST HARDWARE");
        if (isRemoteViewer) {
            playPauseBtn.disabled = true;
            playPauseBtn.classList.remove('cursor-pointer');
            playPauseBtn.classList.add('cursor-not-allowed', 'opacity-70');
        }
        renderPlayerHardwareNotice();
        return;
    }

    if (state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN') {
        playPauseBtn.disabled = false;
        renderPlayerHardwareNotice();
        return;
    }

    // IDLE and PAUSED alike: START / RESUME need a pulse source with a fresh
    // valid reading and a toy.
    const reason = transportWaitingReason();
    if (reason) renderTransportWaiting(reason);
    else renderTransport(state.sessionStatus === 'PAUSED' ? 'PAUSED' : 'IDLE');
    renderPlayerHardwareNotice();
}

// Handy button changes (up/down stroke, left/right speed) for this session.
const handySession = createHandySession();
setStartingIntensity(handySession, state.intensityValue);

// Center Intensity Slider
const intensitySlider = document.getElementById('intensitySlider');
const intensityValDisplay = document.getElementById('intensityValDisplay');
intensitySlider?.addEventListener('input', (e) => {
    const raw = parseInt(e.target.value, 10);
    const val = document.body.classList.contains('vr-ui') ? Math.max(0, Math.min(100, Math.round(raw / 5) * 5)) : raw;
    if (isRemoteMirror) {
        if (applyingRemoteIntensity) return;
        sendPeerCommand({ type: 'SET_INTENSITY', value: val });
        return;
    }
    state.intensityValue = val;
    clearIntensityCreep();
    setStartingIntensity(handySession, val);
    renderHandySession();
    paintIntensityReadout(val);
    updateEngine();
    syncTelemetry();
});

document.getElementById('intensityCreepToggle')?.addEventListener('change', applyCreepForm);
['intensityCreepSecondsInput', 'intensityCreepStepInput', 'intensityCreepCapInput', 'creepStopPercentInput'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', applyCreepForm);
});
document.getElementById('creepStopNearToggle')?.addEventListener('change', applyCreepForm);

function paintSpeedWindow() {
    const slow = document.getElementById('speedSlowestInput');
    const fast = document.getElementById('speedFastestInput');
    if (slow) slow.value = String(advancedSettings.speedSlowest ?? 0);
    if (fast) fast.value = String(advancedSettings.speedFastest ?? 100);
}

function applySpeedWindow(edited) {
    let slowest = clampSpeedBound(document.getElementById('speedSlowestInput')?.value, 0);
    let fastest = clampSpeedBound(document.getElementById('speedFastestInput')?.value, 100);
    if (edited === 'slowest' && slowest > fastest) fastest = slowest;
    if (edited === 'fastest' && fastest < slowest) slowest = fastest;
    if (isRemoteMirror) {
        sendPeerCommand({ type: 'SET_SETTINGS', settings: { speedSlowest: slowest, speedFastest: fastest } });
        return;
    }
    if (isRemotePage) return;
    advancedSettings.speedSlowest = slowest;
    advancedSettings.speedFastest = fastest;
    paintSpeedWindow();
    persistSettings();
    updateEngine();
}

document.getElementById('speedSlowestInput')?.addEventListener('change', () => applySpeedWindow('slowest'));
document.getElementById('speedFastestInput')?.addEventListener('change', () => applySpeedWindow('fastest'));

// The hardware travel envelope is ONE persisted setting (advancedSettings
// handyHwMin / handyHwMax) that bounds The Handy and every TCode linear axis,
// so it is edited from both the Handy and the TCode modal. Every input and
// display on the page is listed here and kept in sync.
const HW_ENVELOPE_INPUT_IDS = {
    min: ['hwMinInput', 'tcodeHwMinInput'],
    max: ['hwMaxInput', 'tcodeHwMaxInput']
};
const HW_ENVELOPE_DISPLAY_IDS = ['hwEnvelopeDisplay', 'tcodeHwEnvelopeDisplay'];

function hwEnvelopeInputs(bound) {
    return HW_ENVELOPE_INPUT_IDS[bound].map((id) => document.getElementById(id)).filter(Boolean);
}

// Update every Travel Envelope Bounds display (Handy and TCode modals)
function updateHwEnvelopeDisplay() {
    const env = normalizeEnvelope(advancedSettings.handyHwMin, advancedSettings.handyHwMax);
    HW_ENVELOPE_DISPLAY_IDS.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.textContent = `Bounds: ${env.min}% - ${env.max}%`;
    });
    updateHandySlideDisplay();
}

// What a full-length stroke actually reaches The Handy as, once the end-stop
// margin has been applied. The wearer can see what the margin costs them
// before they decide what to type into it. Handy only; the T-Code and
// Intiface axes get the envelope unchanged.
function updateHandySlideDisplay() {
    const el = document.getElementById('handySlideDisplay');
    if (!el) return;
    const env = normalizeEnvelope(advancedSettings.handyHwMin, advancedSettings.handyHwMax);
    const margin = clampEndMargin(advancedSettings.handyEndMargin);
    const sent = applyEndMargin({ min: env.min, max: env.max }, margin);
    // The margin yields rather than shrink a stroke below its minimum width,
    // so an envelope only just that wide and sitting on an end keeps the end.
    // That is the one case where the number above does nothing, and the
    // wearer should not have to infer it by reading the two numbers back.
    const stillOnEnd = margin > 0 && (sent.min === 0 || sent.max === 100);
    // Only a FULL-LENGTH stroke is described here: this is the envelope with
    // the margin applied, and a warm-up tick or any mode that narrows the zone
    // sends less than this. Saying "sent to the device" flatly would be false
    // for most of a session, and a wearer reading this row is usually reading
    // it because their device did something they did not expect.
    el.textContent = `A full-length stroke reaches the device as ${sent.min}% - ${sent.max}%`
        + (stillOnEnd ? ' - this Travel Envelope is too narrow for the margin to move the stroke off the end.' : '');
}

// Validate the typed end-stop margin (0-10; 0 sends the range untouched) and
// persist it. Same shape as the envelope inputs: while typing, a half-typed
// number is left alone; on commit the corrected value is written back.
function applyHandyEndMarginInput(commit = false) {
    const el = document.getElementById('handyEndMarginInput');
    if (!el) return;
    const margin = clampEndMargin(el.value === '' ? advancedSettings.handyEndMargin : el.value);
    advancedSettings.handyEndMargin = margin;
    if (commit && String(el.value) !== String(margin)) el.value = margin;
    persistSettings();
    updateHandySlideDisplay();
    updateEngine();
}

// Normalise the persisted envelope and push it into every modal input. Used
// on boot and after a settings import, so a hand-edited or imported file can
// never produce an inverted or zero-width envelope.
function syncHwEnvelopeInputs() {
    const env = normalizeEnvelope(advancedSettings.handyHwMin, advancedSettings.handyHwMax);
    advancedSettings.handyHwMin = env.min;
    advancedSettings.handyHwMax = env.max;
    hwEnvelopeInputs('min').forEach((el) => { el.value = env.min; });
    hwEnvelopeInputs('max').forEach((el) => { el.value = env.max; });
    // The end-stop margin sits in the same panel and is restored the same
    // way, so an imported file can never leave the input showing one number
    // while the driver uses another.
    advancedSettings.handyEndMargin = clampEndMargin(advancedSettings.handyEndMargin);
    const marginInput = document.getElementById('handyEndMarginInput');
    if (marginInput) marginInput.value = advancedSettings.handyEndMargin;
    updateHwEnvelopeDisplay();
}

// Validate the typed envelope: clamp to 0-100, keep at least a 10% stroke by
// moving the bound the user did NOT just edit, then write the corrected values
// back into every input (both modals) and the persisted settings. `changed`
// is 'min' or 'max'; `source` is the input being edited (defaults to the
// first input of that bound).
function applyHwEnvelopeInput(changed, commit = false, source = null) {
    const edited = source || hwEnvelopeInputs(changed)[0] || null;
    const typed = edited && edited.value !== '' ? edited.value : null;
    const rawMin = changed === 'min' && typed !== null ? typed : advancedSettings.handyHwMin;
    const rawMax = changed === 'max' && typed !== null ? typed : advancedSettings.handyHwMax;
    const env = normalizeEnvelope(rawMin, rawMax, changed);
    advancedSettings.handyHwMin = env.min;
    advancedSettings.handyHwMax = env.max;
    // While typing, only rewrite the inputs the user is NOT focused on so a
    // half-typed number is not yanked away; on commit, rewrite all of them.
    hwEnvelopeInputs('min').forEach((el) => {
        if ((commit || el !== edited) && String(el.value) !== String(env.min)) el.value = env.min;
    });
    hwEnvelopeInputs('max').forEach((el) => {
        if ((commit || el !== edited) && String(el.value) !== String(env.max)) el.value = env.max;
    });
    persistSettings();
    setStartingStroke(handySession, { min: env.min, max: env.max });
    renderHandySession();
    updateHwEnvelopeDisplay();
    updateEngine();
}

// The Handy Role, Speed Cap & Physical Travel Envelope Controls
function initHandyRoleUI() {
    const pBtn = document.getElementById('handyRolePrimaryBtn');
    const sBtn = document.getElementById('handyRoleSecondaryBtn');
    const oBtn = document.getElementById('handyRoleOffBtn');
    const capSlider = document.getElementById('handyCapSlider');
    const capVal = document.getElementById('handyCapVal');

    if (capSlider && capVal) {
        capSlider.value = state.handyMaxCap ?? 100;
        capVal.textContent = `${state.handyMaxCap ?? 100}%`;
        capSlider.addEventListener('input', (e) => {
            state.handyMaxCap = parseInt(e.target.value, 10);
            capVal.textContent = `${state.handyMaxCap}%`;
            safeSet('handy_max_cap', String(state.handyMaxCap));
            updateEngine();
        });
    }

    // The value itself is painted by syncHwEnvelopeInputs (below, and again
    // after every settings import).
    const marginInput = document.getElementById('handyEndMarginInput');
    if (marginInput) {
        marginInput.addEventListener('input', () => applyHandyEndMarginInput(false));
        marginInput.addEventListener('change', () => applyHandyEndMarginInput(true));
    }

    // Envelope inputs live in the Handy AND the TCode modal, all bound to the
    // same persisted setting; editing either keeps the others in sync.
    syncHwEnvelopeInputs();
    ['min', 'max'].forEach((bound) => {
        hwEnvelopeInputs(bound).forEach((el) => {
            el.addEventListener('input', () => applyHwEnvelopeInput(bound, false, el));
            el.addEventListener('change', () => applyHwEnvelopeInput(bound, true, el));
        });
    });

    const applyRole = (role) => {
        state.handyRole = role;
        safeSet('handy_role', role);
        const badge = document.getElementById('modalHandyRoleBadge');

        if (pBtn) pBtn.className = role === 'primary' ? "py-1.5 rounded-lg bg-rose-600 text-white font-bold text-xs transition cursor-pointer" : "py-1.5 rounded-lg bg-slate-800 text-slate-400 font-bold text-xs hover:text-white transition cursor-pointer";
        if (sBtn) sBtn.className = role === 'secondary' ? "py-1.5 rounded-lg bg-purple-600 text-white font-bold text-xs transition cursor-pointer" : "py-1.5 rounded-lg bg-slate-800 text-slate-400 font-bold text-xs hover:text-white transition cursor-pointer";
        if (oBtn) oBtn.className = role === 'off' ? "py-1.5 rounded-lg bg-slate-700 text-amber-300 font-bold text-xs transition cursor-pointer" : "py-1.5 rounded-lg bg-slate-800 text-slate-400 font-bold text-xs hover:text-white transition cursor-pointer";

        if (badge) {
            if (role === 'primary') { badge.textContent = "Primary (Tease)"; badge.className = "text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-800"; }
            else if (role === 'secondary') { badge.textContent = "Secondary (Milker)"; badge.className = "text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-950 text-purple-300 border border-purple-800"; }
            else { badge.textContent = "Disabled (OFF)"; badge.className = "text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 text-amber-400 border border-slate-700"; }
        }
        updateEngine();
    };

    pBtn?.addEventListener('click', () => applyRole('primary'));
    sBtn?.addEventListener('click', () => applyRole('secondary'));
    oBtn?.addEventListener('click', () => applyRole('off'));
    applyRole(state.handyRole || 'primary');
}

// The working ceiling: typed Climax HR minus learned / dual-stim / decay
// offsets (never raised by any of them), plus two explicit raises: Force
// Orgasm, and Survival's per-edge overdrive. Decay is off while Survival is
// on so it cannot fight that climb. One place only, so the engine, the
// cockpit badges and the Session Setup preview can never quote different
// BPM at the wearer.
// A stroker (primary) and an internal toy (secondary). The Handy counts for
// whichever role it holds; Intiface and TCode axes count for the role they
// are assigned.
function stimulationRoles() {
    const intifaceHasRole = (role) => Array.from(intifaceDevices.values()).some(d => d.axes.some(a => a.role === role));
    const serialHasRole = (role) => isTCodeConnected() && tcodeHasRole(role);
    const vacuglideHasRole = (role) => isVacuglideConnected() && sanitizeVacuglideRole(advancedSettings.vacuglideRole) === role;
    const hasPrimary = (handyConnected && state.handyRole === 'primary') || vacuglideHasRole('primary') || intifaceHasRole('primary') || serialHasRole('primary');
    const hasSecondary = (handyConnected && state.handyRole === 'secondary') || vacuglideHasRole('secondary') || intifaceHasRole('secondary') || serialHasRole('secondary');
    return { hasPrimary, hasSecondary, dual: hasPrimary && hasSecondary };
}

function isUncappedClimb(mode = state.activeMode) {
    return mode === 'survival' || mode === 'calibrate';
}

function workingCeiling(minHr, typedMaxHr) {
    return tunedWorkingCeiling(baseWorkingCeiling(minHr, typedMaxHr), minHr, typedMaxHr);
}

function liveCalibrationContext(base, minHr, typedMaxHr) {
    return {
        minHr,
        maxHr: typedMaxHr,
        dualMaxHr: base.dualMaxHr,
        hrvThreshold: clampHrvThresholdPercent(advancedSettings.hrvThresholdPercent),
        target: base.usingDual ? 'dual' : 'single',
        baseHr: base.maxHr,
        mode: state.activeMode,
        idle: state.sessionStatus === 'IDLE'
    };
}

function currentLiveContext() {
    const limits = readHrLimits();
    const base = baseWorkingCeiling(limits.minHr, limits.maxHr);
    return { base, ctx: liveCalibrationContext(base, limits.minHr, limits.maxHr) };
}

function tunedWorkingCeiling(base, minHr, typedMaxHr) {
    if (isRemotePage) return base;
    if (!liveCalibration.enabled && !liveCalibrationDirty(liveCalibration)) return base;
    const target = base.usingDual ? 'dual' : 'single';
    syncLiveCalibration(liveCalibration, liveCalibrationContext(base, minHr, typedMaxHr));
    const maxHr = appliedLiveHr(liveCalibration, base.maxHr, minHr, target, state.activeMode);
    return maxHr === base.maxHr ? base : { ...base, maxHr };
}

function baseWorkingCeiling(minHr, typedMaxHr) {
    const { dual } = stimulationRoles();
    return computeEffectiveCeiling({
        minHr,
        maxHr: typedMaxHr,
        dualMaxHr: readHrLimits().dualMaxHr,
        learnedOffset: advancedSettings.learningProfile?.suggestedMaxHrOffset || 0,
        dualStimActive: dual,
        // Decay lowers the ceiling as edges pile up. Calibration and Survival
        // are climbs, so that drop does not run during them, and the cockpit
        // badge must not claim it is on.
        adaptiveDecay: isUncappedClimb() ? false : Boolean(advancedSettings.adaptiveDecay),
        edges: state.edges,
        decayEdgeCount: advancedSettings.decayEdgeCount,
        decayBpm: advancedSettings.decayBpm,
        decayFloor: advancedSettings.decayFloor,
        decayUndo: state.decayUndo || 0,
        orgasmBoost: state.orgasmMode ? state.orgasmBoost : 0,
        survivalOverdrive: isUncappedClimb() ? state.survivalOverdrive : 0
    });
}

// Engine Calculation Loop

let restingBelowSince = 0;
let restingBelowSamples = [];
let restingOfferValue = null;
let restingOfferDeclined = false;

function resetRestingWatch() {
    restingBelowSince = 0;
    restingBelowSamples = [];
    restingOfferValue = null;
    restingOfferDeclined = false;
    document.getElementById('restingOffer')?.classList.add('hidden');
    const sessionText = document.getElementById('sessionRestingText');
    if (sessionText) {
        sessionText.textContent = '';
        sessionText.classList.add('hidden');
    }
}

function medianHr(values) {
    const sorted = values.filter((v) => Number.isFinite(v)).slice().sort((a, b) => a - b);
    if (!sorted.length) return null;
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function paintSessionResting() {
    const el = document.getElementById('sessionRestingText');
    if (!el) return;
    if (Number.isFinite(state.sessionRestingHr)) {
        el.textContent = `Session ${Math.round(state.sessionRestingHr)}`;
        el.classList.remove('hidden');
    } else {
        el.textContent = '';
        el.classList.add('hidden');
    }
}

function noteRestingWatch() {
    if (isRemotePage) return;
    const typed = readHrLimits().minHr;
    const resting = Number.isFinite(state.sessionRestingHr) && state.sessionRestingHr < typed ? state.sessionRestingHr : typed;
    const hr = state.hrCurrent;
    const running = state.sessionStatus === 'RUNNING';
    const valid = Number.isFinite(hr) && hr >= 35 && pulseIsLive();
    if (!running || !valid || !(hr < resting)) {
        restingBelowSince = 0;
        restingBelowSamples = [];
        if (valid && hr >= resting) {
            restingOfferDeclined = false;
            restingOfferValue = null;
            document.getElementById('restingOffer')?.classList.add('hidden');
        }
        return;
    }
    const now = Date.now();
    if (!restingBelowSince) restingBelowSince = now;
    restingBelowSamples.push(hr);
    if (now - restingBelowSince < 60000) return;
    const proposed = medianHr(restingBelowSamples);
    if (!Number.isFinite(proposed)) return;
    const next = Math.max(35, Math.round(proposed));
    if (!(next < resting - 0.5)) return;
    if (liveCalibrationActive(liveCalibration, state.activeMode)) {
        state.sessionRestingHr = next;
        paintSessionResting();
        restingBelowSince = 0;
        restingBelowSamples = [];
        document.getElementById('restingOffer')?.classList.add('hidden');
        updateEngine();
        return;
    }
    if (restingOfferDeclined) return;
    restingOfferValue = next;
    const offer = document.getElementById('restingOffer');
    const text = document.getElementById('restingOfferText');
    if (text) text.textContent = `Lower resting to ${next}?`;
    offer?.classList.remove('hidden');
}

document.getElementById('restingOfferAccept')?.addEventListener('click', () => {
    if (!Number.isFinite(restingOfferValue)) return;
    const input = document.getElementById('minHr');
    if (input) {
        input.value = String(restingOfferValue);
        input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    state.sessionRestingHr = null;
    resetRestingWatch();
    updateEngine();
});
document.getElementById('restingOfferDismiss')?.addEventListener('click', () => {
    restingOfferDeclined = true;
    restingOfferValue = null;
    document.getElementById('restingOffer')?.classList.add('hidden');
});
document.getElementById('minHr')?.addEventListener('change', () => {
    state.sessionRestingHr = null;
    paintSessionResting();
});

function updateEngine() {
    if (isRemotePage) return;
    renderSecondaryVisibility();

    const limits = readHrLimits();
    let min = limits.minHr;
    if (Number.isFinite(state.sessionRestingHr) && state.sessionRestingHr < min) min = state.sessionRestingHr;
    const typedMax = limits.maxHr;
    let hr = state.hrCurrent;
    if (!Number.isFinite(hr) || hr < 35) hr = min;

    const ceiling = workingCeiling(min, typedMax);
    state.typedCeilingHr = ceiling.typedMaxHr;
    state.decayApplied = ceiling.appliedDecay || 0;
    let max = ceiling.maxHr;
    const calibrationHeld = state.activeMode === 'calibrate' && Number.isFinite(state.calibrationProvisionalHr);
    if (calibrationHeld) max = state.calibrationProvisionalHr;
    // Two heart rates from here on. `sensorHr` is what the monitor measured:
    // every guard, game, counter, the cockpit readout and the session record
    // judge THAT number. `hr` may additionally carry the microphone boost,
    // which drives the engine's falling tease curve only - never a term that
    // RISES with arousal (the two climb games' ramps, the milking modes'
    // secondary), every one of which reads the sensor alone.
    const sensorHr = hr;
    // The boost is frozen with the pulse. Inside the watchdog's hold window
    // the engine keeps the boost measured on the last fresh reading, so an
    // ordinary inter-packet gap (a watch relaying every ~5 s trips the 5 s
    // band on jitter alone) can neither grow it on room noise nor drop it
    // out - and a drop-out speeds the motors UP in every tease mode.
    const pulseFresh = pulseIsLive();
    if (pulseFresh) state.micBoostHeld = Number.isFinite(state.micBoost) ? state.micBoost : 0;
    hr = micBoostedHr({
        sensorHr,
        micBoost: state.micBoost,
        heldBoost: state.micBoostHeld,
        ceiling: max,
        micEnabled: Boolean(advancedSettings.micEnabled),
        pulseFresh
    });
    // What the boost actually added this tick. It is 0 whenever the boost is
    // suppressed (no live reading, or the pulse is already at the ceiling),
    // and the badge shows THAT, so it can never claim a push the engine is
    // not making: the big BPM number no longer moves with the boost, which
    // leaves the badge as the only signal the wearer has.
    // ...and only in a mode that feeds the boosted pulse to a motor at all:
    // the Oracle and Edge Training compute both channels from the MEASURED
    // pulse, so the boost reaches nothing there and a MIC +N badge sent the
    // wearer off to adjust a gate and a cap that change nothing.
    const micReaches = micBoostReachesMotors(state.activeMode, { edgeStrokeDepth: advancedSettings.edgeStrokeDepth });
    const micRaw = Number.isFinite(hr) && Number.isFinite(sensorHr) ? hr - sensorHr : 0;
    const micApplied = micReaches && micRaw > 0 ? micRaw : 0;
    state.micApplied = micApplied;
    const micBadge = document.getElementById('micActiveBadge');
    const micBadgeLive = Boolean(state.micAnalyser) && (Boolean(advancedSettings.micEnabled) || state.isTestingMic);
    if (micBadge && micBadgeLive) {
        if (micApplied > 0) {
            micBadge.textContent = `MIC +${micApplied}`;
            micBadge.className = 'text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-950/80 border border-rose-700 text-rose-300 ml-1';
        } else {
            micBadge.textContent = 'MIC LISTEN';
            micBadge.className = 'text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-700 text-emerald-300 ml-1';
        }
        micBadge.classList.remove('hidden');
    } else if (micBadge) {
        micBadge.classList.add('hidden');
    }
    state.effectiveMinHr = min;
    state.effectiveMaxHr = max;
    state.effectiveHr = hr;
    state.sensorHr = sensorHr;

    paintLiveHr(sensorHr);
    if (!Number.isFinite(state.peakHr) || sensorHr > state.peakHr) state.peakHr = sensorHr;

    const learnBadge = document.getElementById('learnBadge');
    const learnAmount = document.getElementById('learnAmountText');
    if (learnAmount) learnAmount.textContent = ceiling.learnedOffset;
    learnBadge?.classList.toggle('hidden', !(ceiling.learnedOffset > 0));

    const dualBadge = document.getElementById('dualStimBadge');
    if (dualBadge) {
        dualBadge.textContent = `DUAL MAX ${ceiling.dualMaxHr}`;
        dualBadge.classList.toggle('hidden', !ceiling.usingDual);
    }

    const decayBadge = document.getElementById('decayBadge');
    const decayText = document.getElementById('decayAmountText');
    if (decayText) decayText.textContent = ceiling.appliedDecay;
    decayBadge?.classList.toggle('hidden', isUncappedClimb() || !(ceiling.totalDecay > 0));

    // Shown whenever the working ceiling differs from the typed Climax HR.
    const ceilingBadge = document.getElementById('effectiveCeilingBadge');
    const ceilingLabel = document.getElementById('effectiveCeilingLabel');
    const ceilingText = document.getElementById('effectiveCeilingText');
    if (ceilingLabel && ceilingText) {
        const unit = document.getElementById('effectiveCeilingUnit');
        const forceOn = state.orgasmMode && ceiling.orgasmBoost > 0;
        const survivalOn = !forceOn && isUncappedClimb() && (state.survivalOverdrive || 0) > 0;
        if (forceOn) {
            ceilingLabel.textContent = 'FORCE';
            ceilingText.textContent = `+${ceiling.orgasmBoost}`;
            if (unit) unit.textContent = '';
        } else if (survivalOn) {
            ceilingLabel.textContent = 'SURVIVAL';
            ceilingText.textContent = `+${state.survivalOverdrive || 0}`;
            if (unit) unit.textContent = '';
        } else {
            ceilingLabel.textContent = 'CEILING';
            ceilingText.textContent = String(max);
            if (unit) unit.textContent = ' BPM';
        }
        if (ceilingBadge) {
            ceilingBadge.title = forceOn
                ? `Force adds ${ceiling.orgasmBoost} BPM, one per second, up to ${ORGASM_BOOST_CAP}. Working ceiling ${max}.`
                : 'The climax ceiling the engine is using right now, after every offset';
        }
    }
    ceilingBadge?.classList.toggle('hidden', !((state.orgasmMode && ceiling.orgasmBoost > 0) || (isUncappedClimb() && (state.survivalOverdrive || 0) > 0) || max !== typedMax));

    const hrvNow = Date.now();
    const hrvSnapshot = refreshHrv(hrvNow);
    if (state.sessionStatus !== 'IDLE') recordLiveSampleThrottled(hrvNow, hrvSnapshot);
    const hrvDecision = hrvEdgeDecision(hrvSnapshot, { hr: sensorHr, minHr: min, maxHr: max, tracker: hrvTracker, now: hrvNow });
    state.hrvHolding = Boolean(hrvDecision && hrvDecision.signal);
    state.hrvAgreeHold = Boolean(hrvDecision && hrvDecision.combine === 'agree' && hrvDecision.agreeHold);
    const approachEase = sessionApproachEase(sensorHr, min, max, hrvSnapshot, hrvNow);

    const holdPct = clampEdgeHoldPercent(advancedSettings.edgeHoldPercent);
    const triggerHr = resolveEdgeTriggerHr(max, holdPct, min);
    const holdBadge = document.getElementById('edgeHoldBadge');
    const holdText = document.getElementById('edgeHoldText');
    if (holdText) holdText.textContent = `${triggerHr}`;
    holdBadge?.classList.toggle('hidden', holdPct === 100 || triggerHr === max);
    state.edgeTriggerHr = triggerHr;

    const orgasmPolicy = policyFor(climaxDrive(), state.orgasmPhase === 'climax' ? 'climax' : 'push');
    const result = calculateEngineOutputs({
        hr,
        edgeHr: sensorHr,
        minHr: min,
        maxHr: max,
        activeMode: resolveEngineMode(state.activeMode),
        sessionStatus: state.sessionStatus,
        rampdownSecondsLeft: state.rampdownSecondsLeft,
        isEdged: state.isEdged,
        holdResumeEdge: Boolean(state.resumeEdgeRecovery && Date.now() < (state.resumeEdgeHoldUntil || 0))
            || Boolean(state.manualEdgeSlow && Date.now() < (state.manualEdgeHoldUntil || 0)),
        forceEdgeSlow: Boolean(state.manualEdgeSlow) || Boolean(state.resumeEdgeRecovery && Date.now() < (state.resumeEdgeHoldUntil || 0)),
        orgasmMode: state.orgasmMode,
        orgasmBoost: state.orgasmMode ? state.orgasmBoost : 0,
        orgasmSpeed: orgasmPolicy.speed,
        orgasmStroke: orgasmPolicy.stroke,
        orgasmSpeedPercent: orgasmPolicy.speedPercent,
        orgasmStrokeMin: orgasmPolicy.strokeMin,
        orgasmStrokeMax: orgasmPolicy.strokeMax,
        gamma: advancedSettings.gammaCurve,
        intensityValue: engineIntensity(),
        speedSlowest: advancedSettings.speedSlowest,
        speedFastest: advancedSettings.speedFastest,
        edgeStrokeDepth: advancedSettings.edgeStrokeDepth,
        strokeMode: state.teaseMode,
        handyHwMin: advancedSettings.handyHwMin,
        handyHwMax: advancedSettings.handyHwMax,
        sessionSeconds: state.sessionSeconds,
        warmupMinutes: effectiveWarmupMinutes(),
        warmupElapsedSeconds: Math.max(0, state.sessionSeconds - (state.warmupOriginSeconds || 0)),
        cadenceBreathing: advancedSettings.cadenceBreathing,
        milkingWave: advancedSettings.milkingWave,
        stallGuardEngaged: state.stallGuardEngaged,
        ceilingBehaviour: state.resumeEdgeRecovery && advancedSettings.ceilingBehaviour === 'stop' ? 'crawl' : advancedSettings.ceilingBehaviour,
        crawlSpeed: clampCrawlPercent(advancedSettings.crawlPercent),
        edgeHoldPercent: advancedSettings.edgeHoldPercent,
        approachEase,
        riderHrRate: lastApproachSample.hrRate,
        riderHrvRate: lastApproachSample.hrvRate,
        riderHrvScore: lastApproachSample.hrvScore,
        riderUnderSeconds: noteEdgeRiderUnder(hrvNow),
        riderSetpoint: (Number(advancedSettings.edgeRiderHoldPercent) || 96) / 100,
        riderPushCap: Number.isFinite(Number(advancedSettings.edgeRiderPushCap)) ? Number(advancedSettings.edgeRiderPushCap) : 12,
        ruinHoldSeconds: state.ruinHoldSeconds,
        oracleState: state.oracleState,
        survivalSpeedFloor: state.survivalSpeedFloor,
        calibrationHeld: calibrationHeld,
        trainingState: state.trainState,
        settleSecondsLeft: state.settleSecondsLeft,
        settleSpan: state.settleSpan || ORGASM_SETTLE_SECONDS,
        settleFromPrimary: state.settleFromPrimary,
        settleFromSecondary: state.settleFromSecondary,
        settleFromStrokeMin: state.settleFromStrokeMin,
        settleFromStrokeMax: state.settleFromStrokeMax,
        settleFloor: state.settleFloor,
        orgasmFromPrimary: state.orgasmFromPrimary,
        orgasmFromSecondary: state.orgasmFromSecondary,
        orgasmFromStrokeMin: state.orgasmFromStrokeMin,
        orgasmFromStrokeMax: state.orgasmFromStrokeMax,
        scriptSettings: advancedSettings,
        scriptReleasedAt: state.scriptReleasedAt,
        hrvEdge: hrvDecision
    });
    if (result.scriptReleasedAt !== undefined) state.scriptReleasedAt = result.scriptReleasedAt;
    if (scriptFeed) {
        scriptFeed.setSettings(sanitizeScriptSettings(advancedSettings));
        scriptFeed.setActive(state.activeMode === 'script');
    }
    let sentPrimary = result.primaryPercent;
    let climaxK = 0;
    const climaxLive = state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN';
    const climaxMarks = typeof player?.climaxMarks === 'function' ? player.climaxMarks() : loadedClimaxMarks;
    if (climaxLive && climaxMarks.length > 0) {
        const peakMs = clampClimaxSeconds(advancedSettings.scriptClimaxSeconds) * 1000;
        const rampMs = clampClimaxPhaseSeconds(advancedSettings.scriptClimaxRampSeconds, DEFAULT_CLIMAX_RAMP_SECONDS) * 1000;
        const easeMs = clampClimaxPhaseSeconds(advancedSettings.scriptClimaxEaseSeconds, DEFAULT_CLIMAX_EASE_SECONDS) * 1000;
        const t = state.activeMode === 'script' && scriptFeed?.hasTrack()
            ? scriptFeed.scriptNow()
            : (typeof player?.nowMs === 'function' ? player.nowMs() : NaN);
        climaxK = climaxApproach(Number.isFinite(t) ? t : NaN, climaxMarks, { rampMs, peakMs, easeMs });
        if (state.activeMode === 'script' && scriptFeed?.hasTrack()) {
            sentPrimary = boostedAllowance(sentPrimary, climaxK);
        } else if (state.activeMode !== 'script' && !isUncappedClimb() && climaxK > 0) {
            const lift = (percent) => {
                const base = Number(percent) || 0;
                return Math.round(base + (100 - base) * Math.max(0, Math.min(1, climaxK)));
            };
            result.primaryPercent = lift(result.primaryPercent);
            result.secondaryPercent = lift(result.secondaryPercent);
            sentPrimary = result.primaryPercent;
        }
    }
    const expand = state.activeMode === 'script'
        ? scriptExpand({
            hr: state.sensorHr,
            minHr: state.effectiveMinHr,
            maxHr: state.effectiveMaxHr,
            strokeModel: advancedSettings.scriptStrokeModel,
            allowance: sentPrimary,
            climax: climaxK
        })
        : 1;
    state.scriptExpand = expand;
    state.scriptClimax = climaxK;
    if (scriptFeed) {
        scriptFeed.setExpand(state.activeMode === 'script' ? expand : 1);
        scriptFeed.setAllowance(state.activeMode === 'script' ? sentPrimary : 0);
    }
    if (player && state.activeMode === 'script') {
        const pauseVideo = advancedSettings.scriptStrokeModel !== 'keep' && edgeActionPausesVideo(advancedSettings.scriptEdgeAction);
        if (pauseVideo && result.isEdged) player.holdForEdge();
        else if (player.edgeHeld()) player.releaseEdge();
    }
    const phaseEl = document.getElementById('playerPhase');
    if (phaseEl && state.activeMode === 'script' && result.script) phaseEl.textContent = describeScriptPhase(result.script);

    // Clear already undid this latch. Do not count the same reading again
    // until it drops. Speed still follows the pulse: a reading that is
    // actually on the ceiling keeps the pullback.
    const stillTripped = Boolean(result.newEdgeTriggered);
    if (state.falseEdgeHold && stillTripped) {
        result.newEdgeTriggered = false;
        result.isEdged = false;
    }
    if (result.newEdgeTriggered && !(state.settleSecondsLeft > 0)) {
        commitEdge({ source: describeEdgeTrigger({ hr: sensorHr, maxHr: max, decision: hrvDecision }) });
    }

    state.isEdged = result.isEdged;
    if (state.falseEdgeHold && !stillTripped) state.falseEdgeHold = false;
    if (state.resumeEdgeRecovery) {
        if (Date.now() < (state.resumeEdgeHoldUntil || 0)) state.isEdged = true;
        else if (!state.isEdged) {
            state.resumeEdgeRecovery = false;
            state.resumeEdgePainted = false;
        }
    }
    if (state.manualEdgeSlow && !state.isEdged) state.manualEdgeSlow = false;
    state.strokerSpeed = result.primaryPercent;
    state.prostateSpeed = result.secondaryPercent;
    state.strokeMin = result.strokeMinPercent;
    state.strokeMax = result.strokeMaxPercent;

    const strokerVal = document.getElementById('strokerVal');
    const strokerBar = document.getElementById('strokerBar');
    const prostateVal = document.getElementById('prostateVal');
    const prostateBar = document.getElementById('prostateBar');
    const strokeBadge = document.getElementById('strokeRangeBadge');

    if (strokerVal) strokerVal.textContent = `${result.primaryPercent}%`;
    if (strokerBar) strokerBar.style.width = `${result.primaryPercent}%`;
    if (prostateVal) prostateVal.textContent = `${result.secondaryPercent}%`;
    if (prostateBar) prostateBar.style.width = `${result.secondaryPercent}%`;
    if (strokeBadge) strokeBadge.textContent = `Zone: ${result.strokeMinPercent}-${result.strokeMaxPercent}%`;

    // The banner names what each channel was really sent this tick, and is
    // silent unless the session is running: the edge flag survives a pause on
    // purpose, so it used to keep claiming an active secondary through a
    // watchdog pause with every motor stopped.
    const cutoffEl = document.getElementById('cutoffNotice');
    if (cutoffEl) {
        const cutoffText = describeCutoffNotice({
            sessionStatus: state.sessionStatus,
            isEdged: state.isEdged,
            orgasmMode: state.orgasmMode,
            stallGuardEngaged: state.stallGuardEngaged,
            primaryPercent: result.primaryPercent,
            secondaryPercent: result.secondaryPercent,
            crawlPercent: clampCrawlPercent(advancedSettings.crawlPercent),
            hasSecondary: stimulationRoles().hasSecondary
        });
        cutoffEl.textContent = cutoffText;
        cutoffEl.classList.toggle('hidden', !cutoffText);
    }

    const stallNotice = document.getElementById('stallGuardNotice');
    if (stallNotice) {
        if (state.stallGuardEngaged) {
            stallNotice.textContent = describeStallPauseNotice({
                mode: state.activeMode,
                ceilingBehaviour: advancedSettings.ceilingBehaviour
            });
        } else if (stallNotice.textContent !== '') {
            // Emptied as well as hidden: a banner that is not engaged has
            // nothing true to say, and a sentence left behind display:none
            // is one paint away from being shown for the wrong mode.
            stallNotice.textContent = '';
        }
        stallNotice.classList.toggle('hidden', !state.stallGuardEngaged);
    }

    updateWarmupBadge();
    updateGameNotice();

    let secondary = result.secondaryPercent;
    if (state.activeMode === 'script' && scriptFeed?.hasTrack() && advancedSettings.scriptSecondChannel !== 'off') {
        const t = scriptFeed.scriptNow();
        const time = Number.isFinite(t) ? t : NaN;
        if (secondaryTrack) {
            secondary = secondaryFromScript(posAt(secondaryTrack, time), sentPrimary);
        } else {
            const rhythm = rhythmAt(scriptFeed.track(), time, {
                invert: effectiveInvert(scriptFeed.meta(), scriptFeed.settings())
            });
            secondary = complementSecondary(sentPrimary, scriptMotion(rhythm.meanSpeed));
        }
        if (state.scriptExpand > 1) secondary = Math.min(100, Math.round(secondary * state.scriptExpand));
    }
    state.strokerSpeed = sentPrimary;
    state.prostateSpeed = secondary;
    if (strokerVal) strokerVal.textContent = `${sentPrimary}%`;
    if (strokerBar) strokerBar.style.width = `${sentPrimary}%`;
    if (prostateVal) prostateVal.textContent = `${secondary}%`;
    if (prostateBar) prostateBar.style.width = `${secondary}%`;
    paintDriveReasons(approachEase);
    dispatchHardware(sentPrimary, secondary, result.strokeMinPercent, result.strokeMaxPercent);
    paintPlayerHud();
    renderLiveCalibration();
    paintClearFace();
    paintIntensityCreep();
}

function paintDriveReasons(approachEase) {
    const liveOn = Boolean(liveCalibration.enabled);
    const lift = (liveCalibration.hrLift?.single || 0) + (liveCalibration.hrLift?.dual || 0) + (liveCalibration.hrvLift || 0);
    document.getElementById('liveEdgeBadge')?.classList.toggle('hidden', !liveOn);
    const looseBadge = document.getElementById('loosenBadge');
    if (looseBadge) {
        looseBadge.classList.toggle('hidden', !(lift > 0));
        const amount = document.getElementById('loosenAmountText');
        if (amount) amount.textContent = String(Math.round(lift));
    }
    const el = document.getElementById('driveChips');
    if (!el) return;
    const running = state.sessionStatus === 'RUNNING';
    const chips = activeDriveChips({
        spike: running && !state.orgasmMode && approachEase < 0.999,
        rider: running && !state.orgasmMode && (state.activeMode === 'edgerider' || state.teaseMode === 'edgerider'),
        settle: state.settleSecondsLeft > 0,
        resume: Boolean(state.resumeEdgeRecovery && Date.now() < (state.resumeEdgeHoldUntil || 0)),
        hrv: Boolean(state.hrvAgreeHold || (state.hrvHolding && state.isEdged)),
        crawl: running && Boolean(state.isEdged) && !state.orgasmMode && !state.stallGuardEngaged,
        stall: Boolean(state.stallGuardEngaged)
    });
    const html = chips.map((chip) => `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-900/95 border border-slate-600 text-slate-200" title="${chip.title}">${chip.text}</span>`).join('');
    if (el.innerHTML !== html) el.innerHTML = html;
    el.classList.toggle('hidden', chips.length === 0);
}

// Physical stroke bounds to send to the toys. engine.js has ALREADY mapped
// strokeMin/strokeMax into the hardware envelope, so they are passed through.
function effectiveStrokeRange(strokeMin, strokeMax) {
    const env = normalizeEnvelope(advancedSettings.handyHwMin, advancedSettings.handyHwMax);
    return { min: strokeMin, max: strokeMax, env };
}

// The saved Handy setup stroke range (0-100), before the end-stop margin.
function handySavedRange() {
    return normalizeEnvelope(advancedSettings.handyHwMin, advancedSettings.handyHwMax);
}

// The range limits in force: the session range the Handy buttons moved to,
// otherwise the saved setup range.
function handyActiveRange() {
    return strokeChanged(handySession) ? currentStroke(handySession) : handySavedRange();
}

function handyHspWindow() {
    // Beat sync strokes across the whole range in force, pulled off the ends
    // by the end-stop margin exactly as the saved range is.
    const env = handyActiveRange();
    return { envMin: env.min, envMax: env.max, endMargin: advancedSettings.handyEndMargin };
}

function handyBeatSyncWanted() {
    return Boolean(handyHsp && scriptFeed && scriptFeed.hasTrack())
        && state.activeMode === 'script'
        && handyConnected
        && state.handyRole === 'primary'
        && handyHsp.beatSync()
        && !handyHsp.unavailable();
}

function releaseHandyHsp() {
    if (!handyHsp || handyHspReleasing) return handyHspReleasing || Promise.resolve(true);
    handyHspReleasing = handyHsp.release().catch(() => false).finally(() => { handyHspReleasing = null; });
    return handyHspReleasing;
}

function handyRhythmTarget(primarySpeed, range) {
    const settings = scriptFeed.settings();
    const t = scriptFeed.scriptNow();
    const rhythm = rhythmAt(scriptFeed.track(), t === null ? NaN : t, { invert: effectiveInvert(scriptFeed.meta(), settings) });
    const limits = handyHsp ? handyHsp.deviceLimits() : {};
    const approach = settings.scriptStrokeModel === 'keep' ? 'slow' : settings.scriptApproach;
    return hampTarget(rhythm, primarySpeed, {
        envMin: range.env.min,
        envMax: range.env.max,
        travelMm: limits.travelMm,
        maxSpeedMmS: limits.maxSpeedMmS,
        maxSpeed: settings.scriptMaxSpeed,
        approach
    });
}

function routeTheHandy(primarySpeed, targetHandySpeed, range, force) {
    const route = handyScriptRoute({
        scriptDrives: Boolean(scriptFeed && scriptFeed.isActive()),
        hspOwns: Boolean(handyHsp && handyHsp.owns()),
        releasing: Boolean(handyHspReleasing),
        role: state.handyRole
    });
    if (route === 'hsp' && !(force && state.sessionStatus === 'IDLE')) {
        const allowance = state.handyRole === 'primary' ? primarySpeed : 0;
        if (!force && handyHsp.owns()) handyHsp.setWindow(handyHspWindow()).catch(() => {});
        handyHsp.dispatch({ allowance, cap: state.handyMaxCap, force });
        return null;
    }
    if (route === 'hsp' || route === 'release') {
        if (force) handyHsp.dispatch({ allowance: 0, force: true });
        if (!handyHspReleasing) releaseHandyHsp();
        return null;
    }
    if (route === 'rhythm') {
        const target = handyRhythmTarget(primarySpeed, range);
        const handyCap = (state.handyMaxCap ?? 100) / 100;
        return { speed: Math.round(target.speed * handyCap), min: target.strokeMin, max: target.strokeMax };
    }
    return { speed: targetHandySpeed, min: range.min, max: range.max };
}

function dispatchHardware(primarySpeed, secondarySpeed, strokeMin, strokeMax, force = false) {
    const forceSend = Boolean(force || state.hardwareForce);
    state.hardwareForce = false;
    if (isRemotePage) return;

    let targetHandySpeed = 0;
    const handyCap = (state.handyMaxCap ?? 100) / 100;
    if (state.handyRole === 'primary') {
        targetHandySpeed = Math.round(primarySpeed * handyCap);
    } else if (state.handyRole === 'secondary') {
        targetHandySpeed = Math.round(secondarySpeed * handyCap);
    } else {
        targetHandySpeed = 0;
    }

    const range = effectiveStrokeRange(strokeMin, strokeMax);

    // The end-stop margin is The Handy's alone: it is a property of that
    // carriage and its firmware, not of the session, so it is applied in the
    // driver and the funscript export still records what the engine asked
    // for. A T-Code or Intiface linear axis takes a wider zone as a longer,
    // slower stroke rather than a faster one, so they keep the envelope as is.
    const handyPlan = routeTheHandy(primarySpeed, targetHandySpeed, range, force);
    let handyEnv = range.env;
    if (handyPlan && strokeChanged(handySession)) {
        // The buttons moved the session range limits. EdgeLoop's stroke is
        // the one it generated, placed inside the session range instead of
        // the saved one, and the session range is the bound the driver keeps.
        const saved = handySavedRange();
        const session = currentStroke(handySession);
        if (handyPlan.speed > 0) {
            const mapped = mapStrokeToSessionRange({ min: handyPlan.min, max: handyPlan.max }, saved, session);
            handyPlan.min = mapped.min;
            handyPlan.max = mapped.max;
        }
        handyEnv = session;
    }
    if (handyPlan) handySession.lastHandyStroke = { min: handyPlan.min, max: handyPlan.max };
    if (handyPlan) dispatchHandy(handyPlan.speed, handyPlan.min, handyPlan.max, forceSend, handyEnv.min, handyEnv.max, advancedSettings.handyEndMargin);
    // Intiface linear axes run on their own per-leg timers; this call only
    // updates the planner inputs (and, with force, issues StopAllDevices).
    dispatchIntiface(primarySpeed, secondarySpeed, range.min, range.max, range.env.min, range.env.max, force);
    // Same for the direct T-Code serial device: a forced zero dispatch is an
    // immediate stop (every axis to rest on one line).
    dispatchTCode(primarySpeed, secondarySpeed, range.min, range.max, range.env.min, range.env.max, force);
    dispatchVacuglide(
        vacuglideSpeedFor(advancedSettings.vacuglideRole, primarySpeed, secondarySpeed, advancedSettings.vacuglideMaxCap),
        force
    );
}

// Queue a spoken cue (voice.js keeps a short queue, so back-to-back cues are
// all heard instead of cutting each other off). An `urgent` cue (signal
// lost, stop) jumps the queue and silences whatever was waiting.
function sessionVoiceVars() {
    return {
        hr: Math.round(Number.isFinite(state.sensorHr) ? state.sensorHr : (state.hrCurrent || 0)),
        maxHr: Math.round(Number.isFinite(state.effectiveMaxHr) ? state.effectiveMaxHr : 0),
        minHr: Math.round(Number.isFinite(state.effectiveMinHr) ? state.effectiveMinHr : 0),
        edges: state.edges || 0,
        minutes: Math.floor(Math.max(0, state.sessionSeconds || 0) / 60),
        done: state.trainEdgesDone || 0,
        need: clampTrainEdges(advancedSettings.trainEdges),
        hold: Math.max(0, clampTrainHoldSeconds(advancedSettings.trainHoldSeconds) - (state.trainHoldSeconds || 0))
    };
}

// The resting line for the dashboard. An emptied Resting prompt bank is a
// mute the wearer chose (the editor labels it so), and substituting the
// factory sentence put the exact line they had just deleted back on the
// cockpit at every idle moment. Empty means empty; paintIdlePrompt() then
// leaves the box hidden rather than inventing one.
function dashboardIdlePrompt() {
    const { text } = resolveVoiceCue(advancedSettings.voiceCues, 'idle', sessionVoiceVars());
    return text;
}

function paintIdlePrompt() {
    const text = state.lastSpokenPrompt || dashboardIdlePrompt();
    setMindgamePrompt(text, Boolean(text));
}

// Paint the cue on the dashboard. Speech follows the Audio toggle and stays
// off until the wearer turns it on, so a robotic browser voice is not the
// default. An installed voice (Kokoro, for example) is picked in that list.
// An emptied phrase bank still leaves the last line up and says nothing.
function cueVoice(key, urgent = false) {
    const lastTemplate = state.lastCueTemplateById?.[key] || '';
    const { text, template } = resolveVoiceCue(
        advancedSettings.voiceCues,
        key,
        sessionVoiceVars(),
        { lastTemplate }
    );
    if (!text) return;
    const now = Date.now();
    if (!urgent && text === state.lastSpokenPrompt && (now - (state.lastSpokenAt || 0) < 7000)) return;
    state.lastSpokenPrompt = text;
    state.lastSpokenAt = now;
    if (template) {
        if (!state.lastCueTemplateById) state.lastCueTemplateById = {};
        state.lastCueTemplateById[key] = template;
    }
    setMindgamePrompt(text, true);
    if (!advancedSettings.voiceEnabled) return;
    const voiceURI = advancedSettings.voiceURI || '';
    if (urgent) speakNow(text, voiceURI);
    else speakPrompt(true, text, voiceURI);
}

function warmupElapsedSeconds() {
    return Math.max(0, (state.sessionSeconds || 0) - (state.warmupOriginSeconds || 0));
}

function updateWarmupBadge() {
    const badge = document.getElementById('warmupBadge');
    const remainingEl = document.getElementById('warmupRemainingText');
    const warmupSeconds = effectiveWarmupMinutes() * 60;
    const elapsed = warmupElapsedSeconds();
    const scripting = state.activeMode === 'script' || state.teaseMode === 'script';
    const active = !scripting && state.sessionStatus === 'RUNNING' && warmupSeconds > 0 && elapsed < warmupSeconds;
    if (badge) badge.classList.toggle('hidden', !active);
    if (active && remainingEl) {
        const left = warmupSeconds - elapsed;
        remainingEl.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    }
}

function updateGameNotice() {
    const notice = document.getElementById('gameNotice');
    if (!notice) return;
    const text = describeGameNotice({
        activeMode: state.activeMode,
        sessionStatus: state.sessionStatus,
        oracleState: state.oracleState,
        oracleTimer: state.oracleTimer,
        trainState: state.trainState,
        trainHoldSeconds: state.trainHoldSeconds,
        trainEdgesDone: state.trainEdgesDone,
        trainHoldGoal: advancedSettings.trainHoldSeconds,
        trainEdgesGoal: advancedSettings.trainEdges,
        survivalSpeedFloor: state.survivalSpeedFloor,
        survivalOverdrive: state.survivalOverdrive,
        calibrationPass: state.calibrationPass,
        sessionSeconds: state.sessionSeconds,
        minSeconds: state.durationMinSeconds,
        maxSeconds: state.durationMaxSeconds,
        targetSeconds: state.chosenTargetSeconds,
        fixedLength: state.durationFixed
    });
    notice.textContent = text || 'GAME MODE ACTIVE';
    notice.classList.toggle('hidden', !text);
    renderCameEarlyButton();
    renderCalibration();
}

// Came Early is an accidental release in the tease modes. Survival and
// Calibration are climbs that are supposed to finish you, so that same
// button changes its words while either is selected.
function renderCameEarlyButton() {
    const kicker = document.getElementById('cameEarlyKicker');
    const label = document.getElementById('cameEarlyLabel');
    if (!cameEarlyBtn || !kicker || !label) return;
    const finishing = !isRemotePage && (state.activeMode === 'survival' || state.activeMode === 'calibrate');
    const calibrating = state.activeMode === 'calibrate';
    kicker.textContent = finishing ? 'The app' : 'Accidental';
    label.textContent = finishing ? 'Finished me' : 'Came Early';
    cameEarlyBtn.title = calibrating
        ? 'This finished you. The line locks under that heart rate, the toys ease down, and this session continues on Live Edge.'
        : finishing
            ? 'Survival finished you. This ends the run. Your Climax HR stays as typed.'
            : 'Log accidental release so local learning engine tightens limits next time.';
    paintClimaxButtons();
}

function calibrationHintText() {
    const on = state.activeMode === 'calibrate' || state.gameMode === 'calibrate';
    if (!on) return '';
    const which = state.calibrationPass === 'dual' ? 'Both toys are on, so this sets the dual max.' : 'Primary toy only, so this sets the single max.';
    if (Number.isFinite(state.calibrationProvisionalHr)) {
        const held = `Holding at ${state.calibrationProvisionalHr}.`;
        if (state.sessionStatus === 'PAUSED') {
            return `${which} ${held} Resume, then pause once more to lock this line and switch to Live Edge. Edged locks the exact heart rate now. The on-screen button says End session while you are stopped, so it does not take that second sample.`;
        }
        return `${which} ${held} Pause once more to lock this line and switch to Live Edge, or tap Edged to lock the exact heart rate.`;
    }
    if (state.calibrationNote) return state.calibrationNote;
    return `${which} Edged locks the heart rate you are on. A pause once the heart rate is up stops the session and holds a line 4 under that reading. Resume, then pause once more, and this session switches to Live Edge. Finished me locks a line 8 under the orgasm.`;
}

function renderCalibration() {
    const btn = document.getElementById('calibrateBtn');
    const hint = document.getElementById('calibrationHint');
    const on = state.activeMode === 'calibrate' || state.gameMode === 'calibrate';
    if (hint) {
        hint.textContent = calibrationHintText();
        hint.classList.toggle('hidden', !on);
    }
    paintEdgedButton();
    if (!btn) return;
    btn.textContent = on ? 'Calibrating' : 'Calibrate';
    btn.className = on
        ? 'px-2.5 py-1 rounded-lg border text-[10px] font-bold cursor-pointer bg-purple-950/40 border-purple-600 text-purple-200'
        : 'px-2.5 py-1 rounded-lg border text-[10px] font-bold cursor-pointer bg-rose-950/60 hover:bg-rose-900 border-rose-800 text-rose-200';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
}

// Calibration is a climb you arm on purpose. It is not a goal card, so leaving
// it has to be explicit: the button itself, a stroke, another goal, Stop, or
// Reset. Otherwise the accidental-release button stays "The app / Finished me".
function leaveCalibration() {
    if (state.gameMode !== 'calibrate' && state.activeMode !== 'calibrate') return false;
    if (state.gameMode === 'calibrate') state.gameMode = null;
    state.calibrationPass = null;
    state.calibrationPauseCount = 0;
    state.calibrationProvisionalHr = null;
    state.calibrationNote = '';
    if (state.activeMode === 'calibrate') state.activeMode = state.teaseMode;
    highlightModeCard();
    renderModeDetail();
    renderCalibration();
    updateEngine();
    return true;
}

// Validate the Session Setup duration fields and flag any bad one in red.
// Returns the parsed result; an invalid field means targetSeconds 0 (endless).
function validateDurationInputs() {
    const fixedInput = document.getElementById('paramFixedInput');
    const minInput = document.getElementById('paramMinInput');
    const maxInput = document.getElementById('paramMaxInput');
    const parsed = parseSessionDuration({
        mode: state.durationMode,
        fixedMinutes: fixedInput?.value,
        minMinutes: minInput?.value,
        maxMinutes: maxInput?.value
    });
    markInputValidity(fixedInput, !parsed.invalid.includes('fixed'));
    markInputValidity(minInput, !parsed.invalid.includes('min'));
    markInputValidity(maxInput, !parsed.invalid.includes('max'));
    return parsed;
}

function pickSessionTargetSeconds() {
    const parsed = validateDurationInputs();
    state.durationFallback = !parsed.valid;
    state.durationMinSeconds = parsed.minSeconds || 0;
    state.durationMaxSeconds = parsed.maxSeconds || 0;
    // Snapshotted at START: a Fixed length and a Mystery window typed with
    // the same number in both boxes hand out identical seconds, and only a
    // Fixed one opens the Oracle's window halfway. state.durationMode is
    // live and would change under a running session if the wearer tapped
    // another duration card.
    state.durationFixed = Boolean(parsed.fixedLength);
    return parsed.targetSeconds;
}

// Zero every per-session counter and its display. Called when a session
// stops, on Reset, and again on START so a new run can never inherit time,
// edges or motion samples from the previous one.
function resetSessionCounters() {
    restartHrvBaseline(hrvTracker);
    state.sessionSeconds = 0;
    state.chosenTargetSeconds = 0;
    state.durationMinSeconds = 0;
    state.durationMaxSeconds = 0;
    state.durationFixed = false;
    state.edges = 0;
    state.falseEdges = 0;
    state.falseEdgeHold = false;
    showEdgeSource('');
    state.pauses = 0;
    state.pausePendingCount = false;
    clearIntensityCreep();
    state.orgasmPhase = 'off';
    state.orgasmArmedAt = 0;
    state.climaxes = 0;
    state.cameEarlyCount = 0;
    state.sessionRestingHr = null;
    resetRestingWatch();
    state.peakHr = Number.isFinite(state.hrCurrent) ? state.hrCurrent : 70;
    state.isEdged = false;
    state.resumeEdgePainted = false;
    state.orgasmBoost = 0;
    state.decayUndo = 0;
    clearMicBoost(state);
    state.rampdownSecondsLeft = 45;
    state.warmupOriginSeconds = 0;
    state.resumeStatus = null;
    state.pauseReason = '';
    state.durationFallback = false;
    state.endgameFired = false;
    state.endgameHeldByOrgasm = false;
    state.strokerSpeed = 0;
    state.prostateSpeed = 0;
    clearSettle();
    funscriptSamples = [];
    funscriptSessionStart = 0;
    sessionLog.reset();
    const edgeEl = document.getElementById('edgeCount');
    const pauseEl = document.getElementById('pauseCount');
    const sVal = document.getElementById('strokerVal');
    const sBar = document.getElementById('strokerBar');
    const pVal = document.getElementById('prostateVal');
    const pBar = document.getElementById('prostateBar');
    if (edgeEl) edgeEl.textContent = "0";
    const falseEl = document.getElementById('falseEdgeCount');
    if (falseEl) falseEl.textContent = "0";
    if (pauseEl) pauseEl.textContent = "0";
    const climaxResetEl = document.getElementById('climaxCount');
    if (climaxResetEl) climaxResetEl.textContent = "0";
    const earlyResetEl = document.getElementById('cameEarlyCount');
    if (earlyResetEl) earlyResetEl.textContent = "0";
    if (sVal) sVal.textContent = "0%";
    if (sBar) sBar.style.width = "0%";
    if (pVal) pVal.textContent = "0%";
    if (pBar) pBar.style.width = "0%";
    document.getElementById('cutoffNotice')?.classList.add('hidden');
    updateTimerDisplay();
}

function resetGameState() {
    state.oracleState = 'IDLE';
    state.oracleTimer = 0;
    state.survivalSpeedFloor = 18;
    state.survivalTimer = 0;
    state.survivalEdges = 0;
    state.survivalOverdrive = 0;
    // Edges already counted before Survival was switched on do not step it.
    state.survivalEdgesSeen = state.edges || 0;
    state.survivalBreachTicks = 0;
    state.survivalLastReadingAt = null;
    state.trainState = 'climb';
    state.calibrationPass = null;
    state.calibrationPauseCount = 0;
    state.calibrationProvisionalHr = null;
    state.calibrationNote = '';
    state.calibrationSettlePause = false;
    state.trainHoldSeconds = 0;
    state.trainEdgesDone = 0;
    state.edgeStallSeconds = 0;
    state.stallPauseElapsed = 0;
    state.stallGuardEngaged = false;
    state.ruinHoldSeconds = 0;
    state.ruinRideSeconds = 0;
    state.lastSpokenPrompt = '';
    document.getElementById('stallGuardNotice')?.classList.add('hidden');
    document.getElementById('gameNotice')?.classList.add('hidden');
}

function tickSessionGuardsAndGames() {
    if (state.sessionStatus !== 'RUNNING') return;

    // Ruin keeps stroking through the edge. The dead stop starts only after
    // the pulse has stayed on the mark long enough to be past a casual touch,
    // then holds for RUIN_LOCK_SECONDS. A game does not use this ending; it
    // only borrows Ruin's stroke when that is the selected mode.
    if (state.activeMode === 'ruin') {
        if (state.ruinHoldSeconds > 0) state.ruinHoldSeconds -= 1;
        else if (state.isEdged) {
            state.ruinRideSeconds += 1;
            if (state.ruinRideSeconds >= RUIN_RIDE_SECONDS) {
                state.ruinHoldSeconds = RUIN_LOCK_SECONDS;
                state.ruinRideSeconds = 0;
            }
        } else {
            state.ruinRideSeconds = 0;
        }
    } else if (state.ruinHoldSeconds > 0 || state.ruinRideSeconds > 0) {
        state.ruinHoldSeconds = 0;
        state.ruinRideSeconds = 0;
    }

    // Guards and games judge against the SAME ceiling the engine used on its
    // last tick (after dual-stim / decay / learned offsets), never the raw
    // typed Climax HR, and against the pulse the SENSOR reported: the
    // microphone boost moves the engine's speed, never a guard or a game.
    const ceiling = Number.isFinite(state.effectiveMaxHr) ? state.effectiveMaxHr : readHrLimits().maxHr;
    const hr = Number.isFinite(state.sensorHr) ? state.sensorHr : state.hrCurrent;
    const nearCeiling = hr >= (ceiling - 2);

    // The stall guard only has something to cut in Crawl mode: with Full
    // Stop the primary is already parked at 0% at the ceiling. Whenever its
    // preconditions are not met (guard off, Full Stop, orgasm, a game mode)
    // an engaged guard is released at once, even with the pulse still parked
    // at the ceiling.
    const crawlAtCeiling = advancedSettings.ceilingBehaviour !== 'stop';
    const guardArmed = Boolean(advancedSettings.stallGuard) && crawlAtCeiling && !state.orgasmMode
        && state.activeMode !== 'oracle' && !isUncappedClimb() && state.activeMode !== 'edgetrain'
        && state.activeMode !== 'finisher' && state.activeMode !== 'edgerider' && state.activeMode !== 'script';
    const guard = tickStallGuard(
        { holdSeconds: state.edgeStallSeconds, pauseSeconds: state.stallPauseElapsed, engaged: state.stallGuardEngaged },
        {
            armed: guardArmed,
            isEdged: (Number.isFinite(state.edgeTriggerHr) ? hr >= state.edgeTriggerHr : state.isEdged) || hrvGuardHold(),
            holdTimeoutSeconds: advancedSettings.stallGuardSeconds,
            pauseTimeoutSeconds: advancedSettings.stallPauseSeconds
        }
    );
    state.edgeStallSeconds = guard.holdSeconds;
    state.stallPauseElapsed = guard.pauseSeconds;
    state.stallGuardEngaged = guard.engaged;
    if (guard.justEngaged) cueVoice('stallHalt');
    if (guard.justResumed) cueVoice('stallResume');
    if (guard.justReleased) cueVoice('stallRecover');

    const warmupSeconds = effectiveWarmupMinutes() * 60;
    if (warmupSeconds > 0 && warmupElapsedSeconds() === warmupSeconds) {
        cueVoice('warmupDone');
    }

    const encourageEvery = clampEncourageSeconds(advancedSettings.voiceEncourageSeconds);
    if (
        encourageEvery > 0
        && state.sessionStatus === 'RUNNING'
        && !state.orgasmMode
        && state.sessionSeconds > 0
        && state.sessionSeconds % encourageEvery === 0
    ) {
        cueVoice('encourage');
    }

    // The gate and the cap come from the APPLIED settings. Dragging a
    // Session Setup slider previews on the meter; only Apply commits it,
    // so dismissing the modal can never change the running session.
    if (advancedSettings.micEnabled && state.micAnalyser) {
        const level = sampleMicLevel(state);
        state.micBoost = micBoostFromLevel(
            level,
            clampMicGate(advancedSettings.micSensitivityThreshold),
            clampMicBoostBpm(advancedSettings.micBoostMaxBpm)
        );
        paintMicMeter(level);
    } else if (!state.isTestingMic) {
        clearMicBoost(state);
        document.getElementById('micActiveBadge')?.classList.add('hidden');
    }

    if (state.activeMode === 'oracle') {
        if (state.oracleState === 'IDLE' || state.oracleState === 'APPROACH') {
            if (state.oracleState !== 'APPROACH') {
                state.oracleState = 'APPROACH';
                cueVoice('oracleWatching');
            }
            if (state.isEdged) {
                state.oracleState = 'HOLD';
                state.oracleTimer = 15;
                cueVoice('oracleHold');
            }
        } else if (state.oracleState === 'HOLD') {
            state.oracleTimer = Math.max(0, state.oracleTimer - 1);
            if (state.oracleTimer <= 0) {
                const timing = oracleTiming({
                    sessionSeconds: state.sessionSeconds,
                    minSeconds: state.durationMinSeconds,
                    maxSeconds: state.durationMaxSeconds,
                    targetSeconds: state.chosenTargetSeconds,
                    fixedLength: state.durationFixed
                });
                const fate = rollOracleFate(timing, { endgameType: state.endgameType });
                if (fate === 'CLIMAX') {
                    state.oracleState = 'CLIMAX';
                    // Arm Force Orgasm without its own bank so Oracle climax
                    // is the one phrase the wearer hears.
                    if (!state.orgasmMode) setOrgasmMode(true, { count: true });
                    cueVoice('oracleClimax');
                } else if (fate === 'DENIAL') {
                    state.oracleState = 'DENIAL';
                    stopSession('Oracle Denial', 'The Oracle chooses denial.');
                    return;
                } else if (fate === 'RAMPDOWN') {
                    // Soft Landing is the ending the wearer picked, so the
                    // Oracle hands the session to that tease-down instead of
                    // arming Force Orgasm on a coin flip.
                    state.oracleState = 'RAMPDOWN';
                    state.endgameFired = true;
                    cueVoice('oracleSoftLanding');
                    handleTargetTimeReached();
                    return;
                } else {
                    state.oracleState = 'PURGATORY';
                    state.oracleTimer = 0;
                    cueVoice(timing.canEnd ? 'oraclePurgatory' : 'oracleNotYet');
                }
            }
        } else if (state.oracleState === 'CLIMAX') {
            // app.js switched Force Orgasm on with the roll; if the wearer
            // taps it off again the climax is withdrawn and the ceiling
            // rules apply as in APPROACH (the engine cuts CLIMAX at the
            // ceiling too, this keeps the game state honest).
            if (!state.orgasmMode) {
                state.oracleState = 'APPROACH';
                cueVoice('oracleWithdrawn');
            }
        } else if (state.oracleState === 'PURGATORY') {
            // Purgatory lasts 28 s, but the edge flag is only cleared once the
            // pulse has genuinely dropped below the release band; resetting it
            // while HR still sits at the ceiling would count a phantom edge.
            state.oracleTimer += 1;
            if (state.oracleTimer >= 28 && gameEdgeReleased(hr, ceiling, state.edgeTriggerHr, { orgasmMode: state.orgasmMode }) && !hrvGuardHold()) {
                state.oracleState = 'APPROACH';
                state.oracleTimer = 0;
                state.isEdged = false;
                cueVoice('oracleReset');
            }
        }
    } else if (isUncappedClimb() && !Number.isFinite(state.calibrationProvisionalHr)) {
        // Edges counted before this game was switched on are ignored. Each
        // new one raises the mark 1 BPM and the speed a step. The clock is
        // slow on purpose: half an hour of it is still a build, not a finish.
        const seen = state.survivalEdgesSeen || 0;
        const gained = Math.max(0, (state.edges || 0) - seen);
        state.survivalEdges = (state.survivalEdges || 0) + gained;
        state.survivalEdgesSeen = state.edges || 0;
        state.survivalTimer += 1;
        const drive = survivalDrive({ seconds: state.survivalTimer, edges: state.survivalEdges });
        state.survivalSpeedFloor = drive.floor;
        state.survivalOverdrive = drive.overdriveBpm;
    } else if (state.activeMode === 'edgetrain') {
        const next = tickEdgeTraining(
            { state: state.trainState, holdSeconds: state.trainHoldSeconds, edgesDone: state.trainEdgesDone },
            {
                isEdged: state.isEdged,
                released: gameEdgeReleased(hr, ceiling, state.edgeTriggerHr, { orgasmMode: state.orgasmMode }) && !hrvGuardHold(),
                holdGoal: advancedSettings.trainHoldSeconds,
                edgesGoal: advancedSettings.trainEdges,
                orgasmMode: state.orgasmMode
            }
        );
        state.trainState = next.state;
        state.trainHoldSeconds = next.holdSeconds;
        state.trainEdgesDone = next.edgesDone;
        if (next.justHold) cueVoice('trainHold');
        if (next.justCounted && !next.justFinished) cueVoice('trainHeld');
        if (next.justDropped) cueVoice('trainDrop');
        if (next.justFinished) {
            if (!state.orgasmMode) setOrgasmMode(true, { count: true });
            cueVoice('trainFinish');
        }
    } else if (state.gameMode === 'nnn' && state.sessionStatus === 'RUNNING') {
        const held = tickNnnHold(nnnState, state.isEdged);
        nnnState = held.state;
        if (held.counted) noteNnnEdge();
        saveNnn();
        paintNnn();
    }
}

function primaryStrokeLive() {
    if (handyConnected && state.handyRole === 'primary') return 1;
    if (isIntifaceConnected() && Array.from(intifaceDevices.values()).some((dev) => (dev.axes || []).some((axis) => axis.role === 'primary' && !axis.inert))) return 1;
    if (isTCodeConnected()) {
        const dev = getTCodeDevice();
        if (dev && Array.isArray(dev.axes) && dev.axes.some((axis) => axis.role === 'primary')) return 1;
    }
    return 0;
}

// What one dev-log sample holds. A pause records speed 0 and the reason,
// so a later look can tell a button tap from a safety stop.
function sessionLogFields(now = Date.now()) {
    const paused = state.sessionStatus === 'PAUSED';
    const range = effectiveStrokeRange(state.strokeMin, state.strokeMax);
    const started = funscriptSessionStart || now;
    return {
        t: Math.max(0, now - started),
        hr: state.sensorHr,
        engineHr: state.effectiveHr,
        mic: state.micApplied,
        speed: paused ? 0 : state.strokerSpeed,
        secondary: paused ? 0 : state.prostateSpeed,
        strokeMin: range.min,
        strokeMax: range.max,
        edged: state.isEdged,
        orgasm: state.orgasmMode,
        stall: state.stallGuardEngaged,
        edges: state.edges,
        mode: state.teaseMode,
        game: state.gameMode || '',
        status: state.sessionStatus,
        hrSignal: state.hrSignalState,
        scriptMs: scriptFeed && state.activeMode === 'script' ? scriptFeed.scriptNow() : 0,
        offsetMs: scriptFeed ? scriptFeed.offset() : 0,
        expand: Math.round((Number(state.scriptExpand) || 1) * 100),
        climax: Math.round((Number(state.scriptClimax) || 0) * 100),
        ceiling: state.effectiveMaxHr,
        ...(state.lastEdgeSource ? { edgeSource: state.lastEdgeSource } : {}),
        primaryOn: primaryStrokeLive(),
        intensity: state.intensityValue,
        pauseReason: paused ? state.pauseReason : '',
        handy: handyLogSample(),
        ...(hrvSnapshotCache && hrvSnapshotCache.usable && Number.isFinite(hrvSnapshotCache.changePercent)
            ? { hrvChange: hrvSnapshotCache.changePercent } : {})
    };
}

function handyLogSample() {
    return {
        connected: Boolean(handyConnected),
        mode: handyDeviceMode,
        beatSync: Boolean(handyHsp && handyHsp.owns()),
        sessionIntensity: currentIntensity(handySession),
        sessionRange: currentStroke(handySession),
        strokeSent: handySession.lastHandyStroke,
        pauses: state.pauses || 0,
        climaxes: state.climaxes || 0,
        cameEarlyCount: state.cameEarlyCount || 0
    };
}

// Handy diagnostics for the local session log: button read-backs, the power
// button, device mode, API errors, and the session range and intensity.
let handyDeviceMode = null;
function logHandyEvent(entry = {}) {
    if (entry.kind === 'mode' && Number.isFinite(entry.mode)) handyDeviceMode = entry.mode;
    if (!sessionLogWanted() || isRemotePage) return;
    const live = state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN' || state.sessionStatus === 'PAUSED';
    if (!live) return;
    const now = Date.now();
    if (funscriptSessionStart === 0) funscriptSessionStart = now;
    const snap = handyLogSample();
    sessionLog.handy({
        ...entry,
        t: Math.max(0, now - funscriptSessionStart),
        status: state.sessionStatus,
        sessionIntensity: snap.sessionIntensity,
        sessionRange: snap.sessionRange,
        strokeSent: snap.strokeSent,
        pauses: snap.pauses,
        liveCalibration: liveCalibrationActive(liveCalibration, state.activeMode),
        ...(hrvSnapshotCache && hrvSnapshotCache.usable && Number.isFinite(hrvSnapshotCache.changePercent)
            ? { hrvChange: hrvSnapshotCache.changePercent } : {})
    });
}

// Events from the beat-sync (HSP) connection: button stages and clicks,
// mode changes, and the other events it only logs.
function logBeatSyncEvent(type, data) {
    const d = data && typeof data === 'object' ? data : {};
    const entry = { source: 'beat-sync', reason: String(type || '') };
    if (type === 'button_event') {
        entry.kind = 'button-event';
        const bits = [];
        if (d.button !== undefined) bits.push(`button ${d.button}`);
        if (d.event !== undefined) bits.push(`event ${d.event}`);
        if (d.powerStage) bits.push(String(d.powerStage));
        if (d.powerClick) bits.push(`click (${d.powerClick})`);
        entry.action = bits.join(' ') || 'button_event';
    } else if (type === 'mode_changed') {
        entry.kind = 'mode';
        if (d.mode !== undefined && Number.isFinite(Number(d.mode))) entry.mode = Number(d.mode);
    } else {
        entry.kind = 'session';
    }
    if (typeof data === 'string' && data) entry.message = data;
    logHandyEvent(entry);
}

function captureSessionLog(now = Date.now()) {
    if (!sessionLogWanted() || isRemotePage) return;
    const live = state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN' || state.sessionStatus === 'PAUSED';
    if (!live) return;
    if (funscriptSessionStart === 0) funscriptSessionStart = now;
    sessionLog.observe(sessionLogFields(now));
}

// The cockpit number. "--" until a monitor or the simulator has actually spoken.
function liveHrText(bpm = state.hrCurrent) {
    const simulated = !isRemotePage && Boolean(state.simEngaged);
    const linked = isRemotePage ? Boolean(state.hrReadingSeen) : (isBleConnected() || simulated);
    return formatLiveHr({
        bpm,
        linked,
        simulated,
        seen: Boolean(state.hrReadingSeen) || simulated
    });
}

function paintLiveHr(bpm = state.hrCurrent) {
    const label = liveHrText(bpm);
    const hrDisplay = document.getElementById('hrDisplay');
    if (hrDisplay) hrDisplay.textContent = label;
    return label;
}

// 250ms Live Funscript Sampling Loop (4Hz). Records what was really sent to
// the toys (speed plus the physical stroke zone); the buffer is capped at
// four hours, oldest dropped first.
setInterval(() => {
    if (isRemotePage) return;
    const active = state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN';
    // A pause is part of the timeline too: the motors are stopped, so record
    // explicit zero-speed samples rather than leaving a hole the export
    // would have to guess about.
    const paused = state.sessionStatus === 'PAUSED' && funscriptSessionStart > 0;
    if (active || paused) {
        const now = Date.now();
        if (funscriptSessionStart === 0) funscriptSessionStart = now;
        const sample = sessionLogFields(now);
        pushSample(funscriptSamples, {
            at: sample.t,
            speed: sample.speed,
            secondary: sample.secondary,
            strokeMin: sample.strokeMin,
            strokeMax: sample.strokeMax
        });
        if (sessionLogWanted()) sessionLog.observe(sample);
    }
}, 250);

// Record one heart-rate notification from the sensor or the simulator.
// Every packet refreshes the watchdog's packet clock; only a usable BPM
// (35-250) updates the displayed pulse, the history and the engine, so a
// 0 BPM "no contact" packet holds the last value instead of dropping to 0.
// Live RMSSD tracker. Fed from the RR intervals on each heart-rate packet.
const hrvTracker = createHrvTracker();
let hrvSnapshotCache = null;
let approachMark = null;
let lastApproachSample = { hrRate: 0, hrvRate: 0, hrScore: 0, hrvScore: 0 };

function creepApproachScores() {
    const min = state.effectiveMinHr;
    const max = state.effectiveMaxHr;
    const hr = Number.isFinite(state.sensorHr) ? state.sensorHr : state.hrCurrent;
    const span = Math.max(1, (Number(max) || 0) - (Number(min) || 0));
    const hrScore = Number.isFinite(hr) && Number.isFinite(min) ? Math.max(0, (hr - min) / span) : 0;
    const snap = hrvSnapshotCache;
    const hrvScore = snap && snap.usable && Number.isFinite(snap.changePercent)
        ? Math.max(0, snap.changePercent / Math.max(1, snap.config.thresholdPercent)) : 0;
    return { hrScore, hrvScore };
}

function sessionApproachEase(sensorHr, minHr, maxHr, snap, now) {
    const span = Math.max(1, maxHr - minHr);
    const hrScore = Number.isFinite(sensorHr) ? Math.max(0, (sensorHr - minHr) / span) : 0;
    const hrvScore = snap && snap.usable && Number.isFinite(snap.changePercent)
        ? Math.max(0, snap.changePercent / Math.max(1, snap.config.thresholdPercent)) : 0;
    let hrRate = 0;
    let hrvRate = 0;
    if (approachMark && now > approachMark.t) {
        const dt = (now - approachMark.t) / 1000;
        if (dt >= 0.2 && dt <= 5) {
            hrRate = (hrScore - approachMark.hrScore) / dt;
            hrvRate = (hrvScore - approachMark.hrvScore) / dt;
        }
    }
    approachMark = { t: now, hrScore, hrvScore };
    lastApproachSample = { hrRate, hrvRate, hrScore, hrvScore };
    const ease = approachMultiplier({
        hrScore,
        hrvScore,
        hrRate,
        hrvRate,
        atEdge: state.isEdged,
        near: (Number(advancedSettings.spikeBrakeNearPercent) || 50) / 100,
        horizonS: Number(advancedSettings.spikeBrakeHorizon) || 12,
        floor: (Number(advancedSettings.spikeBrakeFloorPercent) || 40) / 100
    });
    if (advancedSettings.spikeBrake === false) return 1;
    return ease;
}

function noteEdgeRiderUnder(now) {
    const riding = state.sessionStatus === 'RUNNING' && (
        state.activeMode === 'edgerider'
        || (state.activeMode === 'calibrate' && Number.isFinite(state.calibrationProvisionalHr) && state.teaseMode === 'edgerider')
    );
    if (!riding) {
        state.edgeRiderUnderSeconds = 0;
        state.edgeRiderUnderAt = 0;
        return 0;
    }
    const closeness = Number(lastApproachSample.hrScore) || 0;
    const prev = state.edgeRiderUnderAt || 0;
    state.edgeRiderUnderAt = now;
    if (!prev) return 0;
    let dt = (now - prev) / 1000;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(2, dt);
    if (closeness >= 0.85) {
        state.edgeRiderUnderSeconds = 0;
        return 0;
    }
    state.edgeRiderUnderSeconds = Math.min(60, (state.edgeRiderUnderSeconds || 0) + dt);
    return state.edgeRiderUnderSeconds;
}

function refreshHrv(now = Date.now()) {
    const running = state.sessionStatus === 'RUNNING' || state.sessionStatus === 'PAUSED';
    const savedThreshold = clampHrvThresholdPercent(advancedSettings.hrvThresholdPercent);
    const liveThreshold = appliedLiveHrv(liveCalibration, savedThreshold, state.activeMode);
    const settings = liveThreshold === savedThreshold
        ? advancedSettings
        : { ...advancedSettings, hrvThresholdPercent: liveThreshold };
    const minHr = state.effectiveMinHr;
    const typed = Number.isFinite(state.typedCeilingHr) ? state.typedCeilingHr : state.effectiveMaxHr;
    const hrNow = Number.isFinite(state.sensorHr) ? state.sensorHr : state.hrCurrent;
    let hrScore = null;
    if (Number.isFinite(hrNow) && Number.isFinite(minHr) && Number.isFinite(typed) && typed > minHr) {
        hrScore = Math.max(0, (hrNow - minHr) / (typed - minHr));
    }
    const snap = updateHrvState(hrvTracker, settings, { now, sessionRunning: running, hrScore });
    hrvSnapshotCache = snap;
    paintHrv(snap);
    return snap;
}

function paintHrv(snap) {
    const box = document.getElementById('hrvReadout');
    const value = document.getElementById('hrvDisplay');
    // Shown whenever the monitor has sent RR intervals, so the wearer can
    // watch RMSSD and pick thresholds before turning HRV detection on.
    const show = hrvTracker.sawRr;
    if (box) {
        box.classList.toggle('hidden', !show);
        box.classList.toggle('flex', show);
    }
    if (value) value.textContent = formatRmssd(snap && snap.rmssd);
    const status = document.getElementById('hrvStatusText');
    if (status && snap) {
        const ms = (v) => (Number.isFinite(v) ? `${Math.round(v)} ms` : '--');
        const pct = Number.isFinite(snap.changePercent) ? `${snap.changePercent >= 0 ? '' : '+'}${Math.round(-snap.changePercent)}%` : '--';
        const words = {
            off: 'HRV detection is off.',
            'no-rr': 'No RR intervals received yet. HRV needs a monitor that sends them (most chest straps do).',
            collecting: 'Collecting RR intervals...',
            baseline: 'Learning your RMSSD baseline...',
            ready: 'RMSSD ready. The baseline is learned once a session starts.',
            live: snap.signal ? 'HRV signal is past the threshold.' : 'HRV live.'
        };
        status.textContent = `${words[snap.status] || ''} RMSSD ${ms(snap.rmssd)}, baseline ${ms(snap.baselineMs)}, change ${pct}.`;
    }
}

function recordHrReading(bpm, sensorContact = null, now = Date.now(), rrIntervalsMs = null) {
    if (Array.isArray(rrIntervalsMs) && rrIntervalsMs.length) pushRrIntervals(hrvTracker, rrIntervalsMs, now, sensorContact);
    const valid = hrWatchdog.recordPacket(now, bpm, sensorContact);
    state.hrNoContact = !valid || sensorContact === false;
    document.getElementById('hrContactHint')?.classList.toggle('hidden', !state.hrNoContact);
    if (!valid) return false;
    state.hrCurrent = bpm;
    state.hrReadingSeen = true;
    state.lastHrTimestamp = now;
    state.history.push(bpm);
    if (state.history.length > 60) state.history.shift();
    const hrvSnap = refreshHrv(now);
    const rmssd = hrvSnap && Number.isFinite(hrvSnap.rmssd) ? hrvSnap.rmssd : null;
    if (!Array.isArray(state.hrvHistory)) state.hrvHistory = [];
    state.hrvHistory.push(rmssd);
    if (state.hrvHistory.length > 60) state.hrvHistory.shift();
    if (state.hrSignalPaused) handleHrSignalReturned();
    updateEngine();
    syncTelemetry();
    return true;
}

// Human message for the disconnect banner: which device, for how long, why.
function describeHrLoss(verdict) {
    const name = state.hrDeviceName || 'Heart-rate monitor';
    const secs = Math.max(1, Math.round((verdict.sinceValidMs || 0) / 1000));
    const why = verdict.sourceLost
        ? 'no heart-rate sensor is linked'
        : verdict.noContact
            ? 'the sensor is transmitting but reports no pulse; check skin contact'
            : 'no packets received';
    return `${name}: no valid heart-rate reading for ${secs} s (${why}). Motors paused for safety.`;
}

// Overlay on the chart, the "holding" hint and the "no skin contact" hint.
// `verdict` null hides everything.
function renderHrSignal(verdict) {
    const overlay = document.getElementById('staleAlert');
    const overlayText = document.getElementById('staleAlertText');
    const holdHint = document.getElementById('hrHoldHint');
    const contactHint = document.getElementById('hrContactHint');
    const status = verdict ? verdict.status : 'ok';
    const secs = verdict ? Math.round((verdict.sinceValidMs || 0) / 1000) : 0;
    overlay?.classList.toggle('hidden', status !== 'stale');
    if (overlayText && status === 'stale') {
        overlayText.textContent = `WATCHDOG: NO HEART-RATE READING FOR ${secs} S, MOTORS HALTED`;
    }
    holdHint?.classList.toggle('hidden', status !== 'holding');
    if (holdHint && status === 'holding') holdHint.textContent = `HOLDING LAST READING (${secs} s)`;
    contactHint?.classList.toggle('hidden', !(verdict && verdict.noContact));
}

let hrSignalBadgeTimer = null;
// Small badge next to the BPM. `ms` 0 keeps it until the next transport
// change; otherwise it hides itself.
function showHrSignalBadge(text, ms) {
    const badge = document.getElementById('hrSignalBadge');
    if (!badge) return;
    if (hrSignalBadgeTimer) clearTimeout(hrSignalBadgeTimer);
    hrSignalBadgeTimer = null;
    badge.textContent = text;
    badge.classList.remove('hidden');
    if (ms > 0) hrSignalBadgeTimer = setTimeout(() => badge.classList.add('hidden'), ms);
}

function hideHrSignalBadge() {
    if (hrSignalBadgeTimer) clearTimeout(hrSignalBadgeTimer);
    hrSignalBadgeTimer = null;
    document.getElementById('hrSignalBadge')?.classList.add('hidden');
}

// Forget that the watchdog paused the session (start, resume, stop, reset).
function clearHrSignalPause() {
    state.hrSignalPaused = false;
    state.hrSignalState = 'ok';
    state.hrSignalSilentMs = 0;
    hideHrSignalBadge();
    renderHrSignal(null);
}

// A usable reading arrived while the watchdog had the session paused.
function handleHrSignalReturned() {
    if (!state.hrSignalPaused) return;
    if (state.sessionStatus !== 'PAUSED') {
        state.hrSignalPaused = false;
        return;
    }
    if (advancedSettings.hrAutoResume) {
        resumeAfterSignalReturn();
        return;
    }
    holdAfterSignalReturn();
}

// The signal is back but the session stays paused: drop the overlay and
// keep a badge up until the user presses RESUME. Used when auto-resume is
// off and when the simulator is engaged during a watchdog pause (a
// synthetic source must never restart the motors by itself).
function holdAfterSignalReturn() {
    state.hrSignalPaused = false;
    state.hrSignalState = 'ok';
    state.hrSignalSilentMs = 0;
    renderHrSignal(null);
    showHrSignalBadge('SIGNAL BACK, PRESS RESUME', 0);
    checkReadiness();
}

function resumeAfterSignalReturn() {
    state.hrSignalPaused = false;
    if (!startOrResumeSession()) return;
    // Only the signal-loss banner this function raised. A standing report
    // about a device that may still be moving is not the pulse's to clear.
    hideAlertBanner('hrSignal');
    cueVoice('signalRestored');
    showHrSignalBadge('SIGNAL RESTORED, RESUMED', 6000);
    syncTelemetry();
    updateEngine();
}

// One watchdog verdict per clock tick while the session is live. The
// simulator only changes when its slider moves, so it is never stale and the
// overlay never shows for it.
function evaluateHrWatchdog(now = Date.now()) {
    if (state.simEngaged) {
        state.hrSignalState = 'ok';
        state.hrNoContact = false;
        state.hrSignalSilentMs = 0;
        renderHrSignal(null);
        return;
    }
    const verdict = hrWatchdog.evaluate(now);
    // No pulse source at all (link gone and no reconnect in flight): that is
    // a loss, whatever the clocks say, never a "holding" gap.
    if (!isBleConnected() && !isBleReconnecting()) {
        verdict.status = 'stale';
        verdict.sourceLost = true;
    }
    state.hrSignalState = verdict.status;
    state.hrNoContact = verdict.noContact;
    state.hrSignalSilentMs = verdict.sinceValidMs;
    renderHrSignal(verdict);
    // 'holding' needs nothing: hrCurrent still carries the last valid pulse.
    if (verdict.status === 'stale' && !state.hrSignalPaused) {
        state.hrSignalPaused = true;
        dispatchHardware(0, 0, 0, 100, true);
        triggerDisconnectAlert(describeHrLoss(verdict), 'hrSignal');
        cueVoice('signalLost', true);
    }
}

// The partner page only renders what the host reports: no watchdog, no
// games, no endgame, no ceiling inflation.
function renderRemoteClock() {
    updateTimerDisplay();
    checkRemoteLinkHealth();
    redrawChart();
}

// Draw the guide lines where edges really trigger: the host's WORKING
// limits after every offset (on a remote page these arrive in telemetry).
function redrawChart() {
    const chartEl = document.getElementById('hrChart');
    if (!chartEl) return;
    const triggerHr = Number.isFinite(state.edgeTriggerHr) ? state.edgeTriggerHr : undefined;
    const snap = hrvSnapshotCache;
    const hrvGuides = snap && snap.enabled && Number.isFinite(snap.baselineMs)
        ? hrvGuideLevels(snap.baselineMs, snap.config && snap.config.thresholdPercent, snap.config && snap.config.direction)
        : null;
    drawTelemetryChart(chartEl, state.history, state.effectiveMinHr, state.effectiveMaxHr, triggerHr, state.hrvHistory, hrvGuides);
}

// 1-Second Master Clock
setInterval(() => {
    rollNnnDay();
    if (isRemotePage) {
        renderRemoteClock();
        return;
    }

    if (state.sessionStatus === 'RUNNING') {
        state.sessionSeconds += 1;
        updateTimerDisplay();
        // Refresh the engine first so the guards and games below judge THIS
        // second's HR, ceiling and edge flag, not the previous tick's.
        updateEngine();
        tickIntensityCreep();
        if (state.settleSecondsLeft > 0) {
            state.settleSecondsLeft -= 1;
            if (state.settleSecondsLeft <= 0) finishSettle();
        } else {
        tickSessionGuardsAndGames();

        // The endgame fires exactly once per session: the Orgasm endgame
        // arms Force Orgasm, which stays a toggle the wearer can cancel.
        // Survival and Calibration keep climbing until Stop. A session length does not end either one.
        if (!state.endgameFired && state.activeMode !== 'survival' && state.activeMode !== 'calibrate' && state.chosenTargetSeconds > 0 && state.sessionSeconds >= state.chosenTargetSeconds) {
            const oracleResolving = state.activeMode === 'oracle'
                && (state.oracleState === 'HOLD' || state.oracleState === 'CLIMAX' || state.orgasmMode);
            // Only an orgasm actually in progress defers the endgame. The
            // training state alone must never suppress it: a cancelled Force
            // Orgasm would leave a timed session with no way to end.
            const trainResolving = state.activeMode === 'edgetrain' && state.orgasmMode;
            if (state.orgasmMode && (oracleResolving || trainResolving)) state.endgameHeldByOrgasm = true;
            if (!oracleResolving && !trainResolving) {
                state.endgameFired = true;
                // The only way to get here with the endgame still pending
                // after an orgasm held it back is that the wearer tapped
                // Force Orgasm OFF. Running the orgasm endgame now would
                // synthesise a click on that same button within a second of
                // them saying no, surging both channels back to 100%. The
                // orgasm endgame is spent; Soft Landing and Denied still run,
                // because cancelling an orgasm is not a request to skip the
                // gentle ending the wearer picked.
                const cancelled = state.endgameHeldByOrgasm && !state.orgasmMode && state.endgameType === 'orgasm';
                if (!cancelled) handleTargetTimeReached();
            }
        }
        if (state.orgasmMode) {
            // Raise the WORKING ceiling 1 BPM/s (capped) so the edge detector
            // stops firing; the typed Climax HR input is never touched.
            state.orgasmBoost = Math.min(ORGASM_BOOST_CAP, (state.orgasmBoost || 0) + 1);
        }
        }
    } else if (state.sessionStatus === 'RAMPDOWN') {
        state.rampdownSecondsLeft -= 1;
        const timerEl = document.getElementById('sessionTimer');
        if (timerEl) timerEl.textContent = `00:${String(state.rampdownSecondsLeft).padStart(2, '0')}`;
        if (state.rampdownSecondsLeft <= 0) stopSession("Soft Landing (Edged Out)");
    }

    // The watchdog guards every state in which motors may move, and keeps
    // the overlay's counter honest while it holds the session paused.
    if (state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN') {
        evaluateHrWatchdog();
    } else if (state.sessionStatus === 'PAUSED' && state.hrSignalPaused) {
        evaluateHrWatchdog();
    } else if (state.hrSignalState !== 'ok') {
        clearHrSignalPause();
    }

    // The START / RESUME gate depends on the age of the last valid reading,
    // so the label is refreshed every second while the session is not live.
    if (state.sessionStatus === 'IDLE' || state.sessionStatus === 'PAUSED') checkReadiness();

    pruneStalePeers(Date.now());
    syncTelemetry();
    updateEngine();
    noteRestingWatch();
    redrawChart();
}, 1000);

function handleTargetTimeReached() {
    // A latched Force Orgasm does not survive an ending that is not an
    // orgasm. While it is on, the motors ramp toward a high varied output
    // and the ceiling climbs, so a Soft Landing reached with the latch still
    // set - the wearer tapped it during an Oracle hold, and the roll or the
    // timer then chose the tease-down - would keep driving the toys instead
    // of the gentle ending. Denied stops the session, which clears it
    // anyway; the Orgasm endgame IS the latch and keeps it.
    if (!endgameKeepsOrgasmLatch(state.endgameType)) setOrgasmMode(false, { settle: false });
    if (state.endgameType === 'orgasm') {
        if (!state.orgasmMode) setOrgasmMode(true, { voice: true, count: true });
        else if (state.orgasmPhase === 'push') {
            // The push already had the toys up. Count it once and leave the
            // latch on, without a second count when Force is released.
            countClimax();
            state.orgasmPhase = 'off';
            state.orgasmArmedAt = 0;
            paintClimaxButtons();
        }
    } else if (state.endgameType === 'rampdown') {
        state.sessionStatus = 'RAMPDOWN';
        state.rampdownSecondsLeft = 45;
        const landing = document.getElementById('rampdownNotice');
        if (landing) landing.textContent = 'SOFT LANDING IN PROGRESS: DECELERATING TO 0%';
        // RAMPDOWN computes both channels from the ramp factor alone and
        // never looks at the heart rate, so no boost reaches the toys. The
        // session tick that refreshes (and clears) the boost is RUNNING-only,
        // so without this the badge would show a MIC +N frozen at whatever
        // the room was when the target time arrived, for the whole 45 s.
        clearMicBoost(state);
        document.getElementById('rampdownNotice')?.classList.remove('hidden');
    } else {
        stopSession("Denied");
    }
}

function updateTimerDisplay() {
    const timerEl = document.getElementById('sessionTimer');
    const subLabelEl = document.getElementById('timerSubLabel');
    if (!timerEl || !subLabelEl) return;

    const aMins = String(Math.floor(state.sessionSeconds / 60)).padStart(2, '0');
    const aSecs = String(state.sessionSeconds % 60).padStart(2, '0');
    const activeStr = `${aMins}:${aSecs}`;

    if (state.activeMode === 'survival') {
        timerEl.textContent = activeStr;
        subLabelEl.textContent = 'Survival';
    } else if (state.scriptVideoClock && state.chosenTargetSeconds > 0) {
        const rem = Math.max(0, state.chosenTargetSeconds - state.sessionSeconds);
        const rMins = String(Math.floor(rem / 60)).padStart(2, '0');
        const rSecs = String(rem % 60).padStart(2, '0');
        timerEl.textContent = `${rMins}:${rSecs}`;
        subLabelEl.textContent = `Video left · elapsed ${activeStr}`;
    } else if (state.durationMode === 'fixed' && state.chosenTargetSeconds > 0) {
        const rem = Math.max(0, state.chosenTargetSeconds - state.sessionSeconds);
        const rMins = String(Math.floor(rem / 60)).padStart(2, '0');
        const rSecs = String(rem % 60).padStart(2, '0');
        timerEl.textContent = `${rMins}:${rSecs}`;
        subLabelEl.textContent = `Elapsed ${activeStr}`;
    } else if (state.durationFallback && state.chosenTargetSeconds === 0) {
        timerEl.textContent = activeStr;
        subLabelEl.textContent = "Endless (Invalid Duration)";
    } else if (state.durationMode === 'range') {
        timerEl.textContent = activeStr;
        subLabelEl.textContent = "Mystery Target";
    } else {
        timerEl.textContent = activeStr;
        subLabelEl.textContent = "Endless Mode";
    }
    subLabelEl.title = subLabelEl.textContent;
    paintPlayerHud();
}

function paintPlayerHud() {
    if (!player || typeof player.renderHud !== 'function') return;
    const hr = document.getElementById('hrDisplay');
    const timer = document.getElementById('sessionTimer');
    const phase = document.getElementById('playerPhase');
    const mark = Number.isFinite(state.effectiveMaxHr) ? String(state.effectiveMaxHr) : '--';
    player.renderHud({
        hr: hr ? hr.textContent : '--',
        mark,
        phase: state.activeMode === 'script' && phase ? phase.textContent : '',
        edges: String(state.edges || 0),
        timer: timer ? timer.textContent : '00:00',
        primary: `${Math.round(Number(state.strokerSpeed) || 0)}%`,
        secondary: `${Math.round(Number(state.prostateSpeed) || 0)}%`
    });
    const hudPauses = document.getElementById('hudPauses');
    if (hudPauses) hudPauses.textContent = String(state.pauses || 0);
}

// Start from IDLE or resume from PAUSED. Returns false when the session was
// in neither state, or when the hardware is not ready: a pulse source with a
// fresh valid reading and a toy are required, so a resume can never run the
// motors on a frozen heart rate. The watchdog clocks are left untouched.
function videoDurationSeconds() {
    const d = player && typeof player.duration === 'function' ? player.duration() : 0;
    return Number.isFinite(d) ? d : 0;
}

function applyVideoSessionLength() {
    const picked = sessionTargetForVideo({
        continueAfter: Boolean(advancedSettings.scriptContinueAfterVideo),
        videoSeconds: player && player.hasVideo() ? videoDurationSeconds() : 0,
        configuredSeconds: state.configuredTargetSeconds
    });
    state.scriptVideoClock = picked.fromVideo;
    if (picked.fromVideo) state.chosenTargetSeconds = picked.seconds;
}

function continueAfterVideo() {
    state.scriptVideoClock = false;
    if (scriptFeed) scriptFeed.setActive(false);
    if (state.teaseMode === 'script' && !state.gameMode) {
        state.teaseMode = 'classic';
        state.activeMode = 'classic';
        highlightModeCard();
        renderModeDetail();
    }
    updateTimerDisplay();
    updateEngine();
}

function startOrResumeSession() {
    if (state.sessionStatus !== 'IDLE' && state.sessionStatus !== 'PAUSED') return false;
    if (transportWaitingReason()) {
        checkReadiness();
        return false;
    }
    let resumingRampdown = false;
    if (state.sessionStatus === 'IDLE') {
        state.recap = null;
        // A fresh run never inherits time, edges or samples from the last one.
        resetLiveCalibration(liveCalibration);
        liveCalibrationMessage = '';
        beginHandySession(handySession, { intensity: state.intensityValue, stroke: handySavedRange() });
        clearButtonHeldRange();
        renderHandySession();
        resetSessionCounters();
        setOrgasmMode(false, { settle: false });
        funscriptSessionStart = Date.now();
        // Play resets the climb clock. The pass was chosen before play.
        const pass = state.calibrationPass;
        resetGameState();
        state.calibrationPass = pass;
        state.chosenTargetSeconds = pickSessionTargetSeconds();
        state.configuredTargetSeconds = state.chosenTargetSeconds;
        applyVideoSessionLength();
        updateTimerDisplay();
        cueVoice('sessionStart');
    } else {
        // Resume into the rampdown where it left off, not back to RUNNING.
        resumingRampdown = state.resumeStatus === 'RAMPDOWN' && state.rampdownSecondsLeft > 0;
    }
    const liveFreshStart = state.sessionStatus === 'IDLE';
    const resumingPause = state.sessionStatus === 'PAUSED' && !resumingRampdown;
    const wasPaused = state.sessionStatus === 'PAUSED';
    state.sessionStatus = resumingRampdown ? 'RAMPDOWN' : 'RUNNING';
    if (wasPaused) notePauseResume();
    if (resumingPause && advancedSettings.resumeCrawl !== false) {
        // Resume after a pause starts in the edge slowdown, even if the
        // sensors are not at the limits, and even if Full Stop is selected.
        // It holds that for the seconds you set, then the normal release
        // decides whether to speed back up. Off, resume uses Full Stop or
        // Crawl as they are set.
        const seconds = Math.max(1, Math.min(30, Math.round(Number(advancedSettings.resumeCrawlSeconds) || 5)));
        state.resumeEdgePainted = !state.isEdged;
        state.isEdged = true;
        state.resumeEdgeRecovery = true;
        state.resumeEdgeHoldUntil = Date.now() + seconds * 1000;
    }
    if (liveFreshStart && liveCalibration.enabled) {
        ensureLiveLogging();
        syncLiveCalibration(liveCalibration, currentLiveContext().ctx);
        logLiveCalibration({ type: 'enabled', loggingWasOn: Boolean(liveCalibration.loggingWasOn) });
    }
    state.resumeStatus = null;
    state.pauseReason = '';
    clearHrSignalPause();
    document.getElementById('rampdownNotice')?.classList.toggle('hidden', !resumingRampdown);
    renderTransport(state.sessionStatus);
    if (player && player.hasVideo() && !player.isPlaying()) player.play();
    if (state.activeMode === 'script') state.scriptReleasedAt = state.sessionSeconds;
    return true;
}

// Resume is the green button and the Handy power key. The red button, while
// paused, ends the session instead.
async function resumePausedSession() {
    if (state.sessionStatus !== 'PAUSED') return false;
    if (isRemoteViewer) return false;
    if (handyBeatSyncWanted()) {
        const ready = await handyHsp.prepare(handyHspWindow());
        if (!ready.ok) {
            triggerDisconnectAlert(ready.reason || 'Beat sync could not start. Switch it off to play the script as a rhythm.', 'beat-sync');
            checkReadiness();
            return false;
        }
    }
    const started = startOrResumeSession();
    if (!started && handyHsp?.owns()) releaseHandyHsp();
    checkReadiness();
    syncTelemetry();
    updateEngine();
    return started;
}

// Session Controls Handlers
playPauseBtn?.addEventListener('click', async () => {
    if (isRemoteViewer) return;
    if (isRemoteController || isRemoteMirror) {
        const wants = state.sessionStatus === 'IDLE' ? 'RUNNING'
            : state.sessionStatus === 'PAUSED' ? 'IDLE'
            : 'PAUSED';
        sendPeerCommand({ type: 'SESSION_STATE', status: wants });
        return;
    }
    if (state.sessionStatus === 'PAUSED') {
        stopSession('Stopped');
        checkReadiness();
        syncTelemetry();
        updateEngine();
        return;
    }
    if (state.sessionStatus === 'IDLE') {
        if (handyBeatSyncWanted()) {
            const ready = await handyHsp.prepare(handyHspWindow());
            if (!ready.ok) {
                triggerDisconnectAlert(ready.reason || 'Beat sync could not start. Switch it off to play the script as a rhythm.', 'beat-sync');
                checkReadiness();
                return;
            }
        }
        const started = startOrResumeSession();
        if (!started && handyHsp?.owns()) releaseHandyHsp();
    } else if (state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN') {
        const source = pendingPauseReason || 'button';
        if (pauseSession('Paused.', source)) noteSessionPause(source);
        pendingPauseReason = '';
    }
    checkReadiness();
    syncTelemetry();
    updateEngine();
});

stopBtn?.addEventListener('click', () => {
    if (isRemoteViewer) return;
    if (isRemoteController || isRemoteMirror) {
        sendPeerCommand({ type: 'SESSION_STATE', status: 'IDLE' });
        return;
    }
    stopSession("Stopped");
});

// The on-screen Edged button, as before this fork: in Calibration mode it
// saves the heart rate, otherwise it counts an edge and pauses (an edged
// pause is not added to the pause total). Live Edge Calibration no longer
// uses it; a pause from the on-screen pause button or the Handy power
// button gives the calibration feedback instead.
document.getElementById('edgedBtn')?.addEventListener('click', () => {
    if (isRemoteViewer) return;
    if (isRemoteController) return;
    if (isRemoteMirror) {
        sendPeerCommand({ type: 'EDGED' });
        return;
    }
    if (state.activeMode === 'calibrate') {
        markCalibrationEdge();
        checkReadiness();
        syncTelemetry();
        updateEngine();
        return;
    }
    const counted = countManualEdge();
    // Count the edge and let the running session use the edge slowdown.
    // Do not pause: the wearer cools off with the pause button instead.
    // With live calibration on, Edged is a smaller tune than a pause.
    if (counted && !isRemotePage && liveCalibrationActive(liveCalibration, state.activeMode)) {
        markLiveEdge('edged');
    }
    checkReadiness();
    syncTelemetry();
    updateEngine();
});

function paintFalseEdges() {
    const el = document.getElementById('falseEdgeCount');
    if (el) el.textContent = String(state.falseEdges || 0);
}

function applyGreen() {
    if (isRemoteViewer || isRemoteController) return;
    if (isRemoteMirror) {
        sendPeerCommand({ type: 'GREEN' });
        return;
    }
    const decision = greenCommand(greenInputs());
    if (decision.action === 'resume') {
        resumePausedSession();
        return;
    }
    if (decision.action === 'intensity') {
        clearIntensityCreep();
        const next = Math.max(0, Math.min(100, Math.round(currentIntensity(handySession) + decision.step)));
        setSessionIntensity(handySession, next);
        state.intensityValue = next;
        renderHandySession();
        updateEngine();
        syncTelemetry();
        return;
    }
    if (decision.action === 'undo-decay') {
        const step = Math.max(1, Number(advancedSettings.decayBpm) || 2);
        state.decayUndo = (state.decayUndo || 0) + step;
        if (state.isEdged) {
            state.isEdged = false;
            state.manualEdgeSlow = false;
            state.resumeEdgeRecovery = false;
            state.resumeEdgePainted = false;
            state.falseEdgeHold = true;
        }
        const source = document.getElementById('edgeSourceText');
        if (source) {
            source.textContent = 'Decay line lifted.';
            source.classList.remove('hidden');
        }
        updateEngine();
        syncTelemetry();
        return;
    }
    if (decision.action === 'false-edge') {
        if (state.edges > 0) state.edges -= 1;
        state.falseEdges = (state.falseEdges || 0) + 1;
        state.isEdged = false;
        state.manualEdgeSlow = false;
        state.resumeEdgeRecovery = false;
        state.resumeEdgePainted = false;
        state.falseEdgeHold = true;
        const tuned = advancedSettings.falseEdgeLoosen === false
            ? { loosened: false }
            : noteFalseEdge(liveCalibration, Date.now(), {
                windowMs: Math.round(Number(advancedSettings.falseEdgeWindowMinutes) || 3) * 60000,
                hrStep: Number(advancedSettings.falseEdgeStep) || 3,
                hrvStep: Number(advancedSettings.falseEdgeStep) || 3,
                hrCap: Number(advancedSettings.falseEdgeHrCap) || 15,
                hrvCap: Number.isFinite(Number(advancedSettings.falseEdgeHrvCap)) ? Number(advancedSettings.falseEdgeHrvCap) : 12
            });
        const edgeEl = document.getElementById('edgeCount');
        if (edgeEl) edgeEl.textContent = String(state.edges);
        paintFalseEdges();
        const source = document.getElementById('edgeSourceText');
        if (source) {
            source.textContent = tuned.loosened ? 'False edge. Thresholds loosened.' : 'False edge. Thresholds unchanged.';
            source.classList.remove('hidden');
        }
        updateEngine();
        syncTelemetry();
    }
}

document.getElementById('clearBtn')?.addEventListener('click', () => {
    if (isRemoteController || isRemoteMirror) {
        sendPeerCommand({ type: 'GREEN' });
        return;
    }
    applyGreen();
});

// ---- Live Edge Calibration (src/js/live-calibration.js) ----
// The on-screen Edged button counts an edge. With Live Edge on, that edge
// also tunes this session. The Handy pattern button presses that same
// button. Tuned values are never written to the saved settings unless Save
// is pressed.

let liveHistoryId = null;
let liveEndedLog = null;

function liveSample(now = Date.now(), snap = hrvSnapshotCache) {
    const hrOk = Boolean(state.hrReadingSeen || state.simEngaged)
        && !state.hrNoContact
        && pulseIsFresh(now)
        && Number.isFinite(state.hrCurrent)
        && state.hrCurrent >= 35;
    const hrvOk = Boolean(advancedSettings.hrvEnabled === true && snap && snap.enabled && snap.usable
        && Number.isFinite(snap.changePercent) && clampHrvWeight(advancedSettings.hrvWeight) > 0);
    return {
        at: now,
        hr: hrOk ? state.hrCurrent : null,
        hrv: hrvOk ? snap.changePercent : null,
        rmssd: hrvOk ? snap.rmssd : null,
        hrvBaseline: hrvOk ? snap.baselineMs : null
    };
}

function recordLiveSampleThrottled(now, snap) {
    const samples = liveCalibration.samples;
    const last = samples[samples.length - 1];
    if (last && now - last.at < 250 && now >= last.at) return;
    recordLiveSample(liveCalibration, liveSample(now, snap));
}

function ensureLiveLogging() {
    if (isRemotePage) return;
    if (!sessionLogOptIn) {
        sessionLogOptIn = true;
        safeSet(SESSION_LOG_KEY, true);
        paintSessionLogOptIn();
    }
}

function liveThresholdValues() {
    const { base, ctx } = currentLiveContext();
    syncLiveCalibration(liveCalibration, ctx);
    const target = ctx.target;
    const c = liveCalibration;
    const drop = c.hrDrop[target];
    // After a session, and while calibration is switched off, the panel still
    // shows the tuned values so they can be saved.
    const hrCurrent = drop
        ? Math.min(base.maxHr, Math.max(liveHrFloor(ctx.minHr, base.maxHr), Math.round((base.maxHr - drop) * 10) / 10))
        : base.maxHr;
    return {
        hrStart: Number.isFinite(c.startHr[target]) ? c.startHr[target] : base.maxHr,
        hrCurrent,
        hrvStart: Number.isFinite(c.startHrv) ? c.startHrv : ctx.hrvThreshold,
        hrvCurrent: tunedHrv(c, ctx.hrvThreshold)
    };
}

function logLiveCalibration(event, now = Date.now()) {
    if (isRemotePage || !sessionLogWanted()) return;
    const active = state.sessionStatus !== 'IDLE';
    if (!active && (event.type === 'saved' || event.type === 'discarded')) {
        // Saving or discarding after the session belongs to the log already in History.
        updateSavedLiveLog(event);
        return;
    }
    if (!active) return;
    if (funscriptSessionStart === 0) funscriptSessionStart = now;
    const v = liveThresholdValues();
    sessionLog.calibration({
        hrStart: v.hrStart,
        hrCurrent: v.hrCurrent,
        hrvStart: v.hrvStart,
        hrvCurrent: v.hrvCurrent,
        ...event,
        t: Math.max(0, now - funscriptSessionStart)
    });
}

function updateSavedLiveLog(event) {
    if (liveHistoryId === null) return;
    const history = safeParse('edgeloop_history', []);
    const entry = history.find((s) => s.id === liveHistoryId);
    if (!entry || !entry.telemetry) return;
    const stored = entry.telemetry;
    const list = Array.isArray(stored.liveCalibration) ? stored.liveCalibration : [];
    const lastT = list.length ? list[list.length - 1].t : 0;
    const v = liveThresholdValues();
    stored.liveCalibration = [...list, {
        hrStart: v.hrStart, hrCurrent: v.hrCurrent, hrvStart: v.hrvStart, hrvCurrent: v.hrvCurrent,
        ...event, t: lastT
    }].slice(-500);
    saveHistoryTrimmed('edgeloop_history', history);
}

function toggleLiveCalibration(on) {
    if (isRemotePage) return;
    const { ctx } = currentLiveContext();
    const change = setLiveCalibration(liveCalibration, on, sessionLogOptIn, ctx);
    if (change.changed) {
        if (liveCalibration.enabled) {
            if (change.logging && !sessionLogOptIn) ensureLiveLogging();
            const decayWasOn = Boolean(advancedSettings.adaptiveDecay);
            if (decayWasOn) {
                advancedSettings.adaptiveDecay = false;
                const decayBox = document.getElementById('adaptiveDecayToggle');
                if (decayBox) decayBox.checked = false;
                persistSettings();
            }
            liveCalibrationMessage = change.loggingWasOn
                ? 'Live Edge Calibration is on. Session logging was already on.'
                : 'Live Edge Calibration turned session logging on.';
            if (decayWasOn) liveCalibrationMessage += ' Ceiling decay is off.';
            captureSessionLog();
        } else {
            // Logging is left on: turning it off would erase a running session's log.
            liveCalibrationMessage = 'Live Edge Calibration is off. Starting thresholds and the normal Edged button are back.'
                + (sessionLogOptIn
                    ? (change.loggingWasOn
                        ? ' Session logging stays on, as you had it before.'
                        : ' Session logging stays on so this data is kept; turn it off in History if you want.')
                    : '');
        }
        logLiveCalibration({
            type: liveCalibration.enabled ? 'enabled' : 'disabled',
            loggingWasOn: Boolean(liveCalibration.loggingWasOn)
        });
    }
    paintEdgedButton();
    updateEngine();
    syncTelemetry();
    renderLiveCalibration();
    paintLogicMix();
}

function markLiveEdge(source = 'screen') {
    const now = Date.now();
    if (state.sessionStatus === 'IDLE') {
        liveCalibrationMessage = 'Start a session before marking a missed edge.';
        renderLiveCalibration();
        return null;
    }
    if (state.settleSecondsLeft > 0) {
        liveCalibrationMessage = 'The session is easing down. Thresholds were not changed.';
        renderLiveCalibration();
        return null;
    }
    ensureLiveLogging();
    const snap = refreshHrv(now);
    const { ctx } = currentLiveContext();
    const sample = liveSample(now, snap);
    const intensity = currentIntensity(handySession);
    const hrThreshold = appliedLiveHr(liveCalibration, ctx.baseHr, ctx.minHr, ctx.target, state.activeMode);
    const event = markLiveCalibration(liveCalibration, {
        ...ctx,
        now,
        source,
        sample,
        hrThreshold,
        intensity,
        ease: advancedSettings.liveCalibrationEase,
        hrvEnabled: advancedSettings.hrvEnabled === true,
        hrvCombine: resolveHrvCombine(advancedSettings.hrvCombine)
    });
    if (Number.isFinite(event.intensity.after) && Number.isFinite(event.intensity.before)
        && event.intensity.after !== event.intensity.before) {
        // Session intensity only; the starting intensity is not changed.
        setSessionIntensity(handySession, event.intensity.after);
        renderHandySession();
    }
    liveCalibrationMessage = describeLiveEvent(event);
    captureSessionLog(now);
    logLiveCalibration(event, now);
    renderLiveCalibration();
    return event;
}

function saveLiveCalibrationValues() {
    if (isRemotePage) return false;
    if (!liveCalibrationDirty(liveCalibration)) {
        if (!Number.isFinite(state.sessionRestingHr)) return false;
        const input = document.getElementById('minHr');
        if (input) {
            input.value = String(Math.round(state.sessionRestingHr));
            input.dispatchEvent(new Event('change', { bubbles: true }));
        }
        state.sessionRestingHr = null;
        paintSessionResting();
        liveCalibrationMessage = 'Saved. This resting rate is the starting value for your next session.';
        renderLiveCalibration();
        updateEngine();
        return true;
    }
    const { ctx } = currentLiveContext();
    syncLiveCalibration(liveCalibration, ctx);
    const previous = {};
    const fields = {
        maxHr: ['maxHr', 'wizardSingleMax'],
        dualMaxHr: ['dualMaxHr', 'wizardDualMax'],
        hrvThresholdPercent: ['hrvThresholdPercentInput']
    };
    const plan = saveLiveCalibration(liveCalibration, {
        minHr: ctx.minHr,
        maxHr: ctx.maxHr,
        dualMaxHr: ctx.dualMaxHr,
        hrvThreshold: ctx.hrvThreshold
    }, (values) => {
        // Write the limits the page currently shows together with the tuned ones.
        const limits = readHrLimits();
        const savedMin = Number.isFinite(state.sessionRestingHr) && state.sessionRestingHr < limits.minHr
            ? Math.round(state.sessionRestingHr)
            : limits.minHr;
        const stored = sanitizeSessionLimits({
            minHr: savedMin,
            maxHr: limits.maxHr,
            dualMaxHr: limits.dualMaxHr,
            durationMode: state.durationMode,
            durationFixedMinutes: document.getElementById('paramFixedInput')?.value,
            durationMinMinutes: document.getElementById('paramMinInput')?.value,
            durationMaxMinutes: document.getElementById('paramMaxInput')?.value,
            endgameType: state.endgameType,
            ...values
        });
        const patch = {
            minHr: stored.minHr,
            maxHr: stored.maxHr,
            dualMaxHr: stored.dualMaxHr,
            ...(values.hrvThresholdPercent !== undefined ? { hrvThresholdPercent: values.hrvThresholdPercent } : {})
        };
        for (const key of Object.keys(patch)) previous[key] = advancedSettings[key];
        Object.assign(advancedSettings, patch);
        if (!persistSettings()) {
            Object.assign(advancedSettings, previous);
            return false;
        }
        for (const [key, ids] of Object.entries(fields)) {
            if (values[key] === undefined) continue;
            for (const id of ids) {
                const el = document.getElementById(id);
                if (el) el.value = String(values[key]);
            }
        }
        return true;
    });
    if (!plan) {
        liveCalibrationMessage = 'Could not save the tuned thresholds. They are still available for this session.';
        renderLiveCalibration();
        return false;
    }
    if (Number.isFinite(state.sessionRestingHr)) {
        const input = document.getElementById('minHr');
        if (input) input.value = String(Math.round(state.sessionRestingHr));
        state.sessionRestingHr = null;
        paintSessionResting();
    }
    liveCalibrationMessage = 'Saved. These thresholds are the starting values for your next session.';
    logLiveCalibration({ type: 'saved' });
    updateEngine();
    syncTelemetry();
    renderLiveCalibration();
    return true;
}

function discardLiveCalibrationValues() {
    if (isRemotePage) return;
    discardLiveCalibration(liveCalibration);
    liveCalibrationMessage = 'Tuning discarded. Your starting thresholds are unchanged.';
    logLiveCalibration({ type: 'discarded' });
    updateEngine();
    syncTelemetry();
    renderLiveCalibration();
}

function endLiveCalibrationSession() {
    try {
        if (isRemotePage) return;
        const c = liveCalibration;
        if (c.ended) return;
        if (!c.enabled && !liveCalibrationDirty(c) && c.presses === 0) return;
        logLiveCalibration({ type: 'ended' });
        c.ended = true;
        c.samples = [];
        liveEndedLog = sessionLogWanted() ? currentLiveExport() : null;
        liveHistoryId = null;
        setTimeout(renderLiveCalibration, 0);
    } catch (e) {
        console.warn('Live calibration could not record the end of the session', e);
    }
}

function currentLiveExport() {
    return buildSessionExport({
        appVersion: APP_VERSION,
        session: { id: Date.now(), date: new Date().toLocaleString(), duration: state.sessionSeconds, edges: state.edges, intensity: currentIntensity(handySession) },
        settings: advancedSettings,
        devices: deviceLogSnapshot(),
        script: scriptLogSnapshot(),
        trace: sessionLog.snapshot()
    });
}

function downloadLiveCalibrationLog() {
    if (isRemotePage) return;
    let data = null;
    if (state.sessionStatus !== 'IDLE' && sessionLogWanted()) data = currentLiveExport();
    else if (liveHistoryId !== null) {
        const entry = safeParse('edgeloop_history', []).find((s) => s.id === liveHistoryId);
        if (entry && entry.telemetry) {
            const stored = entry.telemetry;
            data = buildSessionExport({ ...stored, trace: { series: stored.series, events: stored.events, calibration: stored.liveCalibration, handy: stored.handyLog } });
        }
    }
    if (!data) data = liveEndedLog;
    if (!data) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'edgeloop_live_calibration_' + Date.now() + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function renderLiveCalibration() {
    const panel = document.getElementById('liveCalibrationPanel');
    if (!panel) return;
    panel.classList.toggle('hidden', isRemotePage);
    if (isRemotePage) return;
    const c = liveCalibration;
    const dirty = liveCalibrationDirty(c);
    const show = c.enabled || dirty || (c.ended && (c.presses > 0 || Boolean(liveCalibrationMessage)));
    const toggle = document.getElementById('liveCalibrationToggle');
    if (toggle && toggle.checked !== c.enabled) toggle.checked = c.enabled;
    document.getElementById('liveCalibrationBody')?.classList.toggle('hidden', !show);
    panel.classList.toggle('hidden', !show);
    paintLiveSessionValues();
    if (!show) return;

    const v = liveThresholdValues();
    const set = (id, text) => {
        const el = document.getElementById(id);
        if (el && el.textContent !== text) el.textContent = text;
    };
    const n = (x) => Number.isFinite(x) ? String(Math.round(x * 10) / 10) : '--';
    set('liveCalibrationHrStart', n(v.hrStart) + ' BPM');
    set('liveCalibrationHrNow', n(v.hrCurrent) + ' BPM');
    set('liveCalibrationHrvStart', n(v.hrvStart) + '%');
    set('liveCalibrationHrvNow', n(v.hrvCurrent) + '%');
    const hrvNote = document.getElementById('liveCalibrationHrvNote');
    const hrvUsable = Boolean(hrvSnapshotCache && hrvSnapshotCache.usable && clampHrvWeight(advancedSettings.hrvWeight) > 0);
    if (hrvNote) {
        const text = advancedSettings.hrvEnabled !== true
            ? 'HRV detection is off, so only heart rate is tuned.'
            : hrvUsable ? '' : 'HRV is not available yet, so only heart rate is tuned until it is.';
        if (hrvNote.textContent !== text) hrvNote.textContent = text;
    }

    let stateText = '';
    if (c.ended && dirty) stateText = 'Session ended. Save or discard.';
    else if (!c.enabled && dirty) stateText = 'Off. These numbers can still be saved.';
    set('liveCalibrationState', stateText);
    set('liveCalibrationResult', liveCalibrationMessage);
    set('liveCalibrationCount', String(c.presses));
    paintLiveSessionValues();
    const save = document.getElementById('liveCalibrationSaveBtn');
    const discard = document.getElementById('liveCalibrationDiscardBtn');
    if (save) save.disabled = !dirty && !Number.isFinite(state.sessionRestingHr);
    const discardable = dirty || (c.ended && !c.enabled && (c.presses > 0 || Boolean(liveCalibrationMessage)));
    if (discard) {
        discard.disabled = !discardable;
        const label = dirty ? 'Discard tuning' : 'Dismiss';
        discard.title = label;
        discard.setAttribute('aria-label', label);
    }
    const ease = document.getElementById('liveCalibrationEaseInput');
    if (ease && document.activeElement !== ease) {
        const value = String(clampLiveEase(advancedSettings.liveCalibrationEase));
        if (ease.value !== value) ease.value = value;
    }
    const download = document.getElementById('liveCalibrationDownloadBtn');
    if (download) {
        const hasLog = (state.sessionStatus !== 'IDLE' && sessionLogWanted()) || Boolean(liveEndedLog) || liveHistoryId !== null;
        download.disabled = !hasLog;
    }
}

document.getElementById('liveCalibrationToggle')?.addEventListener('change', (e) => toggleLiveCalibration(e.target.checked));
document.getElementById('liveCalibrationSaveBtn')?.addEventListener('click', () => saveLiveCalibrationValues());
document.getElementById('liveCalibrationDiscardBtn')?.addEventListener('click', () => {
    if (liveCalibrationDirty(liveCalibration)) discardLiveCalibrationValues();
    else {
        liveCalibration.ended = false;
        liveCalibration.presses = 0;
        liveCalibrationMessage = '';
        renderLiveCalibration();
    }
});
document.getElementById('liveCalibrationDownloadBtn')?.addEventListener('click', () => downloadLiveCalibrationLog());
document.getElementById('liveCalibrationEaseInput')?.addEventListener('change', (e) => {
    if (isRemotePage) return;
    advancedSettings.liveCalibrationEase = clampLiveEase(e.target.value);
    e.target.value = String(advancedSettings.liveCalibrationEase);
    persistSettings();
});

function clearSettle() {
    state.settleSecondsLeft = 0;
    state.settleFromPrimary = 0;
    state.settleFromSecondary = 0;
    state.settleFromStrokeMin = null;
    state.settleFromStrokeMax = null;
    state.settleFloor = 0;
    state.settleEndsSession = false;
    state.settleRestartsSurvival = false;
    state.settleOutcome = null;
    state.settleVoice = null;
}

function restartSurvivalAfterOrgasm() {
    state.survivalTimer = 0;
    state.survivalEdges = 0;
    state.survivalOverdrive = 0;
    state.survivalSpeedFloor = SURVIVAL_START_FLOOR;
    state.survivalEdgesSeen = state.edges || 0;
    state.survivalBreachTicks = 0;
    state.survivalLastReadingAt = null;
    state.isEdged = false;
    state.resumeEdgePainted = false;
    state.orgasmBoost = 0;
    state.edgeStallSeconds = 0;
    state.stallPauseElapsed = 0;
    state.stallGuardEngaged = false;
    state.ruinHoldSeconds = 0;
    state.ruinRideSeconds = 0;
    state.warmupOriginSeconds = state.sessionSeconds;
    document.getElementById('stallGuardNotice')?.classList.add('hidden');
    updateWarmupBadge();
    updateEngine();
    syncTelemetry();
}

function ceilingSettleFloor() {
    return advancedSettings.ceilingBehaviour === 'stop' ? 0 : clampCrawlPercent(advancedSettings.crawlPercent);
}

// Ease from the speed the toys are at down to Crawl or Full Stop. An ending
// (calibration, Came Early, Survival) stops the session when the ease finishes.
// Cancelling Force Orgasm eases down and then the mode takes over again.
function beginSettle({ endsSession = false, restartSurvival = false, outcome = null, voiceText = null } = {}) {
    const seconds = clampOrgasmSettleSeconds(advancedSettings.orgasmSettleSeconds);
    if (seconds <= 0) {
        if (voiceText) cueVoice(voiceText, true);
        if (endsSession) {
            stopSession(outcome || 'Stopped', voiceText ? false : null);
            return true;
        }
        if (restartSurvival) {
            restartSurvivalAfterOrgasm();
            return true;
        }
        return false;
    }
    if (state.sessionStatus !== 'RUNNING' && state.sessionStatus !== 'PAUSED') return false;
    state.settleFromPrimary = state.strokerSpeed || 0;
    state.settleFromSecondary = state.prostateSpeed || 0;
    state.settleFromStrokeMin = Number.isFinite(state.strokeMin) ? state.strokeMin : null;
    state.settleFromStrokeMax = Number.isFinite(state.strokeMax) ? state.strokeMax : null;
    state.settleFloor = ceilingSettleFloor();
    state.settleSpan = seconds;
    state.settleSecondsLeft = seconds;
    state.settleEndsSession = Boolean(endsSession);
    state.settleRestartsSurvival = Boolean(restartSurvival);
    state.settleOutcome = outcome;
    state.settleVoice = voiceText;
    if (state.sessionStatus === 'PAUSED') {
        // The ease is the session continuing, so the pause counts. An ease
        // that ends the session is not a resume.
        if (!endsSession) notePauseResume();
        state.sessionStatus = 'RUNNING';
        state.resumeStatus = null;
        renderTransport('RUNNING');
    }
    if (state.orgasmMode) setOrgasmMode(false, { settle: false });
    const notice = document.getElementById('rampdownNotice');
    if (notice) {
        const landing = state.settleFloor > 0 ? 'CRAWL' : 'A STOP';
        notice.textContent = restartSurvival
            ? `EASING DOWN TO ${landing}, THEN THE CLIMB STARTS AGAIN`
            : endsSession
                ? `EASING DOWN TO ${landing}, THEN THE SESSION STOPS`
                : `EASING DOWN TO ${landing}`;
        notice.classList.remove('hidden');
    }
    if (voiceText) cueVoice(voiceText, true);
    updateEngine();
    syncTelemetry();
    return true;
}

function finishSettle() {
    const ends = state.settleEndsSession;
    const restart = state.settleRestartsSurvival;
    const outcome = state.settleOutcome;
    const voice = state.settleVoice;
    const handoffPause = state.calibrationSettlePause;
    clearSettle();
    state.calibrationSettlePause = false;
    document.getElementById('rampdownNotice')?.classList.add('hidden');
    // The tap already said its line. The stop at the end of the ease should
    // not say it again. An ending with no line of its own still gets the
    // normal stop cue.
    if (restart) restartSurvivalAfterOrgasm();
    else if (ends) stopSession(outcome || 'Stopped', voice ? false : null);
    else if (handoffPause && (state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN')) {
        // The orgasm already set the line. This pause only lets them recover.
        pauseSession('Paused.', 'button');
    } else updateEngine();
}

// Put the transport back into its idle look. Shared by stop and reset.
function showIdleTransport() {
    document.getElementById('rampdownNotice')?.classList.add('hidden');
    renderTransport('IDLE');
}

// `voiceText` overrides the spoken outcome when a game or guard wants to say
// more than the history label (one cue, never two back-to-back).
function stopSession(outcome = "Stopped", voiceText = null) {
    const wasActive = state.sessionStatus !== 'IDLE';
    if (wasActive) {
        endLiveCalibrationSession();
        endHandySession(handySession);
        clearButtonHeldRange();
        setTimeout(renderHandySession, 0);
    }
    // Status and motors FIRST: nothing below (history, storage, voice) may
    // leave the session running if it throws.
    clearSettle();
    state.sessionStatus = 'IDLE';
    state.resumeStatus = null;
    state.pauseReason = '';
    state.pausePendingCount = false;
    if (wasActive) {
        state.recap = {
            seconds: state.sessionSeconds,
            edges: state.edges || 0,
            pauses: state.pauses || 0,
            climaxes: state.climaxes || 0,
            cameEarly: state.cameEarlyCount || 0
        };
    }
    state.strokerSpeed = 0;
    state.prostateSpeed = 0;
    dispatchHardware(0, 0, 0, 100, true);
    if (player && player.isPlaying()) player.pause();
    if (handyHsp && (handyHsp.owns() || handyHspReleasing)) releaseHandyHsp();
    setOrgasmMode(false, { settle: false });
    clearHrSignalPause();
    try {
        if (wasActive && state.sessionSeconds >= 10 && !isRemotePage) saveSessionToHistory(outcome);
    } catch (e) {
        console.warn('Session history could not be saved', e);
    } finally {
        resetSessionCounters();
        resetGameState();
        leaveCalibration();
        updateWarmupBadge();
        showIdleTransport();
        // STOP silences every queued cue; the outcome is the one thing said.
        cancelSpeech();
        if (voiceText !== false) {
            cueVoice(voiceText || ((outcome && outcome !== 'Stopped') ? outcome : 'sessionStop'), true);
        }
        syncTelemetry();
        checkReadiness();
        if (!isRemotePage) updateEngine();
    }
}

resetBtn?.addEventListener('click', () => {
    if (isRemoteViewer) return;
    if (isRemoteController || isRemoteMirror) {
        sendPeerCommand({ type: 'SESSION_RESET' });
        return;
    }
    endLiveCalibrationSession();
    clearSettle();
    state.sessionStatus = 'IDLE';
    state.resumeStatus = null;
    dispatchHardware(0, 0, 0, 100, true);
    setOrgasmMode(false, { settle: false });
    clearHrSignalPause();
    resetSessionCounters();
    resetGameState();
    leaveCalibration();
    state.recap = null;
    updateWarmupBadge();
    cancelSpeech();
    setMindgamePrompt('', false);
    showIdleTransport();
    syncTelemetry();
    checkReadiness();
    if (!isRemotePage) updateEngine();
});

// Came Early & Learning Profile
function persistSettings() {
    // The remote page keeps the host's setup in memory so the form can show it.
    // Writing that blob would replace this browser's own saved settings.
    const remoteQuery = new URLSearchParams(location.search);
    if (remoteQuery.has('partner') || remoteQuery.has('group_sub') || remoteQuery.has('vr')) return false;
    const saved = safeSet('edgeloop_advanced_settings', advancedSettings);
    if (!saved) console.warn('Settings could not be saved (storage full or unavailable)');
    return saved;
}

// Session Setup values that used to be lost on every reload: the typed HR
// limits, the duration window and the Endgame Trigger. They are read off the
// page, sanitized exactly as a stored set is, and written to the same store
// as every other setting - so the Backup export carries them and Import
// restores them with no extra plumbing. A remote page never writes: those
// numbers belong to the host and would overwrite the partner's own store.
// The settings blob is JSON-encoded on every write, so a typed field does not
// get one write per key: the new value lands in advancedSettings on the spot
// (the engine reads it from memory on the next tick, which is what makes a
// mid-session correction take effect immediately) and the STORE write is
// coalesced into one per window. Anything that could take the page away
// flushes first, so a reload can never outrun a typed limit.
const sessionLimitsWriter = createWriteCoalescer({ write: () => persistSettings() });
window.addEventListener('pagehide', () => { sessionLimitsWriter.flush(); });
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') sessionLimitsWriter.flush();
    else rollNnnDay();
    paintFocusLost();
});

// The blur event runs before document.hasFocus() flips, so the paint waits
// one turn. The note sits on top of the page and does not cover it, so a
// shared window can stay readable. Don't show this again turns it off.
const FOCUS_WARNING_KEY = 'edgeloop_focus_warning';

function focusWarningOn() {
    return safeParse(FOCUS_WARNING_KEY, true) !== false;
}

function setFocusWarning(on) {
    safeSet(FOCUS_WARNING_KEY, Boolean(on));
    paintFocusWarningToggle();
    paintFocusLost();
}

function paintFocusWarningToggle() {
    const box = document.getElementById('focusWarningToggle');
    if (box) box.checked = focusWarningOn();
}

// Held from the press until the click has finished, so hiding the banner
// cannot drop that click onto the card underneath.
let focusDismissHold = false;

function paintFocusLost() {
    const overlay = document.getElementById('focusLostOverlay');
    if (!overlay) return;
    const msg = document.getElementById('focusLostMsg');
    if (msg && msg.textContent !== FOCUS_LOST_TEXT) msg.textContent = FOCUS_LOST_TEXT;
    const inFront = pageIsInFront({
        hasFocus: typeof document.hasFocus === 'function' ? document.hasFocus() : true,
        visibilityState: document.visibilityState
    });
    const show = focusDismissHold || (!inFront && focusWarningOn());
    overlay.classList.toggle('hidden', !show);
}

let focusHideTimer = 0;

function scheduleFocusLostPaint() {
    clearTimeout(focusHideTimer);
    const inFront = pageIsInFront({
        hasFocus: typeof document.hasFocus === 'function' ? document.hasFocus() : true,
        visibilityState: document.visibilityState
    });
    if (!inFront) {
        paintFocusLost();
        return;
    }
    focusHideTimer = setTimeout(paintFocusLost, 400);
}

window.addEventListener('blur', scheduleFocusLostPaint);
window.addEventListener('focus', scheduleFocusLostPaint);
document.getElementById('focusLostCard')?.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    event.stopPropagation();
    clearTimeout(focusHideTimer);
    focusDismissHold = true;
    const btn = event.target.closest ? event.target.closest('#focusLostDismiss') : null;
    if (btn && typeof btn.setPointerCapture === 'function') {
        try { btn.setPointerCapture(event.pointerId); } catch (e) { /* already released */ }
    }
    if (!btn) return;
    safeSet(FOCUS_WARNING_KEY, false);
    paintFocusWarningToggle();
}, true);
function releaseFocusDismiss(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    if (!focusDismissHold) return;
    setTimeout(() => {
        focusDismissHold = false;
        paintFocusLost();
    }, 0);
}
document.getElementById('focusLostDismiss')?.addEventListener('pointerup', releaseFocusDismiss);
document.getElementById('focusLostDismiss')?.addEventListener('pointercancel', releaseFocusDismiss);
document.getElementById('focusLostDismiss')?.addEventListener('click', releaseFocusDismiss);
document.getElementById('focusWarningToggle')?.addEventListener('change', (event) => {
    setFocusWarning(event.target.checked === true);
});
paintFocusWarningToggle();
scheduleFocusLostPaint();

function sessionLimitsPayload() {
    const limits = readHrLimits();
    return {
        minHr: limits.minHr,
        maxHr: limits.maxHr,
        dualMaxHr: limits.dualMaxHr,
        durationMode: state.durationMode,
        durationFixedMinutes: document.getElementById('paramFixedInput')?.value,
        durationMinMinutes: document.getElementById('paramMinInput')?.value,
        durationMaxMinutes: document.getElementById('paramMaxInput')?.value,
        endgameType: state.endgameType
    };
}

function persistSessionLimits(immediate = false) {
    if (isRemoteMirror) sendPeerCommand({ type: 'SET_SETTINGS', settings: sessionLimitsPayload() });
    if (isRemotePage) return false;
    const limits = readHrLimits();
    Object.assign(advancedSettings, sanitizeSessionLimits({
        minHr: limits.minHr,
        maxHr: limits.maxHr,
        dualMaxHr: limits.dualMaxHr,
        durationMode: state.durationMode,
        durationFixedMinutes: document.getElementById('paramFixedInput')?.value,
        durationMinMinutes: document.getElementById('paramMinInput')?.value,
        durationMaxMinutes: document.getElementById('paramMaxInput')?.value,
        endgameType: state.endgameType
    }));
    sessionLimitsWriter.schedule();
    // A single deliberate action (a button, a card, leaving a field) is not a
    // burst and is written on the spot.
    return immediate ? sessionLimitsWriter.flush() : true;
}

function renderLearningStatus() {
    const text = document.getElementById('learningStatusText');
    const p = advancedSettings.learningProfile || { breakthroughEvents: 0, suggestedMaxHrOffset: 0 };
    if (text) {
        if (p.breakthroughEvents > 0) {
            const last = p.lastBreakthroughHr ? ` Last event at ${p.lastBreakthroughHr} BPM.` : '';
            text.textContent = `Active: ${p.breakthroughEvents} premature event(s). Working climax ceiling is ${p.suggestedMaxHrOffset} BPM below your typed Climax HR on every session.${last}`;
            text.className = "p-2 bg-amber-950/40 border border-amber-800 rounded-lg text-[10px] font-mono text-amber-300";
        } else {
            text.textContent = "Zero breakthrough events recorded. Typed Climax HR is used as-is.";
            text.className = "p-2 bg-slate-900 rounded-lg text-[10px] font-mono text-purple-300";
        }
    }
    updateEngine();
}

function finishHr() {
    const now = Number.isFinite(state.sensorHr) ? state.sensorHr : state.hrCurrent;
    const peak = Number.isFinite(state.peakHr) ? state.peakHr : now;
    return calibrationReading(Math.max(Number(now) || 0, Number(peak) || 0));
}

// The heart rate the wearer is on right now. Edged during Calibration saves
// this, not the peak of the run: the peak may already be an orgasm.
function liveCalibrationHr() {
    const now = Number.isFinite(state.sensorHr) ? state.sensorHr : state.hrCurrent;
    return calibrationReading(now);
}

// Save the line, leave the climb, and turn Live Edge on in this same session.
// No confirm: Pause is the Handy button, and a dialog there cannot be answered.
function commitCalibrationReading(hr, { edge = false, settle = false } = {}) {
    const saved = calibrationReading(advancedSettings.calibrationPrimaryHr);
    const pass = state.calibrationPass === 'dual' && saved ? 'dual' : 'primary';
    const { dual } = stimulationRoles();
    const asDual = pass === 'dual' && dual;
    const savedAsPrimary = pass === 'dual' && !dual;
    if (asDual) saveDualClimax(hr);
    else savePrimaryClimax(hr);
    if (edge) {
        // Resume paints an edge so the toys ease off. That paint is not a
        // counted edge, and the lock is the sample that should count.
        if (state.resumeEdgePainted) {
            state.isEdged = false;
            state.resumeEdgePainted = false;
        }
        countManualEdge();
    }
    state.calibrationProvisionalHr = null;
    state.calibrationPauseCount = 0;
    state.calibrationNote = '';
    leaveCalibration();
    state.survivalOverdrive = 0;
    state.survivalSpeedFloor = SURVIVAL_START_FLOOR;
    const { ctx } = currentLiveContext();
    const change = setLiveCalibration(liveCalibration, true, sessionLogOptIn, ctx);
    if (change.changed && liveCalibration.enabled) {
        if (change.logging && !sessionLogOptIn) ensureLiveLogging();
        logLiveCalibration({ type: 'enabled', loggingWasOn: Boolean(change.loggingWasOn) });
    }
    if (settle) {
        state.calibrationSettlePause = true;
        const started = beginSettle({ endsSession: false, outcome: 'Calibration', voiceText: 'Saved. That heart rate is your max.' });
        if (!started) {
            state.calibrationSettlePause = false;
            if (state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN') pauseSession('Paused.', 'button');
        }
    }
    return { asDual, savedAsPrimary };
}

function applyCalibrationDecision(decision) {
    if (!decision || decision.effect === 'ignore' || decision.effect === 'reject') {
        state.calibrationNote = calibrationHandoffMessage(decision);
        renderCalibration();
        return null;
    }
    if (decision.effect === 'hold') {
        state.calibrationPauseCount = decision.pauseCount;
        state.calibrationProvisionalHr = decision.hr;
        state.survivalOverdrive = 0;
        state.calibrationNote = calibrationHandoffMessage(decision);
        renderCalibration();
        updateEngine();
        syncTelemetry();
        return decision;
    }
    const saved = commitCalibrationReading(decision.hr, { edge: decision.countEdge === true, settle: decision.settle === true });
    liveCalibrationMessage = calibrationHandoffMessage(decision, saved || {});
    renderLiveCalibration();
    syncTelemetry();
    return decision;
}

function calibrationLineInUse() {
    const held = calibrationReading(state.calibrationProvisionalHr);
    if (held !== null) return held;
    const limits = readHrLimits();
    return state.calibrationPass === 'dual' ? limits.dualMaxHr : limits.maxHr;
}

function calibrationHandoffArgs(action, hr) {
    return {
        action,
        hr,
        minHr: readHrLimits().minHr,
        pauseCount: state.calibrationPauseCount || 0,
        provisionalHr: state.calibrationProvisionalHr,
        proportional: advancedSettings.proportionalCalibration === true,
        line: calibrationLineInUse()
    };
}

function noteCalibrationPause() {
    if (state.settleSecondsLeft > 0) return;
    applyCalibrationDecision(calibrationHandoffArgs('pause', liveCalibrationHr()));
}

// A pause the wearer asked for. During Calibration it is a sample, and it
// must not also be a Live Edge tune. After the handoff, the same buttons
// belong to Live Edge.
function noteSessionPause(source) {
    if (isRemotePage) return;
    if (state.activeMode === 'calibrate') noteCalibrationPause(source);
    else notePauseForLiveCalibration(source);
}

function markCalibrationEdge() {
    if (state.sessionStatus !== 'RUNNING' && state.sessionStatus !== 'PAUSED') {
        state.calibrationNote = 'Press play first. Edged locks the heart rate you are on once Calibration is running.';
        renderCalibration();
        return false;
    }
    if (state.settleSecondsLeft > 0) return false;
    return applyCalibrationDecision(calibrationHandoffArgs('edge', liveCalibrationHr()));
}

function savePrimaryClimax(hr) {
    advancedSettings.calibrationPrimaryHr = hr;
    const input = document.getElementById('maxHr');
    if (input) {
        input.value = String(hr);
        input.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
        persistSettings();
    }
    const wizard = document.getElementById('wizardSingleMax');
    if (wizard) wizard.value = String(hr);
}

function saveDualClimax(hr) {
    const input = document.getElementById('dualMaxHr');
    if (input) {
        input.value = String(hr);
        input.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
        advancedSettings.dualMaxHr = hr;
        persistSettings();
    }
    const wizard = document.getElementById('wizardDualMax');
    if (wizard) wizard.value = String(hr);
}

function armCalibration(pass) {
    const kept = pass === 'dual' ? 'dual' : 'primary';
    resetGameState();
    state.calibrationPass = kept;
    state.gameMode = 'calibrate';
    state.activeMode = 'calibrate';
    highlightModeCard();
    renderModeDetail();
    renderCalibration();
    updateEngine();
    syncTelemetry();
}

// Returns true when a pass was armed. The wizard closes only then.
function offerCalibration() {
    if (isRemotePage || isRemoteViewer) return false;
    if (state.sessionStatus === 'RUNNING' || state.sessionStatus === 'PAUSED' || state.sessionStatus === 'RAMPDOWN') {
        alert('Stop the session before starting Calibration.');
        return false;
    }
    const { dual } = stimulationRoles();
    const single = readHrLimits().maxHr;
    const dualMax = readHrLimits().dualMaxHr;
    const hadPrimary = calibrationReading(advancedSettings.calibrationPrimaryHr) != null;
    // Whichever devices are on decides the number this run replaces. A saved
    // max is not a reason to refuse another run.
    if (dual) {
        const ok = confirm(`Both devices are on, so this run sets your dual max. It is ${dualMax} now. Your single max stays ${single}.\n\nIt slowly pushes. Edged locks the heart rate you are on. Pause, once the heart rate is up, stops the session and holds a line a little under that reading. Resume, then the next pause locks it. While stopped, the on-screen button says End session. The Handy power button resumes. Either way this same session switches to Live Edge. If it finishes you, tap Finished me.\n\nStart the both-devices run? Press play when you are ready.`);
        if (!ok) return false;
        armCalibration('dual');
        return true;
    }
    const ok = confirm(hadPrimary
        ? `Primary device only, so this run sets your single max. It is ${single} now.\n\nIt slowly pushes. Edged locks the heart rate you are on. Pause, once the heart rate is up, stops the session and holds a line a little under that reading. Resume, then the next pause locks it. While stopped, the on-screen button says End session. The Handy power button resumes. Either way this same session switches to Live Edge. If it finishes you, tap Finished me.\n\nStart the primary run? Press play when you are ready.`
        : 'Calibration finds your first line, then this same session switches to Live Edge.\n\nUse your primary device alone and leave the secondary off. It slowly pushes. Edged locks the heart rate you are on. Pause, once the heart rate is up, stops the session and holds a line a little under that reading. Resume, then the next pause locks it. While stopped, the on-screen button says End session. The Handy power button resumes. If it finishes you, tap Finished me.\n\nA later run with both devices on replaces the dual max. You can change either number by hand.\n\nStart the primary run? Press play when you are ready.');
    if (!ok) return false;
    armCalibration('primary');
    return true;
}

let cameEarlyArmUntil = 0;
let cameEarlyArmTimer = 0;

function cameEarlyArmed() {
    return Date.now() < cameEarlyArmUntil;
}

function disarmCameEarlyConfirm() {
    cameEarlyArmUntil = 0;
    if (cameEarlyArmTimer) {
        clearTimeout(cameEarlyArmTimer);
        cameEarlyArmTimer = 0;
    }
    paintClimaxButtons();
}

function armCameEarlyConfirm() {
    cameEarlyArmUntil = Date.now() + 4000;
    if (cameEarlyArmTimer) clearTimeout(cameEarlyArmTimer);
    cameEarlyArmTimer = setTimeout(() => {
        cameEarlyArmUntil = 0;
        cameEarlyArmTimer = 0;
        paintClimaxButtons();
    }, 4000);
    paintClimaxButtons();
}

// The popup is gone. Asking again is a second tap on this same button.
function cameEarlyConfirmApplies() {
    if (advancedSettings.cameEarlyConfirm === false) return false;
    if (state.activeMode === 'calibrate' || state.activeMode === 'survival') return false;
    if (state.orgasmPhase === 'climax' || state.orgasmPhase === 'push') return false;
    return true;
}

cameEarlyBtn?.addEventListener('click', () => {
    if (isRemoteViewer) return;
    if (cameEarlyConfirmApplies() && !cameEarlyArmed()) {
        armCameEarlyConfirm();
        return;
    }
    disarmCameEarlyConfirm();
    // The learning profile and the typed max belong to the host.
    if (isRemotePage) {
        sendPeerCommand({ type: 'CAME_EARLY' });
        return;
    }
    performCameEarly();
});

function performCameEarly() {
    if (state.activeMode === 'calibrate') {
        if (state.sessionStatus !== 'RUNNING' && state.sessionStatus !== 'PAUSED') {
            state.calibrationNote = 'Press play first. Finished me sets the line once Calibration is running.';
            renderCalibration();
            return;
        }
        applyCalibrationDecision(calibrationHandoffArgs('orgasm', finishHr()));
        return;
    }
    if (state.activeMode === 'survival') {
        if (state.sessionStatus !== 'RUNNING' && state.sessionStatus !== 'PAUSED') {
            confirm('Start Survival first. Finished me ends the run. Your Climax HR stays as typed.');
            return;
        }
        const typed = readHrLimits().maxHr;
        if (confirm(`Mark this orgasm? The toys ease down, then Survival starts again from a warm-up. The session timer keeps going. Your Climax HR stays ${typed}.`)) {
            beginSettle({ restartSurvival: true });
        }
        return;
    }
    // Hidden while a shared Force push is on. A key or a remote press must not
    // fall through into an accidental ending.
    if (state.orgasmPhase === 'push' && !climaxDriveDiffers(climaxDrive())) return;
    if (state.orgasmPhase === 'climax') {
        leaveClimaxPhase(climaxExitNow());
        syncTelemetry();
        updateEngine();
        return;
    }
    if (state.orgasmPhase === 'push' && climaxDriveDiffers(climaxDrive())) {
        countClimax();
        state.orgasmPhase = 'climax';
        state.orgasmArmedAt = 0;
        state.orgasmBoost = 0;
        state.orgasmFromPrimary = state.strokerSpeed || 0;
        state.orgasmFromSecondary = state.prostateSpeed || 0;
        state.orgasmFromStrokeMin = Number.isFinite(state.strokeMin) ? state.strokeMin : null;
        state.orgasmFromStrokeMax = Number.isFinite(state.strokeMax) ? state.strokeMax : null;
        state.orgasmMode = true;
        paintClimaxButtons();
        syncTelemetry();
        updateEngine();
        return;
    }
    const drive = climaxDrive();
    if (drive.cameEarlyMirrors && sessionIsLive()) {
        state.cameEarlyCount = (state.cameEarlyCount || 0) + 1;
        const earlyEl = document.getElementById('cameEarlyCount');
        if (earlyEl) earlyEl.textContent = String(state.cameEarlyCount);
        state.orgasmPhase = 'climax';
        state.orgasmArmedAt = 0;
        setOrgasmMode(true, { voice: true });
        paintClimaxButtons();
        syncTelemetry();
        updateEngine();
        return;
    }
    if (!advancedSettings.learningProfile) {
            advancedSettings.learningProfile = { breakthroughEvents: 0, suggestedMaxHrOffset: 0, lastBreakthroughHr: null };
        }
        const profile = advancedSettings.learningProfile;
        const userMax = readHrLimits().maxHr;
        profile.breakthroughEvents += 1;
        profile.lastBreakthroughHr = state.hrCurrent;
        profile.suggestedMaxHrOffset = Math.min(30, (profile.suggestedMaxHrOffset || 0) + 3);
        if (state.hrCurrent && state.hrCurrent < userMax - 8) {
            profile.suggestedMaxHrOffset = Math.min(30, profile.suggestedMaxHrOffset + 2);
        }
        persistSettings();
        renderLearningStatus();
        state.cameEarlyCount = (state.cameEarlyCount || 0) + 1;
        const earlyEl = document.getElementById('cameEarlyCount');
        if (earlyEl) earlyEl.textContent = String(state.cameEarlyCount);
        beginSettle({ endsSession: true, outcome: 'Premature Release', voiceText: 'cameEarly' });
}

document.getElementById('wipeLearningBtn')?.addEventListener('click', () => {
    if (!confirm("Reset local bio-learning memory? Your typed Climax HR will be used with no offset.")) return;
    const cleared = { breakthroughEvents: 0, suggestedMaxHrOffset: 0, lastBreakthroughHr: null };
    if (isRemoteMirror) {
        sendPeerCommand({ type: 'SET_SETTINGS', settings: { learningProfile: cleared } });
        return;
    }
    if (isRemotePage) return;
    advancedSettings.learningProfile = cleared;
    persistSettings();
    renderLearningStatus();
});

// Force Orgasm Overdrive. The state and button look live in one place so the
// toggle, stop, reset and remote telemetry all agree. The ceiling boost
// counter restarts from zero on every change and the typed Climax HR input
// is never modified.
function setOrgasmMode(on, { voice = false, settle = false, count = false } = {}) {
    const next = Boolean(on);
    const changed = next !== Boolean(state.orgasmMode);
    if (changed && next) {
        state.orgasmFromPrimary = state.strokerSpeed || 0;
        state.orgasmFromSecondary = state.prostateSpeed || 0;
        state.orgasmFromStrokeMin = Number.isFinite(state.strokeMin) ? state.strokeMin : null;
        state.orgasmFromStrokeMax = Number.isFinite(state.strokeMax) ? state.strokeMax : null;
        if (count && !isRemotePage) countClimax();
    }
    if (changed && !next) {
        state.orgasmFromPrimary = null;
        state.orgasmFromSecondary = null;
        state.orgasmFromStrokeMin = null;
        state.orgasmFromStrokeMax = null;
        state.orgasmPhase = 'off';
        state.orgasmArmedAt = 0;
    }
    state.orgasmMode = next;
    state.orgasmBoost = 0;
    paintForceButton();
    if (state.orgasmPhase !== 'push' && state.orgasmPhase !== 'climax') renderCameEarlyButton();
    else paintClimaxButtons();
    if (changed && !next && !settle) {
        clearSettle();
        state.hardwareForce = true;
    }
    if (changed && !next && settle) {
        const started = beginSettle({ endsSession: false });
        if (!started) state.hardwareForce = true;
    }
    if (!changed || !voice) return;
    if (next) {
        cueVoice('forceOrgasm');
        return;
    }
    // Oracle CLIMAX already has oracleWithdrawn on the next tick.
    if (state.activeMode === 'oracle' && state.oracleState === 'CLIMAX') return;
    cueVoice('forceOrgasmOff');
}

orgasmBtn?.addEventListener('click', () => {
    if (isRemoteViewer) return;
    if (isRemoteController || isRemoteMirror) {
        sendPeerCommand({ type: 'ORGASM_TOGGLE' });
        return;
    }
    if (state.orgasmPhase === 'climax') return;
    if (!sessionIsLive()) return;
    if (state.orgasmPhase === 'push') {
        const drive = climaxDrive();
        drive.climaxExit = climaxExitNow();
        const release = pushRelease(drive, Date.now() - (state.orgasmArmedAt || 0));
        if (release.count) countClimax();
        leaveClimaxPhase(release.exit);
    } else if (state.orgasmMode) {
        // Oracle, Edge Training, and a timer Climax already counted on the way in.
        // The exit on screen is the one that runs, including Drop.
        leaveClimaxPhase(climaxExitNow());
    } else {
        state.orgasmPhase = 'push';
        state.orgasmArmedAt = Date.now();
        setOrgasmMode(true, { voice: true });
        paintClimaxButtons();
    }
    syncTelemetry();
    updateEngine();
});

// Typed HR limits take effect immediately (and are validated) rather than on
// the next clock tick.
['minHr', 'maxHr', 'dualMaxHr'].forEach((id) => {
    const input = document.getElementById(id);
    // Persisted on every edit, not only on blur: a wearer who lowers the
    // ceiling mid-session and never leaves the field used to lose it on the
    // next reload. A half-typed number is refused by readHrLimits, so what
    // is stored is always the last pair the sanitiser accepted.
    const edited = (immediate) => {
        persistSessionLimits(immediate);
        updateEngine();
        syncTelemetry();
        updateEdgeHoldPreview();
    };
    input?.addEventListener('input', () => edited(false));
    input?.addEventListener('change', () => edited(true));
});

// Stroke and goal sit on the same card. A tease mode owns the stroke. A
// goal, while selected, owns the speeds and uses that stroke. Tease is the
// goal with no game. Clicking the selected goal again also turns it off.
const GAME_CARD_MODES = ['oracle', 'survival', 'edgetrain', 'nnn'];
const modeCards = document.querySelectorAll('.mode-card');

const MODE_DETAILS = {
    classic: 'Speed starts high and ramps down as your pulse climbs toward the heart rate you set. Strokes stay the full length. Close to that heart rate, it sometimes stops for a beat and then picks back up. Crawl or Full Stop still decides the ceiling.',
    finisher: 'Works to hold you at the heart rate you set. Under that number the stroke pushes. As your pulse arrives it eases off, and on the mark it holds instead of sitting at full speed. "At the ceiling" does not replace that hold. Room noise does not speed it up: the climb follows the pulse the sensor measured.',
    edgerider: 'Experimental. Holds you just under the heart rate you set for as long as it can. A fast climb eases the speed. A long spell well under the line adds a little push, and that push is capped. It is not intensity creep. Over the line it backs off and shortens the stroke. "At the ceiling" does not replace that. Room noise does not speed it up.',
    shortener: 'Full strokes until your pulse is close to the heart rate you set, then the stroke shortens to the base. It stays quicker than Simple Ramp. The secondary channel stays low.',
    headplay: 'Full strokes until your pulse is close to the heart rate you set, then the stroke climbs toward the head. Speed eases off with your pulse, and the stroke opens back up when your pulse drops.',
    ultimate: 'The pattern changes with your pulse: long and steady, then long-slow against short-fast. Close to the heart rate you set, it runs a long fast stretch, stops for a beat, then climbs back up. The internal toy stays with you through the climb.',
    bratty: 'Experimental. The climb matches Ultimate Milker until you are close. Then it stays up: a one-second dip, then the fast stroke again, several times, and a longer stretch that still dips after. At the ceiling that pattern keeps going instead of stopping.',
    milker: 'The stroker eases off as you climb and the internal toy takes over. Close to the heart rate you set, the stroker runs a fast stretch, stops for a beat, and climbs back. The internal toy rests on its own timing.',
    ruin: 'The stroker keeps moving through the edge. After about 12 seconds on the mark it stops dead for 18 seconds and the other toy drops low, so it can leak without a full orgasm. "At the ceiling" does not govern the ride or that stop.',
    oracle: 'Pulls you up and holds the edge, then decides how the session ends. Climax and denial wait for your Mystery minimum. The stroke range is the tease mode you selected.',
    survival: 'Each edge raises your max by 1 BPM and the speed a little. The climb takes about half an hour to get hard, and "At the ceiling" does not stop the toys or end the run. A session length does not end it either. Tap Finished me when you come: the toys ease down, then the climb and the warm-up start again. Pause, then End session, when you are done. The pattern is the play style you picked.',
    calibrate: 'A climb of its own, separate from Survival. Edged locks the heart rate you are on. Pause, once the heart rate is up, stops the session and holds a line a little under that reading. Resume, then the next pause locks it. While stopped, the on-screen button says End session. Either way this same session switches to Live Edge. Finished me locks a line under the orgasm and eases down. The first run is your primary device alone. A later run with both devices sets the dual max. You can change either number by hand. Until a pause holds a line, "At the ceiling" does not stop the toys, and the session timer does not end this climb.',
    edgetrain: 'Hold the edge for the time you set. Drop early and it does not count. After the set number of holds it offers to finish you. The stroke range is the tease mode you selected.',
    nnn: 'A daily edge quota between the start and end dates on the card. The app counts the days you did not open it and adds those edges to today. Each missed day also asks you to hold the edge longer before it counts. At the quota the toys ease down and the session ends. There is no orgasm.',
    script: 'Your video and its funscript. The session warm-up does not apply, so the file plays at once. Shorten and skip: strokes get shorter as you climb, and the toy skips them at your edge. Keep the script: strokes stay the shape in the file, and your heart rate only turns them down. The primary meter is how much of the file is allowed, and 100% is the whole file inside your travel range.',
    'goal-off': 'No game. The play style you picked runs on its own.'
};

const MODE_NAMES = {
    classic: 'Simple Ramp',
    finisher: 'Finisher',
    edgerider: 'Edge Rider',
    milker: 'Prostate Milker',
    shortener: 'Glans Protector',
    headplay: 'Head Play',
    ultimate: 'Ultimate Milker',
    bratty: 'Bratty Tease',
    ruin: 'Ruin & Leak',
    script: 'Funscript',
    'goal-off': 'Tease',
    survival: 'Survival',
    edgetrain: 'Edge Training',
    oracle: 'The Oracle',
    nnn: 'No Nut November',
    calibrate: 'Calibration'
};

const ENDING_NAMES = {
    orgasm: 'Climax',
    rampdown: 'Soft Landing',
    denial: 'Strict Denial'
};

const ENDING_DETAILS = {
    orgasm: 'When the timer runs out, the toys surge to 100%.',
    rampdown: 'When the timer runs out, the toys ease down for 45 seconds.',
    denial: 'When the timer runs out, everything stops.'
};

function renderModeDetail() {
    const style = state.teaseMode || 'classic';
    const goal = state.gameMode || '';
    const styleName = document.getElementById('playStyleName');
    const styleDetail = document.getElementById('playStyleDetail');
    const goalName = document.getElementById('endgameName');
    const goalDetail = document.getElementById('endgameDetail');
    if (styleName) styleName.textContent = MODE_NAMES[style] || style;
    if (styleDetail) styleDetail.textContent = MODE_DETAILS[style] || '';
    const calibrating = state.activeMode === 'calibrate' || state.gameMode === 'calibrate';
    const patternWarn = document.getElementById('calibrationPatternWarn');
    if (patternWarn) {
        const note = calibrating ? calibrationPatternNote(style) : '';
        patternWarn.textContent = note;
        patternWarn.classList.toggle('hidden', !note);
    }
    const endlessNoEnding = state.durationMode === 'endless' && !state.gameMode;
    if (endlessNoEnding) {
        if (goalName) goalName.textContent = 'No endgame';
        if (goalDetail) goalDetail.textContent = 'Endless runs until you stop it.';
    } else if (!state.gameMode) {
        const ending = state.endgameType || 'orgasm';
        if (goalName) goalName.textContent = ENDING_NAMES[ending] || ENDING_NAMES.orgasm;
        if (goalDetail) goalDetail.textContent = ENDING_DETAILS[ending] || '';
    } else {
        if (goalName) goalName.textContent = MODE_NAMES[goal] || goal;
        if (goalDetail) goalDetail.textContent = MODE_DETAILS[goal] || '';
    }
    document.getElementById('trainSettings')?.classList.toggle('hidden', state.gameMode !== 'edgetrain');
    document.getElementById('nnnSettings')?.classList.toggle('hidden', state.gameMode !== 'nnn');
    const choosingStyle = document.getElementById('playStyleDrawer') && !document.getElementById('playStyleDrawer').classList.contains('hidden');
    const choosingEnding = document.getElementById('endgameDrawer') && !document.getElementById('endgameDrawer').classList.contains('hidden');
    document.getElementById('playStyleDetail')?.classList.toggle('hidden', Boolean(choosingStyle));
    paintLogicMix();
    const extra = state.gameMode === 'nnn' || state.gameMode === 'edgetrain';
    document.getElementById('endgameDetail')?.classList.toggle('hidden', Boolean(choosingEnding) || extra);
    document.getElementById('endgameExtra')?.classList.toggle('hidden', Boolean(choosingEnding));
    // Climax, Soft Landing, and Strict Denial are the ending when no game is
    // on. Edge Training still uses them when the timer runs out. Survival
    // keeps going until Stop. The Oracle decides its own finish. NNN uses
    // the denial percent on its own card.
    const timerMatters = state.gameMode === 'edgetrain';
    document.getElementById('timerEnding')?.classList.toggle('hidden', Boolean(choosingEnding) || !timerMatters || state.durationMode === 'endless');
    syncEndlessEndgame();
}

function syncEndlessEndgame() {
    const endless = state.durationMode === 'endless';
    document.querySelectorAll('#gameModesGrid [data-mode="goal-off"][data-endgame]').forEach((card) => {
        card.classList.toggle('hidden', endless);
        card.style.display = endless ? 'none' : '';
    });
    const note = document.getElementById('endlessEndgameNote');
    if (note) note.classList.toggle('hidden', !endless || Boolean(state.gameMode));
}

function setChoiceDrawer(drawerId, buttonId, open) {
    const drawer = document.getElementById(drawerId);
    const button = document.getElementById(buttonId);
    const style = buttonId === 'playStyleToggle';
    const prompt = document.getElementById(style ? 'playStylePrompt' : 'endgamePrompt');
    const name = document.getElementById(style ? 'playStyleName' : 'endgameName');
    const hint = document.getElementById(style ? 'playStyleHint' : 'endgameHint');
    if (drawer) drawer.classList.toggle('hidden', !open);
    if (button) button.setAttribute('aria-expanded', open ? 'true' : 'false');
    prompt?.classList.add('hidden');
    name?.classList.remove('hidden');
    if (hint) {
        hint.classList.remove('hidden');
        hint.textContent = open ? 'Tap to close' : 'Tap to change';
    }
    renderModeDetail();
}

// The two cards share a row. Opening one opens the other, so a short card
// does not sit beside a tall list and leave a hole.
function setBothChoiceDrawers(open) {
    setChoiceDrawer('playStyleDrawer', 'playStyleToggle', open);
    setChoiceDrawer('endgameDrawer', 'endgameToggle', open);
}

document.getElementById('playStyleSelected')?.addEventListener('click', () => {
    const drawer = document.getElementById('playStyleDrawer');
    setBothChoiceDrawers(Boolean(drawer && drawer.classList.contains('hidden')));
});
document.getElementById('endgameSelected')?.addEventListener('click', (event) => {
    if (event.target.closest('#endgameExtra')) return;
    const drawer = document.getElementById('endgameDrawer');
    setBothChoiceDrawers(Boolean(drawer && drawer.classList.contains('hidden')));
});

let strokeBeforeScript = 'classic';

function syncFollowScript() {
    const row = document.getElementById('playerFollowRow');
    const input = document.getElementById('playerFollowScript');
    const has = Boolean(scriptFeed?.hasTrack());
    if (row) row.classList.toggle('hidden', !has);
    if (input) input.checked = has && state.teaseMode === 'script';
}

function highlightModeCard() {
    modeCards.forEach(c => {
        const mode = c.getAttribute('data-mode');
        const ending = c.getAttribute('data-endgame');
        const on = mode === 'goal-off'
            ? state.durationMode !== 'endless' && !state.gameMode && ending === (state.endgameType || 'orgasm')
            : (mode === state.teaseMode || mode === state.gameMode);
        const check = c.querySelector('.mode-check');
        const title = c.querySelector('.font-bold');
        if (on) {
            c.className = 'mode-card h-full text-left p-2 rounded-xl bg-purple-950/20 border border-purple-800 hover:border-purple-600 transition cursor-pointer flex flex-col justify-between';
            if (title) title.className = "font-bold text-[11px] text-purple-300 flex justify-between items-center";
            check?.classList.remove('hidden');
        } else {
            c.className = 'mode-card h-full text-left p-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition cursor-pointer flex flex-col justify-between';
            if (title) title.className = "font-bold text-[11px] text-slate-200 flex justify-between items-center";
            check?.classList.add('hidden');
        }
    });
    syncFollowScript();
}

function applyModeSelection(mode, enabled) {
    // Calibration is armed only from its own button, which explains the
    // primary run and the later both-toys run. A mode command must not
    // skip that.
    if (mode === 'calibrate') return;
    if (mode === 'script' && !scriptFeed?.hasTrack()) return;
    if (mode === 'script') state.gameMode = null;
    if (GAME_CARD_MODES.includes(mode) && state.teaseMode === 'script') return;
    // Tease clears the goal. It is not a stroke, so it must not land in the
    // tease-mode branch (that would store a mode the engine does not run).
    if (mode === 'goal-off') {
        if (state.gameMode) {
            state.gameMode = null;
            resetGameState();
        }
        state.activeMode = state.teaseMode;
        highlightModeCard();
        renderModeDetail();
        updateEngine();
        return;
    }
    if (GAME_CARD_MODES.includes(mode)) {
        const turnOn = enabled !== undefined ? enabled : state.gameMode !== mode;
        if (!turnOn) {
            state.gameMode = null;
            resetGameState();
        } else {
            if (state.gameMode !== mode) resetGameState();
            state.gameMode = mode;
        }
    } else {
        // A stroke change keeps Calibration running. Leaving it here turned
        // the climb back into a normal tease, which brought decay back on.
        state.teaseMode = mode;
        state.ruinHoldSeconds = 0;
        state.ruinRideSeconds = 0;
    }
    state.activeMode = state.gameMode === 'nnn' ? state.teaseMode : (state.gameMode || state.teaseMode);
    highlightModeCard();
    renderModeDetail();
    updateEngine();
    if (mode === 'nnn' || state.gameMode === 'nnn') {
        nnnState = catchUpNnn(nnnState);
        saveNnn();
        paintNnn();
    }
}

function loadNnn() {
    const raw = safeGet(NNN_STORAGE_KEY, '');
    if (!raw) return catchUpNnn(freshNnn());
    try {
        return catchUpNnn(sanitizeNnn(JSON.parse(raw)));
    } catch (e) {
        return catchUpNnn(freshNnn());
    }
}

let nnnState = loadNnn();
let listeningBind = null;
const padWasDown = new Map();

function saveNnn() {
    safeSet(NNN_STORAGE_KEY, JSON.stringify(nnnState));
}

// Midnight, or coming back to a tab that stayed open, starts the new day.
// catchUpNnn is what a reload already did. Same-day calls leave the quota.
function rollNnnDay() {
    const next = catchUpNnn(nnnState);
    if (next.lastOpened === nnnState.lastOpened
        && next.edgesToday === nnnState.edgesToday
        && next.quotaToday === nnnState.quotaToday
        && next.finished === nnnState.finished
        && next.holdSeconds === nnnState.holdSeconds
        && next.outcome === nnnState.outcome) return;
    nnnState = next;
    saveNnn();
    paintNnn();
}

function paintNnn() {
    const el = document.getElementById('nnnStatus');
    if (el) el.textContent = describeNnn(nnnState);
    const daily = document.getElementById('nnnDailyInput');
    const start = document.getElementById('nnnStartInput');
    const end = document.getElementById('nnnEndInput');
    if (daily && document.activeElement !== daily) daily.value = String(nnnState.dailyEdges);
    if (start && document.activeElement !== start) start.value = nnnState.startDate;
    if (end && document.activeElement !== end) end.value = nnnState.endDate;
}

function noteNnnEdge() {
    if (nnnCalendar(nnnState).phase !== 'during') return;
    const recorded = recordNnnEdge(nnnState);
    nnnState = recorded.state;
    if (recorded.justFinished && !nnnState.outcome) {
        nnnState = { ...nnnState, outcome: 'denied' };
        beginSettle({ endsSession: true, outcome: 'Denied', voiceText: 'Denied.' });
    }
    saveNnn();
    paintNnn();
}

document.getElementById('nnnDailyInput')?.addEventListener('click', (e) => e.stopPropagation());
document.getElementById('nnnStartInput')?.addEventListener('click', (e) => e.stopPropagation());
document.getElementById('nnnEndInput')?.addEventListener('click', (e) => e.stopPropagation());
document.getElementById('nnnDailyInput')?.addEventListener('change', (e) => {
    const n = parseInt(e.target.value, 10);
    nnnState = sanitizeNnn({ ...nnnState, dailyEdges: n });
    if (nnnState.lastOpened === nnnState.startDate || nnnState.edgesToday === 0) {
        nnnState = { ...nnnState, quotaToday: Math.max(nnnState.quotaToday, n) };
    }
    saveNnn();
    paintNnn();
});
document.getElementById('nnnStartInput')?.addEventListener('change', () => applyNnnDates());
document.getElementById('nnnEndInput')?.addEventListener('change', () => applyNnnDates());

function applyNnnDates() {
    nnnState = setNnnDates(
        nnnState,
        document.getElementById('nnnStartInput')?.value,
        document.getElementById('nnnEndInput')?.value
    );
    saveNnn();
    paintNnn();
}
document.getElementById('nnnMissedDayBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    nnnState = addMissedDay(nnnState);
    saveNnn();
    paintNnn();
});
document.getElementById('nnnClearBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    nnnState = clearNnn(nnnState);
    saveNnn();
    paintNnn();
});

function runKeyAction(action) {
    if (isRemoteViewer) return;
    if ((action === 'valvePlus' || action === 'valveMinus') && !isVacuglideConnected()) return;
    if (action === 'valvePlus') pulseValve('plus', advancedSettings.vacuglideValvePulseMs);
    else if (action === 'valveMinus') pulseValve('minus', advancedSettings.vacuglideValvePulseMs);
    else if (action === 'toggleSession') {
        if (state.sessionStatus === 'PAUSED') resumePausedSession();
        else document.getElementById('sessionPlayPauseBtn')?.click();
    }
    else if (action === 'stop') document.getElementById('sessionStopBtn')?.click();
    else if (action === 'cameEarly') document.getElementById('cameEarlyBtn')?.click();
    else if (action === 'forceOrgasm') document.getElementById('orgasmBtn')?.click();
    else if (action === 'offsetEarlier') player?.nudgeOffset(-OFFSET_NUDGE_MS);
    else if (action === 'offsetLater') player?.nudgeOffset(OFFSET_NUDGE_MS);
}

function paintKeybinds() {
    const list = document.getElementById('keybindList');
    if (!list) return;
    const binds = sanitizeKeybinds(advancedSettings.keybinds);
    list.replaceChildren();
    for (const action of KEYBIND_ACTIONS) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'flex items-center justify-between gap-1 px-1.5 py-1 rounded-md bg-slate-950 border border-slate-800 text-left cursor-pointer';
        const name = document.createElement('span');
        name.textContent = KEYBIND_LABELS[action];
        const key = document.createElement('span');
        key.className = 'font-mono text-slate-200';
        key.textContent = listeningBind === action ? 'Press…' : describeBind(binds[action]);
        row.append(name, key);
        row.addEventListener('click', () => {
            listeningBind = listeningBind === action ? null : action;
            paintKeybinds();
        });
        list.appendChild(row);
    }
}

function assignBind(bind) {
    if (!listeningBind || !bind) return;
    if (isRemoteController || isRemoteViewer) return;
    const next = sanitizeKeybinds(advancedSettings.keybinds);
    for (const action of KEYBIND_ACTIONS) {
        const current = next[action];
        const sameKey = bind.kind === 'key' && current.kind === 'key' && current.code === bind.code;
        const samePad = bind.kind === 'pad' && current.kind === 'pad' && current.button === bind.button;
        if (sameKey || samePad) next[action] = defaultKeybinds()[action];
    }
    next[listeningBind] = bind;
    advancedSettings.keybinds = next;
    listeningBind = null;
    if (isRemoteMirror) sendPeerCommand({ type: 'SET_SETTINGS', settings: { keybinds: next } });
    else persistSettings();
    paintKeybinds();
}

document.addEventListener('keydown', (event) => {
    if (listeningBind) {
        event.preventDefault();
        assignBind(bindFromKey(event.code));
        return;
    }
    if (keyEventIsTyping(event.target, event.code)) return;
    if (event.code === 'Escape' && document.getElementById('modalOverlay') && !document.getElementById('modalOverlay').classList.contains('hidden')) {
        closeModal();
        return;
    }
    if (event.code === 'Escape' && player && typeof player.immersive === 'function' && player.immersive()) {
        event.preventDefault();
        player.leaveImmersive();
        return;
    }
    const action = actionForKey(advancedSettings.keybinds, event.code);
    if (!action) return;
    event.preventDefault();
    runKeyAction(action);
});

function pollGamepads() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
        if (!pad) continue;
        pad.buttons.forEach((button, index) => {
            const down = button.pressed || button.value > 0.5;
            const was = padWasDown.get(`${pad.index}:${index}`) === true;
            padWasDown.set(`${pad.index}:${index}`, down);
            if (!down || was) return;
            if (listeningBind) {
                assignBind(bindFromPad(index));
                return;
            }
            const action = actionForPad(advancedSettings.keybinds, index);
            if (action) runKeyAction(action);
        });
    }
    requestAnimationFrame(pollGamepads);
}

const pipBtn = document.getElementById('pipBtn');
pipBtn?.addEventListener('click', async () => {
    try {
        await openDocumentPip();
    } catch (e) {
        alert('The floating window did not open. Click Pop out again from this tab.');
    }
});

async function openDocumentPip() {
    const pip = await documentPictureInPicture.requestWindow({ width: 340, height: 230 });
    for (const sheet of document.querySelectorAll('link[rel="stylesheet"], style')) {
        pip.document.head.appendChild(sheet.cloneNode(true));
    }
    pip.document.body.className = 'bg-slate-950 text-slate-200 p-3 font-sans';
    pip.document.body.innerHTML = `
      <div class="space-y-2 text-xs">
        <div class="flex justify-between font-mono"><span id="pipHr">--</span><span id="pipEdges">0 edges</span></div>
        <div class="h-1.5 bg-slate-800 rounded"><div id="pipBar" class="h-1.5 bg-rose-500 rounded" style="width:0%"></div></div>
        <div class="flex gap-2">
          <button id="pipPlay" type="button" class="flex-1 bg-slate-800 rounded-lg py-2 font-bold cursor-pointer">Start</button>
          <button id="pipStop" type="button" class="bg-rose-950 text-rose-200 rounded-lg px-3 py-2 font-bold cursor-pointer">Stop</button>
        </div>
        <div class="flex gap-2">
          <button id="pipEarly" type="button" class="flex-1 bg-amber-950 text-amber-200 rounded-lg py-2 cursor-pointer">Came Early</button>
          <button id="pipOrgasm" type="button" class="flex-1 bg-violet-700 rounded-lg py-2 cursor-pointer">Force Orgasm</button>
        </div>
        <p id="pipLine" class="text-[10px] text-slate-400 leading-snug"></p>
      </div>`;
    const click = (id, target) => pip.document.getElementById(id)?.addEventListener('click', () => document.getElementById(target)?.click());
    click('pipPlay', 'sessionPlayPauseBtn');
    click('pipStop', 'sessionStopBtn');
    click('pipEarly', 'cameEarlyBtn');
    click('pipOrgasm', 'orgasmBtn');
    const sync = () => {
        if (pip.closed) return;
        const hr = pip.document.getElementById('pipHr');
        const edges = pip.document.getElementById('pipEdges');
        const bar = pip.document.getElementById('pipBar');
        const play = pip.document.getElementById('pipPlay');
        const early = pip.document.getElementById('pipEarly');
        const line = pip.document.getElementById('pipLine');
        if (hr) {
        const label = liveHrText();
        hr.textContent = label === '--' ? '--' : `${label} BPM`;
    }
        if (edges) edges.textContent = `${state.edges || 0} edges`;
        if (bar) bar.style.width = `${state.strokerSpeed || 0}%`;
        if (play) play.textContent = state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN' ? 'Pause' : 'Start';
        if (early) early.textContent = document.getElementById('cameEarlyLabel')?.textContent || 'Came Early';
        if (line) line.textContent = state.lastSpokenPrompt || '';
    };
    sync();
    const timer = setInterval(sync, 250);
    pip.addEventListener('pagehide', () => clearInterval(timer));
}

paintNnn();
paintKeybinds();
requestAnimationFrame(pollGamepads);

document.getElementById('wizardCalibrateBtn')?.addEventListener('click', () => {
    if (!offerCalibration()) return;
    closeWizard();
});

['wizardMinHr', 'wizardSingleMax', 'wizardDualMax'].forEach((id) => {
    const from = document.getElementById(id);
    const toId = id === 'wizardMinHr' ? 'minHr' : (id === 'wizardDualMax' ? 'dualMaxHr' : 'maxHr');
    const push = () => {
        const to = document.getElementById(toId);
        if (!from || !to) return;
        to.value = from.value;
        to.dispatchEvent(new Event('input', { bubbles: true }));
    };
    from?.addEventListener('input', push);
    from?.addEventListener('change', () => {
        const to = document.getElementById(toId);
        if (!from || !to) return;
        to.value = from.value;
        to.dispatchEvent(new Event('change', { bubbles: true }));
    });
});

document.getElementById('calibrateBtn')?.addEventListener('click', () => {
    if (isRemoteMirror) {
        if (state.sessionStatus === 'RUNNING' || state.sessionStatus === 'PAUSED' || state.sessionStatus === 'RAMPDOWN') {
            alert('Stop the session before starting Calibration.');
            return;
        }
        if (state.activeMode === 'calibrate' || state.gameMode === 'calibrate') {
            sendPeerCommand({ type: 'CALIBRATE', pass: 'off' });
            return;
        }
        const ok = confirm('Start calibration on this session? Edged locks the heart rate you are on. A pause holds a slightly lower line, then you resume and pause once more to lock it. While stopped, the on-screen button says End session. Finished me locks under the orgasm. Then this same session switches to Live Edge. The toys already connected on the host decide single or dual.');
        if (ok) sendPeerCommand({ type: 'CALIBRATE', pass: 'start' });
        return;
    }
    if (state.activeMode === 'calibrate' || state.gameMode === 'calibrate') {
        leaveCalibration();
        syncTelemetry();
        return;
    }
    offerCalibration();
});

modeCards.forEach(card => {
    if (!card.querySelector('.use-style')) {
        const use = document.createElement('span');
        use.className = 'use-style mt-1 text-[9px] font-bold uppercase tracking-wider text-purple-300';
        use.textContent = 'Use this';
        card.appendChild(use);
    }
    card.addEventListener('click', () => {
        if (isRemoteViewer) return;
        const mode = card.getAttribute('data-mode');
        const ending = card.getAttribute('data-endgame');
        if (mode === 'goal-off' && ending) {
            state.endgameType = ending;
            highlightEndgameCard(state.endgameType);
            persistSessionLimits(true);
        }
        const enabled = GAME_CARD_MODES.includes(mode) ? true : true;
        applyModeSelection(mode, enabled);
        setBothChoiceDrawers(false);
        if (isRemoteController || isRemoteMirror) sendPeerCommand({ type: 'MODE_CHANGE', mode, enabled });
        else syncTelemetry();
    });
});

renderModeDetail();

function persistTrainSettings() {
    advancedSettings.trainHoldSeconds = clampTrainHoldSeconds(document.getElementById('trainHoldSecondsInput')?.value);
    advancedSettings.trainEdges = clampTrainEdges(document.getElementById('trainEdgesInput')?.value);
    const holdEl = document.getElementById('trainHoldSecondsInput');
    const edgesEl = document.getElementById('trainEdgesInput');
    if (holdEl) holdEl.value = String(advancedSettings.trainHoldSeconds);
    if (edgesEl) edgesEl.value = String(advancedSettings.trainEdges);
    persistSettings();
}

// Host only. The hold length and the edge count are read from the WEARER's
// own settings, so a remote page must not collect them: they would stick on
// the partner's screen, overwrite that device's own stored training, and
// never reach the session. They are locked below like every other host-only
// control.
if (!isRemotePage) {
    ['trainHoldSecondsInput', 'trainEdgesInput'].forEach((id) => {
        const el = document.getElementById(id);
        el?.addEventListener('click', (e) => e.stopPropagation());
        el?.addEventListener('change', persistTrainSettings);
    });
} else if (isRemoteMirror) {
    ['trainHoldSecondsInput', 'trainEdgesInput'].forEach((id) => {
        const el = document.getElementById(id);
        el?.addEventListener('click', (e) => e.stopPropagation());
        el?.addEventListener('change', () => {
            sendPeerCommand({
                type: 'SET_SETTINGS',
                settings: {
                    trainHoldSeconds: document.getElementById('trainHoldSecondsInput')?.value,
                    trainEdges: document.getElementById('trainEdgesInput')?.value
                }
            });
        });
    });
}

// Pop-up Modals Router
const overlay = document.getElementById('modalOverlay');
const modalTitle = document.getElementById('modalTitle');
const modals = {
    Ble: document.getElementById('modalBodyBle'),
    Handy: document.getElementById('modalBodyHandy'),
    Intiface: document.getElementById('modalBodyIntiface'),
    TCode: document.getElementById('modalBodyTCode'),
    Vacuglide: document.getElementById('modalBodyVacuglide'),
    History: document.getElementById('modalBodyHistory'),
    Params: document.getElementById('modalBodyParams'),
    Partner: document.getElementById('modalBodyPartner'),
    Legal: document.getElementById('modalBodyLegal'),
    Changelog: document.getElementById('modalBodyChangelog'),
    HrGuide: document.getElementById('modalBodyHrGuide')
};

function openModal(type) {
    Object.values(modals).forEach(m => m?.classList.add('hidden'));
    if (type === 'Ble' && modalTitle) {
        modalTitle.textContent = "Heart Rate Monitor & Simulator";
        modals.Ble?.classList.remove('hidden');
        warnBluetoothUnsupported();
    }
    else if (type === 'Handy' && modalTitle) {
        modalTitle.textContent = "The Handy (Wi-Fi API)";
        modals.Handy?.classList.remove('hidden');
        updateHwEnvelopeDisplay();
    }
    else if (type === 'Intiface' && modalTitle) { modalTitle.textContent = "Intiface Central & Toy Roles"; modals.Intiface?.classList.remove('hidden'); renderIntifaceDevices(); }
    else if (type === 'Vacuglide' && modalTitle) {
        modalTitle.textContent = "Autoblow VacuGlide 2";
        modals.Vacuglide?.classList.remove('hidden');
        paintVacuglidePanel();
    }
    else if (type === 'TCode' && modalTitle) {
        modalTitle.textContent = "TCode Serial (OSR2 / SR6 / OSSM)";
        modals.TCode?.classList.remove('hidden');
        renderTCodeStatus(getTCodeStatus());
        renderTCodeDevice();
        warnSerialUnsupported();
    }
    else if (type === 'History' && modalTitle) { modalTitle.textContent = "Session History & Funscripts"; modals.History?.classList.remove('hidden'); renderHistory(); }
    else if (type === 'Params' && modalTitle) {
        modalTitle.textContent = "Session Setup";
        modals.Params?.classList.remove('hidden');
        renderLearningStatus();
        // Once the host's setup is on screen, syncing again would blank the
        // fields a remote page is allowed to edit and Apply would send the
        // factory numbers.
        if (!(isRemotePage && state.remoteSetupSeen)) syncParamsUI();
    }
    else if (type === 'Partner' && modalTitle) { modalTitle.textContent = "Share Control Hub"; modals.Partner?.classList.remove('hidden'); setupPartnerHost(); }
    else if (type === 'Legal' && modalTitle) { modalTitle.textContent = "Legal & Medical Disclaimer"; modals.Legal?.classList.remove('hidden'); }
    else if (type === 'Changelog' && modalTitle) {
        modalTitle.textContent = `Changelog · v${APP_VERSION}`;
        modals.Changelog?.classList.remove('hidden');
        loadChangelog();
    }
    else if (type === 'HrGuide' && modalTitle) { modalTitle.textContent = "Smartwatch Pairing Guide"; modals.HrGuide?.classList.remove('hidden'); }
    overlay?.classList.remove('hidden');
}

function closeModal() {
    overlay?.classList.add('hidden');
    if (state.isTestingMic && !advancedSettings.micEnabled) {
        stopMicMonitor(state);
        paintMicMeter(0);
    }
    state.isTestingMic = false;
}

document.getElementById('cardBle')?.addEventListener('click', () => { if (!isRemotePage) openModal('Ble'); });
document.getElementById('cardHandy')?.addEventListener('click', () => { if (!isRemotePage) openModal('Handy'); });
document.getElementById('cardIntiface')?.addEventListener('click', () => { if (!isRemotePage) openModal('Intiface'); });
document.getElementById('cardTCode')?.addEventListener('click', () => { if (!isRemotePage) openModal('TCode'); });
document.getElementById('cardVacuglide')?.addEventListener('click', () => { if (!isRemotePage) openModal('Vacuglide'); });

function setVacuglideStatus(message, tone) {
    const el = document.getElementById('modalVacuglideMsg');
    if (!el) return;
    el.textContent = message ? `Status: ${message}` : 'Status: Offline';
    el.className = `text-xs leading-snug ${tone === 'error' ? 'text-rose-300' : tone === 'ok' ? 'text-emerald-300' : tone === 'busy' ? 'text-amber-200' : 'text-slate-500'}`;
}

function paintVacuglideRole(role) {
    const badge = document.getElementById('modalVacuglideRoleBadge');
    const paint = (id, on) => {
        const btn = document.getElementById(id);
        if (!btn) return;
        btn.className = on
            ? 'py-1.5 rounded-lg bg-rose-600 text-white font-bold text-xs transition cursor-pointer'
            : 'py-1.5 rounded-lg bg-slate-800 text-slate-400 font-bold text-xs hover:text-white transition cursor-pointer';
    };
    paint('vacuglideRolePrimaryBtn', role === 'primary');
    paint('vacuglideRoleSecondaryBtn', role === 'secondary');
    paint('vacuglideRoleOffBtn', role === 'off');
    if (badge) {
        badge.textContent = role === 'primary' ? 'Primary speed' : role === 'secondary' ? 'Secondary speed' : 'OFF';
    }
}

function paintVacuglidePanel() {
    const role = sanitizeVacuglideRole(advancedSettings.vacuglideRole);
    paintVacuglideRole(role);
    const cap = document.getElementById('vacuglideCapSlider');
    const capVal = document.getElementById('vacuglideCapVal');
    if (cap) cap.value = String(advancedSettings.vacuglideMaxCap ?? 100);
    if (capVal) capVal.textContent = `${advancedSettings.vacuglideMaxCap ?? 100}%`;
    const pulse = document.getElementById('vacuglidePulseInput');
    if (pulse) pulse.value = String((advancedSettings.vacuglideValvePulseMs || 1000) / 1000);
    const connected = isVacuglideConnected();
    document.getElementById('modalVacuglideConnectBtn')?.classList.toggle('hidden', connected);
    document.getElementById('modalVacuglideDisconnectBtn')?.classList.toggle('hidden', !connected);
    for (const id of ['vacuglideValvePlusBtn', 'vacuglideValveMinusBtn']) {
        const btn = document.getElementById(id);
        if (!btn) continue;
        btn.disabled = !connected;
        btn.setAttribute('aria-disabled', connected ? 'false' : 'true');
        btn.classList.toggle('opacity-50', !connected);
        btn.classList.toggle('cursor-not-allowed', !connected);
    }
}

function applyVacuglideRole(role) {
    advancedSettings.vacuglideRole = sanitizeVacuglideRole(role);
    persistSettings();
    paintVacuglideRole(advancedSettings.vacuglideRole);
    updateEngine();
}

function paintVacuglideButtons() {
    paintVacuglidePanel();
}

function setVacuglideValveMessage(text, tone = 'idle') {
    const el = document.getElementById('vacuglideValveMsg');
    if (!el) return;
    el.textContent = text;
    el.className = `text-[10px] leading-snug ${tone === 'error' ? 'text-rose-400' : 'text-slate-400'}${text ? '' : ' hidden'}`;
}

function renderVacuglideValves() {
    const connected = isVacuglideConnected();
    const running = getValvePulse();
    for (const [valve, id] of [['plus', 'vacuglideValvePlusBtn'], ['minus', 'vacuglideValveMinusBtn']]) {
        const btn = document.getElementById(id);
        if (!btn) continue;
        const blocked = !connected || Boolean(running);
        btn.disabled = blocked;
        btn.setAttribute('aria-disabled', blocked ? 'true' : 'false');
        btn.classList.toggle('opacity-50', blocked);
        btn.classList.toggle('cursor-not-allowed', blocked);
    }
    const el = document.getElementById('vacuglideValveState');
    if (!el) return;
    if (running) {
        el.textContent = running.valve === 'minus' ? 'Valve -' : 'Valve +';
        el.className = 'font-mono text-[10px] font-bold text-amber-300';
    } else if (!connected) {
        el.textContent = 'Not connected';
        el.className = 'font-mono text-[10px] font-bold text-slate-500';
    } else if (isVacuglideValveOpen('plus') || isVacuglideValveOpen('minus')) {
        el.textContent = 'A valve may still be open';
        el.className = 'font-mono text-[10px] font-bold text-rose-400';
    } else if (isVacuglideWatching()) {
        el.textContent = 'Watching for a late open';
        el.className = 'font-mono text-[10px] font-bold text-amber-300';
    } else {
        el.textContent = 'Both valves closed';
        el.className = 'font-mono text-[10px] font-bold text-teal-400';
    }
}

let vacuglideConnectedLabel = 'Connected';
const vacuglideStopsOwed = new Map();
let vacuglidePanelOwed = null;
const VACUGLIDE_RESTING_BADGES = ['Offline', 'Device error', 'Disconnected'];

function noteVacuglidePanelOwed(token, status) {
    const badge = (document.getElementById('badgeVacuglideText')?.textContent || '').trim();
    const before = badge === 'Stop unconfirmed' && vacuglidePanelOwed ? vacuglidePanelOwed.badge : badge;
    vacuglidePanelOwed = { token, status: `Status: ${status}`, badge: before };
}

function settleVacuglidePanel(token) {
    const owed = vacuglidePanelOwed;
    if (!owed || owed.token !== token) return;
    vacuglidePanelOwed = null;
    const status = (document.getElementById('modalVacuglideMsg')?.textContent || '').trim();
    const badge = (document.getElementById('badgeVacuglideText')?.textContent || '').trim();
    if (status !== owed.status || badge !== 'Stop unconfirmed') return;
    if (isVacuglideConnected()) {
        setVacuglideStatus(vacuglideConnectedLabel, 'ok');
        setBadgeState('Vacuglide', 'connected', 'VacuGlide', null);
        return;
    }
    setVacuglideStatus("Autoblow's server confirmed the stop: the motor is stopped and both valves are closed.", 'idle');
    setBadgeState('Vacuglide', 'disconnected', VACUGLIDE_RESTING_BADGES.includes(owed.badge) ? owed.badge : 'Disconnected');
}

function vacuglideOwedSentence() {
    const details = [...vacuglideStopsOwed.values()];
    if (details.length === 0) return '';
    const lead = details.length === 1
        ? 'The VacuGlide did not confirm a stop and may still be running, or have a valve open: check the device.'
        : `${details.length} VacuGlides did not confirm a stop and may still be running, or have a valve open: check each device.`;
    const newest = details[details.length - 1];
    return newest ? `${lead} (${newest})` : lead;
}

function reportOwedVacuglideStops({ fresh = false } = {}) {
    const sentence = vacuglideOwedSentence();
    if (!sentence) hideAlertBanner('vacuglideStop');
    else if (fresh) triggerDisconnectAlert(sentence, 'vacuglideStop');
    else reviseAlertBanner(sentence, { severity: 'safety', source: 'vacuglideStop' });
}

setVacuglideHandlers({
    isSessionActive: () => state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN',
    onError: (message) => {
        if (!isVacuglideConnected()) return;
        if (message) {
            const short = message.length > 70 ? `${message.slice(0, 67)}...` : message;
            setVacuglideStatus(`API error: ${short}`, 'error');
            setBadgeState('Vacuglide', 'warning', 'API Error', null);
        } else {
            setVacuglideStatus(vacuglideConnectedLabel, 'ok');
            setBadgeState('Vacuglide', 'connected', 'VacuGlide', null);
        }
    },
    onOffline: (reason, label) => {
        setVacuglideStatus(reason || 'Offline', 'error');
        setBadgeState('Vacuglide', 'disconnected', label || 'Offline');
        paintVacuglideButtons();
        renderVacuglideValves();
        triggerDisconnectAlert(reason || 'The VacuGlide went offline.', 'vacuglideLink');
    },
    onNotice: (message) => {
        if (!isVacuglideConnected() || !message) return;
        setVacuglideStatus(message, 'busy');
    },
    onPulse: () => renderVacuglideValves(),
    onValves: (message) => {
        renderVacuglideValves();
        if (message && isVacuglideConnected()) setVacuglideValveMessage(message, 'error');
    },
    onLateStop: (message) => {
        if (isVacuglideConnected() || !message) return;
        setVacuglideStatus(message, 'busy');
    },
    onTakeover: (message, active) => {
        if (isVacuglideConnected() || !message) return;
        setVacuglideStatus(message, active ? 'busy' : 'idle');
        setBadgeState('Vacuglide', active ? 'warning' : 'disconnected', active ? 'Watching' : 'Disconnected');
    },
    onStoppedElsewhere: (message) => {
        if (!isVacuglideConnected() || !message) return;
        triggerDisconnectAlert(message, 'vacuglidePaused');
    },
    onStopUnconfirmed: (message, token) => {
        const connected = isVacuglideConnected();
        const key = typeof token === 'string' ? token : '';
        noteVacuglidePanelOwed(key, message);
        setVacuglideStatus(message, 'error');
        setBadgeState('Vacuglide', connected ? 'warning' : 'disconnected', 'Stop unconfirmed', null);
        renderVacuglideValves();
        vacuglideStopsOwed.delete(key);
        vacuglideStopsOwed.set(key, typeof message === 'string' ? message.trim() : '');
        reportOwedVacuglideStops({ fresh: true });
    },
    onStopConfirmed: (token) => {
        if (vacuglideStopsOwed.delete(typeof token === 'string' ? token : '')) reportOwedVacuglideStops();
        settleVacuglidePanel(typeof token === 'string' ? token : '');
    }
});

document.getElementById('vacuglideRolePrimaryBtn')?.addEventListener('click', () => applyVacuglideRole('primary'));
document.getElementById('vacuglideRoleSecondaryBtn')?.addEventListener('click', () => applyVacuglideRole('secondary'));
document.getElementById('vacuglideRoleOffBtn')?.addEventListener('click', () => applyVacuglideRole('off'));
document.getElementById('vacuglideCapSlider')?.addEventListener('input', (e) => {
    advancedSettings.vacuglideMaxCap = clampSpeedCap(e.target.value);
    const capVal = document.getElementById('vacuglideCapVal');
    if (capVal) capVal.textContent = `${advancedSettings.vacuglideMaxCap}%`;
    persistSettings();
});
document.getElementById('vacuglidePulseInput')?.addEventListener('change', (e) => {
    advancedSettings.vacuglideValvePulseMs = pulseSecondsToMs(e.target.value);
    e.target.value = String(advancedSettings.vacuglideValvePulseMs / 1000);
    persistSettings();
});
document.getElementById('vacuglideValvePlusBtn')?.addEventListener('click', () => {
    pulseValve('plus', advancedSettings.vacuglideValvePulseMs);
});
document.getElementById('vacuglideValveMinusBtn')?.addEventListener('click', () => {
    pulseValve('minus', advancedSettings.vacuglideValvePulseMs);
});
document.getElementById('modalVacuglideConnectBtn')?.addEventListener('click', async () => {
    const input = document.getElementById('modalVacuglideInput');
    const token = sanitizeDeviceToken(input?.value || '');
    if (!token) {
        setVacuglideStatus('Paste the device token Autoblow shows: plain letters and digits, at most 128 characters.', 'error');
        return;
    }
    safeSet(VACUGLIDE_TOKEN_STORAGE_KEY, token);
    if (input) input.value = token;
    setVacuglideStatus("Finding the VacuGlide, then stopping it and closing both valves...", 'busy');
    setBadgeState('Vacuglide', 'connecting', 'Connecting...');
    try {
        const result = await connectVacuglide(token);
        setVacuglideStatus(result.description ? `Connected (${result.description})` : 'Connected', 'ok');
        setBadgeState('Vacuglide', 'connected', 'VacuGlide');
        paintVacuglidePanel();
        updateEngine();
    } catch (e) {
        setVacuglideStatus(e && e.message ? e.message : 'Could not connect.', 'error');
        setBadgeState('Vacuglide', 'disconnected', 'Error');
        paintVacuglidePanel();
    }
});
document.getElementById('modalVacuglideDisconnectBtn')?.addEventListener('click', () => {
    disconnectVacuglide();
    setVacuglideStatus('Disconnected.', 'idle');
    setBadgeState('Vacuglide', 'disconnected', 'Disconnected');
    paintVacuglidePanel();
    updateEngine();
});
const savedVacuglideToken = safeGet(VACUGLIDE_TOKEN_STORAGE_KEY, '') || '';
const vacuglideTokenInput = document.getElementById('modalVacuglideInput');
if (vacuglideTokenInput && savedVacuglideToken) vacuglideTokenInput.value = savedVacuglideToken;
attachVacuglideToPage({ remote: isRemotePage, win: window, doc: document });
document.getElementById('historyBtn')?.addEventListener('click', () => openModal('History'));
document.getElementById('sessionParamsHeaderBtn')?.addEventListener('click', () => openModal('Params'));
document.getElementById('openParamsBtn')?.addEventListener('click', () => openModal('Params'));
document.getElementById('partnerShareBtn')?.addEventListener('click', () => { if (!isRemotePage) openModal('Partner'); });
document.getElementById('bleQuickHelpBtn')?.addEventListener('click', () => openModal('HrGuide'));
document.getElementById('footerLegalBtn')?.addEventListener('click', () => openModal('Legal'));
document.getElementById('footerChangelogBtn')?.addEventListener('click', () => openModal('Changelog'));

const versionEl = document.getElementById('appVersion');
if (versionEl) versionEl.textContent = `v${APP_VERSION}`;

function appendChangelogText(parent, text) {
    const parts = String(text).split('**');
    parts.forEach((part, index) => {
        if (!part) return;
        if (index % 2 === 1) {
            const strong = document.createElement('strong');
            strong.className = 'text-slate-200';
            strong.textContent = part;
            parent.appendChild(strong);
        } else {
            parent.appendChild(document.createTextNode(part));
        }
    });
}

function paintChangelog(markdown) {
    const body = document.getElementById('changelogBody');
    if (!body) return;
    body.replaceChildren();
    for (const section of parseChangelog(markdown)) {
        const heading = document.createElement('h4');
        heading.className = 'text-xs font-bold text-slate-200 uppercase tracking-wider pt-1';
        heading.textContent = section.title;
        body.appendChild(heading);
        let list = null;
        for (const block of section.blocks) {
            if (block.type !== 'item') list = null;
            if (block.type === 'area') {
                const area = document.createElement('div');
                area.className = 'font-semibold text-slate-300 pt-1';
                area.textContent = block.text;
                body.appendChild(area);
            } else if (block.type === 'text') {
                const paragraph = document.createElement('p');
                appendChangelogText(paragraph, block.text);
                body.appendChild(paragraph);
            } else if (block.type === 'item') {
                if (!list) {
                    list = document.createElement('ul');
                    list.className = 'list-disc list-inside space-y-1';
                    body.appendChild(list);
                }
                const item = document.createElement('li');
                appendChangelogText(item, block.text);
                list.appendChild(item);
            }
        }
    }
}

let changelogLoaded = false;
async function loadChangelog() {
    const body = document.getElementById('changelogBody');
    const github = document.getElementById('changelogGithubLink');
    const releases = document.getElementById('changelogReleasesLink');
    if (github) github.href = GITHUB_CHANGELOG_URL;
    if (releases) releases.href = GITHUB_RELEASES_URL;
    if (!body || changelogLoaded) return;
    try {
        const response = await fetch('./CHANGELOG.md', { cache: 'no-cache' });
        if (!response.ok) throw new Error(String(response.status));
        paintChangelog(await response.text());
        changelogLoaded = true;
    } catch {
        body.textContent = 'This copy could not load its changelog. It is on GitHub at the link below.';
    }
}
document.getElementById('modalCloseBtn')?.addEventListener('click', closeModal);
overlay?.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });

// BLE Modal Tabs
const bleTabRealBtn = document.getElementById('bleTabRealBtn');
const bleTabSimBtn = document.getElementById('bleTabSimBtn');
const bleRealSection = document.getElementById('bleRealSection');
const bleSimSection = document.getElementById('bleSimSection');

bleTabRealBtn?.addEventListener('click', () => {
    bleTabRealBtn.className = "flex-1 py-1.5 rounded-md bg-purple-600 text-white transition cursor-pointer";
    if (bleTabSimBtn) bleTabSimBtn.className = "flex-1 py-1.5 rounded-md text-slate-400 hover:text-white transition cursor-pointer";
    bleRealSection?.classList.remove('hidden');
    bleSimSection?.classList.add('hidden');
});

bleTabSimBtn?.addEventListener('click', () => {
    bleTabSimBtn.className = "flex-1 py-1.5 rounded-md bg-purple-600 text-white transition cursor-pointer";
    if (bleTabRealBtn) bleTabRealBtn.className = "flex-1 py-1.5 rounded-md text-slate-400 hover:text-white transition cursor-pointer";
    bleSimSection?.classList.remove('hidden');
    bleRealSection?.classList.add('hidden');
});

// Session Setup Sub-Tabs. Guards are the safeties. Buttons are Force, climax, and Came Early.
const paramsTabMap = {
    guards: { btn: document.getElementById('paramsTabGuardsBtn'), sec: document.getElementById('paramsGuardsSection') },
    buttons: { btn: document.getElementById('paramsTabButtonsBtn'), sec: document.getElementById('paramsButtonsSection') },
    audio: { btn: document.getElementById('paramsTabAudioBtn'), sec: document.getElementById('paramsAudioSection') },
    backup: { btn: document.getElementById('paramsTabBackupBtn'), sec: document.getElementById('paramsBackupSection') },
    keys: { btn: document.getElementById('paramsTabKeysBtn'), sec: document.getElementById('paramsKeysSection') }
};

function setParamsTab(activeKey) {
    Object.keys(paramsTabMap).forEach(key => {
        const item = paramsTabMap[key];
        if (item.btn && item.sec) {
            const isActive = (key === activeKey);
            item.sec.classList.toggle('hidden', !isActive);
            item.btn.className = isActive
            ? "flex-1 py-1.5 rounded-md bg-purple-600 text-white transition cursor-pointer"
            : "flex-1 py-1.5 rounded-md text-slate-400 hover:text-white transition cursor-pointer";
        }
    });
}

paramsTabMap.guards.btn?.addEventListener('click', () => setParamsTab('guards'));
paramsTabMap.buttons.btn?.addEventListener('click', () => setParamsTab('buttons'));
paramsTabMap.audio.btn?.addEventListener('click', () => setParamsTab('audio'));
paramsTabMap.backup.btn?.addEventListener('click', () => setParamsTab('backup'));
paramsTabMap.keys.btn?.addEventListener('click', () => setParamsTab('keys'));

// Duration Mode Switcher
const durFixedBtn = document.getElementById('durFixedBtn');
const durRangeBtn = document.getElementById('durRangeBtn');
const durEndlessBtn = document.getElementById('durEndlessBtn');
const paramFixedContainer = document.getElementById('paramFixedContainer');
const paramRangeContainer = document.getElementById('paramRangeContainer');
const paramEndlessContainer = document.getElementById('paramEndlessContainer');

function setDurationMode(mode) {
    state.durationMode = mode;
    if (durFixedBtn) durFixedBtn.className = mode === 'fixed' ? 'px-2 py-0.5 rounded-md bg-purple-600 text-white transition cursor-pointer' : 'px-2 py-0.5 rounded-md text-slate-400 hover:text-white transition cursor-pointer';
    if (durRangeBtn) durRangeBtn.className = mode === 'range' ? 'px-2 py-0.5 rounded-md bg-purple-600 text-white transition cursor-pointer' : 'px-2 py-0.5 rounded-md text-slate-400 hover:text-white transition cursor-pointer';
    if (durEndlessBtn) durEndlessBtn.className = mode === 'endless' ? 'px-2 py-0.5 rounded-md bg-purple-600 text-white transition cursor-pointer' : 'px-2 py-0.5 rounded-md text-slate-400 hover:text-white transition cursor-pointer';

    paramFixedContainer?.classList.toggle('hidden', mode !== 'fixed');
    paramRangeContainer?.classList.toggle('hidden', mode !== 'range');
    paramEndlessContainer?.classList.toggle('hidden', mode !== 'endless');
    syncEndlessEndgame();
    highlightModeCard();
    renderModeDetail();
    validateDurationInputs();
    updateTimerDisplay();
}

['paramFixedInput', 'paramMinInput', 'paramMaxInput'].forEach((id) => {
    const input = document.getElementById(id);
    input?.addEventListener('input', () => { validateDurationInputs(); persistSessionLimits(); });
    input?.addEventListener('change', () => { validateDurationInputs(); persistSessionLimits(true); });
});

// setDurationMode is also how the stored mode is restored, so only a real
// click writes the store.
durFixedBtn?.addEventListener('click', () => { setDurationMode('fixed'); persistSessionLimits(true); });
durRangeBtn?.addEventListener('click', () => { setDurationMode('range'); persistSessionLimits(true); });
durEndlessBtn?.addEventListener('click', () => { setDurationMode('endless'); persistSessionLimits(true); });

function effectiveWarmupMinutes() {
    if (advancedSettings.warmupEnabled === false) return 0;
    const minutes = Number(advancedSettings.warmupMinutes);
    return Number.isFinite(minutes) && minutes > 0 ? minutes : 0;
}

function paintWarmup() {
    const minutes = Math.max(0, Math.min(10, Number(advancedSettings.warmupMinutes) || 0));
    const enabled = advancedSettings.warmupEnabled !== false && minutes > 0;
    const toggle = document.getElementById('warmupToggle');
    const input = document.getElementById('warmupInput');
    if (toggle) toggle.checked = enabled;
    if (input) {
        if (document.activeElement !== input) input.value = String(minutes);
        input.disabled = !enabled;
        input.classList.toggle('opacity-40', !enabled);
    }
}

function commitWarmup() {
    if (isRemotePage) return;
    paintWarmup();
    persistSettings();
    updateEngine();
    updateWarmupBadge();
}

document.getElementById('warmupToggle')?.addEventListener('change', (e) => {
    if (isRemoteViewer || isRemoteController) return;
    const on = Boolean(e.target.checked);
    const minutes = Math.max(0, Math.min(10, parseInt(document.getElementById('warmupInput')?.value, 10) || 0));
    if (isRemoteMirror) {
        sendPeerCommand({ type: 'SET_SETTINGS', settings: { warmupEnabled: on && minutes > 0, warmupMinutes: on && minutes <= 0 ? 5 : minutes } });
        return;
    }
    advancedSettings.warmupEnabled = on;
    if (on && !(Number(advancedSettings.warmupMinutes) > 0)) advancedSettings.warmupMinutes = 5;
    commitWarmup();
});
document.getElementById('warmupInput')?.addEventListener('change', (e) => {
    if (isRemoteViewer || isRemoteController) return;
    const minutes = Math.max(0, Math.min(10, parseInt(e.target.value, 10) || 0));
    if (isRemoteMirror) {
        sendPeerCommand({ type: 'SET_SETTINGS', settings: { warmupMinutes: minutes, warmupEnabled: minutes > 0 } });
        return;
    }
    advancedSettings.warmupMinutes = minutes;
    advancedSettings.warmupEnabled = minutes > 0;
    commitWarmup();
});

function syncParamsUI() {
    // Restore the persisted session limits into the page. advancedSettings
    // has already been through sanitizeSessionLimits (syncGuardSettings), so
    // these are values the wearer could have typed themselves. All of it is
    // host-only: every one of these numbers describes the WEARER's session,
    // and a remote page shows the host's, so none of them may be supplied
    // out of the partner's own browser.
    if (!isRemotePage) {
        // Seeded here, and only here: a remote page keeps the factory pair
        // until the host's telemetry arrives.
        state.lastGoodHrLimits = { minHr: advancedSettings.minHr, maxHr: advancedSettings.maxHr, dualMaxHr: advancedSettings.dualMaxHr };
        const minInput = document.getElementById('minHr');
        const maxInput = document.getElementById('maxHr');
        const dualMaxInput = document.getElementById('dualMaxHr');
        if (minInput) minInput.value = String(advancedSettings.minHr);
        if (maxInput) maxInput.value = String(advancedSettings.maxHr);
        if (dualMaxInput) dualMaxInput.value = String(advancedSettings.dualMaxHr || 125);
        const fixedInput = document.getElementById('paramFixedInput');
        const rangeMinInput = document.getElementById('paramMinInput');
        const rangeMaxInput = document.getElementById('paramMaxInput');
        if (fixedInput) fixedInput.value = String(advancedSettings.durationFixedMinutes);
        if (rangeMinInput) rangeMinInput.value = String(advancedSettings.durationMinMinutes);
        if (rangeMaxInput) rangeMaxInput.value = String(advancedSettings.durationMaxMinutes);
        // The Target Mode and the Endgame Trigger are the WEARER's: a remote
        // page is told neither over the wire, and the timer sub-label reads
        // state.durationMode, so adopting this device's stored mode would
        // have a partner's screen announce Endless while the host runs a
        // Mystery window. A remote page keeps the built-in Mystery / Climax
        // until the host says otherwise, exactly as it did before these
        // values were stored at all.
        state.endgameType = advancedSettings.endgameType;
        highlightEndgameCard(state.endgameType);
        renderModeDetail();
        highlightModeCard();
        state.durationMode = advancedSettings.durationMode;
    }
    setDurationMode(state.durationMode);
    const stallToggle = document.getElementById('stallGuardToggle');
    const stallSec = document.getElementById('stallGuardSecondsInput');
    const decayToggle = document.getElementById('adaptiveDecayToggle');
    const decayCount = document.getElementById('decayEdgeCountInput');
    const decayBpm = document.getElementById('decayBpmInput');
    const decayFloor = document.getElementById('decayFloorInput');
    if (stallToggle) stallToggle.checked = Boolean(advancedSettings.stallGuard);
    if (stallSec) stallSec.value = clampStallGuardSeconds(advancedSettings.stallGuardSeconds);
    const stallPause = document.getElementById('stallPauseSecondsInput');
    if (stallPause) stallPause.value = clampStallPauseSeconds(advancedSettings.stallPauseSeconds);
    const ceilingSelect = document.getElementById('ceilingBehaviourSelect');
    if (ceilingSelect) ceilingSelect.value = advancedSettings.ceilingBehaviour === 'stop' ? 'stop' : 'crawl';
    const crawlInput = document.getElementById('crawlPercentInput');
    if (crawlInput) crawlInput.value = isRemotePage ? '' : String(clampCrawlPercent(advancedSettings.crawlPercent));
    if (isRemotePage && crawlInput) crawlInput.placeholder = '--';
    const settleInput = document.getElementById('orgasmSettleSecondsInput');
    if (settleInput) settleInput.value = isRemotePage ? '' : String(clampOrgasmSettleSeconds(advancedSettings.orgasmSettleSeconds));
    paintClimaxSettings();
    paintCreepSettings();
    paintSpeedWindow();
    const holdInput = document.getElementById('edgeHoldPercentInput');
    if (holdInput) holdInput.value = isRemotePage ? '' : clampEdgeHoldPercent(advancedSettings.edgeHoldPercent);
    if (isRemotePage && holdInput) holdInput.placeholder = '--';
    if (!isRemotePage) updateEdgeHoldPreview();
    const trainHold = document.getElementById('trainHoldSecondsInput');
    const trainEdges = document.getElementById('trainEdgesInput');
    // On a remote page these belong to the HOST. Writing this browser's own
    // persisted values would show the partner their own Hold / edges while
    // they pace the wearer's session by them; the HTML defaults would be just
    // as wrong. They stay blank until telemetry carries the host's numbers.
    if (trainHold) trainHold.value = isRemotePage ? '' : clampTrainHoldSeconds(advancedSettings.trainHoldSeconds);
    if (trainEdges) trainEdges.value = isRemotePage ? '' : clampTrainEdges(advancedSettings.trainEdges);
    renderCalibration();
    if (isRemotePage) {
        if (trainHold) trainHold.placeholder = '--';
        if (trainEdges) trainEdges.placeholder = '--';
    }
    if (decayToggle) decayToggle.checked = Boolean(advancedSettings.adaptiveDecay);
    paintSpikeBrake();
    paintEdgeRider();
    paintResumeCrawl();
    paintFalseEdgeLoosen();
    if (decayCount) decayCount.value = advancedSettings.decayEdgeCount || 2;
    if (decayBpm) decayBpm.value = advancedSettings.decayBpm || 2;
    if (decayFloor) decayFloor.value = advancedSettings.decayFloor || 105;
    loadHrvSettingsUi();

    const staleInput = document.getElementById('hrStaleSecondsInput');
    const autoResumeToggle = document.getElementById('hrAutoResumeToggle');
    if (staleInput) staleInput.value = clampStaleSeconds(advancedSettings.hrStaleSeconds);
    if (autoResumeToggle) autoResumeToggle.checked = advancedSettings.hrAutoResume !== false;

    paintWarmup();
    paintProportionalCalibration();

    const voiceToggle = document.getElementById('paramVoiceToggle');
    const micToggle = document.getElementById('paramMicToggle');
    if (voiceToggle) voiceToggle.checked = Boolean(advancedSettings.voiceEnabled);
    const linesToggle = document.getElementById('voiceLinesToggle');
    if (linesToggle) linesToggle.checked = advancedSettings.voiceLinesShown !== false;
    setVoiceLinesShown(advancedSettings.voiceLinesShown !== false);
    if (micToggle) micToggle.checked = Boolean(advancedSettings.micEnabled);
    const gateInput = document.getElementById('micGateInput');
    const gateValue = document.getElementById('micGateValue');
    const gate = clampMicGate(advancedSettings.micSensitivityThreshold);
    if (gateInput) gateInput.value = gate;
    if (gateValue) gateValue.textContent = String(gate);
    const boostInput = document.getElementById('micBoostBpmInput');
    const boostValue = document.getElementById('micBoostBpmValue');
    const boostCap = clampMicBoostBpm(advancedSettings.micBoostMaxBpm);
    if (boostInput) boostInput.value = boostCap;
    if (boostValue) boostValue.textContent = String(boostCap);
    populateVoiceSelect();
    renderVoiceCueEditor();
    paintIdlePrompt();
    paintLogicMix();
}

function populateVoiceSelect() {
    const select = document.getElementById('paramVoiceSelect');
    if (!select || !window.speechSynthesis) return;
    const voices = listSpeechVoices();
    const current = advancedSettings.voiceURI || '';
    select.innerHTML = '<option value="">Browser default</option>';
    voices.forEach((voice) => {
        const option = document.createElement('option');
        option.value = voice.voiceURI;
        option.textContent = `${voice.name} (${voice.lang})`;
        if (voice.voiceURI === current) option.selected = true;
        select.appendChild(option);
    });
    if (current && !voices.some((voice) => voice.voiceURI === current)) {
        select.value = '';
    } else {
        select.value = current;
    }
}

if (window.speechSynthesis) {
    populateVoiceSelect();
    window.speechSynthesis.addEventListener('voiceschanged', populateVoiceSelect);
}

document.getElementById('paramVoicePreviewBtn')?.addEventListener('click', () => {
    const sample = 'This is the voice EdgeLoop will use.';
    setMindgamePrompt(sample, true);
    if (!document.getElementById('paramVoiceToggle')?.checked) return;
    speakNow(sample, document.getElementById('paramVoiceSelect')?.value || '');
});

function escapeAttr(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function renderVoiceCueEditor() {
    const root = document.getElementById('voiceCuesList');
    if (!root) return;
    const merged = mergeVoiceCues(advancedSettings.voiceCues);
    let lastGroup = '';
    root.innerHTML = VOICE_CUE_CATALOG.map((cue) => {
        const lines = merged[cue.id] || cue.lines;
        const rows = Math.min(8, Math.max(3, lines.length + 1));
        const group = cue.group || '';
        const heading = group && group !== lastGroup
            ? `<p class="text-[9px] uppercase tracking-wider text-purple-400 font-bold pt-1">${escapeAttr(group)}</p>`
            : '';
        lastGroup = group;
        return `${heading}<div class="space-y-0.5">
            <div class="flex justify-between items-center gap-2">
              <label class="text-[9px] text-slate-400 font-semibold" for="voiceCue-${cue.id}">${escapeAttr(cue.label)} <span class="text-slate-600 font-mono">(${lines.length === 0 ? 'muted' : lines.length})</span></label>
              <button type="button" data-voice-preview="${cue.id}" class="text-[9px] text-purple-300 hover:underline cursor-pointer">Speak</button>
            </div>
            <textarea id="voiceCue-${cue.id}" data-voice-cue="${cue.id}" rows="${rows}" class="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[10px] text-slate-200 outline-none focus:border-purple-500 font-mono leading-snug">${escapeAttr(lines.join('\n'))}</textarea>
        </div>`;
    }).join('');
    const interval = document.getElementById('voiceEncourageSecondsInput');
    if (interval) interval.value = clampEncourageSeconds(advancedSettings.voiceEncourageSeconds);
}

// Reads the phrase editor WITHOUT committing it: Speak, Preview and both
// exports only look at what is typed. Only Apply (and Import / Reset, which
// the user confirms) writes these into advancedSettings, so closing the modal
// with the X discards phrase edits like every other control in it.
function readVoiceCuesFromForm() {
    const raw = {};
    document.querySelectorAll('[data-voice-cue]').forEach((el) => {
        raw[el.getAttribute('data-voice-cue')] = el.value;
    });
    const intervalEl = document.getElementById('voiceEncourageSecondsInput');
    return {
        cues: Object.keys(raw).length > 0 ? mergeVoiceCues(raw) : null,
        encourageSeconds: intervalEl ? clampEncourageSeconds(intervalEl.value) : null
    };
}

// The phrases as they stand right now: what is typed in the editor when it is
// on screen, otherwise what is saved.
function currentVoiceCues() {
    const form = readVoiceCuesFromForm();
    return {
        cues: form.cues || mergeVoiceCues(advancedSettings.voiceCues),
        encourageSeconds: form.encourageSeconds ?? clampEncourageSeconds(advancedSettings.voiceEncourageSeconds)
    };
}

document.getElementById('voiceCuesList')?.addEventListener('click', (e) => {
    const btn = e.target?.closest?.('[data-voice-preview]');
    if (!btn) return;
    const { text } = resolveVoiceCue(currentVoiceCues().cues, btn.getAttribute('data-voice-preview'), sessionVoiceVars());
    if (!text) return;
    setMindgamePrompt(text, true);
    if (!document.getElementById('paramVoiceToggle')?.checked) return;
    speakNow(text, document.getElementById('paramVoiceSelect')?.value || '');
});

document.getElementById('voiceCuesResetBtn')?.addEventListener('click', () => {
    if (!confirm('Restore the factory phrases for all cues? Every custom line you wrote is lost.')) return;
    advancedSettings.voiceCues = mergeVoiceCues({});
    advancedSettings.voiceEncourageSeconds = clampEncourageSeconds(advancedSettings.voiceEncourageSeconds);
    renderVoiceCueEditor();
    if (isRemoteMirror) {
        sendPeerCommand({
            type: 'SET_SETTINGS',
            settings: {
                voiceCues: advancedSettings.voiceCues,
                voiceEncourageSeconds: advancedSettings.voiceEncourageSeconds
            }
        });
        return;
    }
    if (isRemotePage) return;
    if (!persistSettings()) alert('The phrases were reset, but the browser refused to save them (storage full or unavailable).');
});

function downloadNamedText(filename, body, mime = 'application/json') {
    const blob = new Blob([body], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

document.getElementById('voiceCuesExportBtn')?.addEventListener('click', () => {
    const live = currentVoiceCues();
    const payload = {
        voiceCues: serializeVoiceCues(live.cues),
        voiceEncourageSeconds: live.encourageSeconds
    };
    downloadNamedText('edgeloop_voice_cues.json', JSON.stringify(payload, null, 2));
});

document.getElementById('voiceCuesImportFile')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => {
        alert('That file could not be read. Nothing was changed.');
    };
    reader.onload = (evt) => {
        const parsed = parseVoiceCuesText(String(evt.target.result || ''));
        if (parsed.error === 'header') {
            alert(`"${parsed.header}" is not a phrase section EdgeLoop knows, so nothing was imported. Sections are # edge, # encourage, # forceOrgasm, # cameEarly and the other cue names (upper or lower case).`);
            return;
        }
        if (parsed.error === 'preamble') {
            // Filing a title or a note as a phrase would replace a whole
            // bank with it and then speak it at the wearer, so the file is
            // refused and the offending line is named.
            alert(`"${parsed.line}" sits above the first # section, so EdgeLoop cannot tell which cue it belongs to and nothing was imported. Put every phrase under a section header (# edge, # encourage, ...), or start the file with "// " to make that line a comment.`);
            return;
        }
        if (parsed.error || !parsed.cues || Object.keys(parsed.cues).length === 0) {
            alert('That file did not look like an EdgeLoop phrase list. Use Export phrases, a settings backup, or a text file with # edge / # encourage sections.');
            return;
        }
        // Start from what is on screen so phrase edits made before the import
        // are not lost, then let the file win for the cues it carries.
        const live = currentVoiceCues();
        advancedSettings.voiceCues = applyImportedCues(live.cues, parsed.cues);
        const nextEncourage = parsed.encourageSeconds ?? live.encourageSeconds;
        const timerChanged = nextEncourage !== live.encourageSeconds;
        advancedSettings.voiceEncourageSeconds = nextEncourage;
        renderVoiceCueEditor();
        const phrasePatch = {
            voiceCues: advancedSettings.voiceCues,
            voiceEncourageSeconds: advancedSettings.voiceEncourageSeconds
        };
        const saved = isRemoteMirror
            ? (sendPeerCommand({ type: 'SET_SETTINGS', settings: phrasePatch }), true)
            : (!isRemotePage && persistSettings());
        alert(voiceImportAlert(describeImport(parsed.cues), { saved, timerChanged }));
    };
    reader.readAsText(file);
    e.target.value = '';
});

document.getElementById('paramVoiceSelect')?.addEventListener('change', (e) => {
    advancedSettings.voiceURI = e.target.value;
});

// Endgame selection inside Session Setup
const paramEndgameCards = document.querySelectorAll('.param-endgame-card');
// Also used to paint the restored Endgame Trigger on boot (syncParamsUI).
function highlightEndgameCard(type) {
    paramEndgameCards.forEach(c => {
        const bold = c.querySelector('.font-bold');
        if (c.getAttribute('data-endgame') === type) {
            c.className = "param-endgame-card h-full text-left p-2 rounded-xl bg-purple-950/20 border border-purple-800 hover:border-purple-600 transition cursor-pointer flex flex-col justify-between";
            if (bold) bold.className = "font-bold text-[11px] text-purple-300";
        } else {
            c.className = "param-endgame-card h-full text-left p-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition cursor-pointer flex flex-col justify-between";
            if (bold) bold.className = "font-bold text-[11px] text-slate-200";
        }
    });
}
paramEndgameCards.forEach(card => {
    card.addEventListener('click', () => {
        state.endgameType = card.getAttribute('data-endgame');
        highlightEndgameCard(state.endgameType);
        persistSessionLimits(true);
    });
});

// Browsers only grant the microphone (and an unmuted AudioContext) inside a
// user gesture, so a persisted mic setting is never started on load: the
// cockpit shows a "Tap to re-enable microphone" control instead.
const micReenableBtn = document.getElementById('micReenableBtn');
function showMicReenable(visible) {
    micReenableBtn?.classList.toggle('hidden', !visible);
}
micReenableBtn?.addEventListener('click', () => { applyMicSetting(true); });

// Must run from a click handler (see startMicMonitor).
async function applyMicSetting(enabled) {
    advancedSettings.micEnabled = Boolean(enabled);
    const badge = document.getElementById('micActiveBadge');
    showMicReenable(false);
    if (!enabled) {
        stopMicMonitor(state);
        state.isTestingMic = false;
        badge?.classList.add('hidden');
        clearMicBoost(state);
        paintMicMeter(0);
        return;
    }
    try {
        await startMicMonitor(state, { onLost: handleMicLost });
        badge?.classList.remove('hidden');
        paintMicMeter(0);
        startMicMeterLoop();
    } catch (e) {
        advancedSettings.micEnabled = false;
        const toggle = document.getElementById('paramMicToggle');
        if (toggle) toggle.checked = false;
        badge?.classList.add('hidden');
        alert('Microphone permission denied or unavailable in this browser.');
    }
}

// Slider values are a PREVIEW for the meter and only while Session Setup
// is on screen. Dismissing the modal without Apply leaves the dragged
// value in the DOM, and the engine must never see it.
function paramsModalOpen() {
    // closeModal() hides the overlay and leaves the modal body as it was,
    // so the body's own class is not evidence that Setup is on screen.
    if (!overlay || overlay.classList.contains('hidden')) return false;
    return Boolean(modals.Params) && !modals.Params.classList.contains('hidden');
}

function liveMicGate() {
    const fromSlider = paramsModalOpen() ? document.getElementById('micGateInput')?.value : null;
    if (fromSlider !== undefined && fromSlider !== null && fromSlider !== '') {
        return clampMicGate(fromSlider);
    }
    return clampMicGate(advancedSettings.micSensitivityThreshold);
}

function liveMicBoostCap() {
    const fromSlider = paramsModalOpen() ? document.getElementById('micBoostBpmInput')?.value : null;
    if (fromSlider !== undefined && fromSlider !== null && fromSlider !== '') {
        return clampMicBoostBpm(fromSlider);
    }
    return clampMicBoostBpm(advancedSettings.micBoostMaxBpm);
}

function paintMicMeter(level) {
    const bar = document.getElementById('micLevelBar');
    const label = document.getElementById('micLevelLabel');
    const badge = document.getElementById('micActiveBadge');
    const gate = liveMicGate();
    const cap = liveMicBoostCap();
    const value = Number.isFinite(level) ? Math.max(0, Math.min(100, level)) : 0;
    const boost = micBoostFromLevel(value, gate, cap);
    const gated = value >= gate;
    if (bar) {
        bar.style.width = `${value}%`;
        bar.className = `h-full transition-[width] duration-75 ${gated ? 'bg-emerald-400' : 'bg-slate-600'}`;
    }
    if (label) {
        if (!state.micAnalyser) {
            label.textContent = 'Tap Test, then make noise. Toys should stay below the gate.';
            label.className = 'text-[9px] font-mono text-slate-500';
        } else if (boost > 0) {
            label.textContent = `Voice ${value} — +${boost} BPM toward the edge (max ${cap}).`;
            label.className = 'text-[9px] font-mono text-rose-300';
        } else if (gated) {
            label.textContent = `Voice ${value} — above gate ${gate}, extra BPM is 0.`;
            label.className = 'text-[9px] font-mono text-emerald-300';
        } else {
            label.textContent = `Level ${value} — below gate ${gate}. Toys/noise ignored.`;
            label.className = 'text-[9px] font-mono text-slate-400';
        }
    }
    // The meter only paints. state.micBoost is owned by the once-a-second
    // session tick, so a ~60 Hz animation frame can never re-enter the
    // engine or move the toys between heart-rate readings.

    // The badge reports what updateEngine actually added, never this
    // meter's own preview: the meter repaints ~60 times a second and would
    // otherwise claim a push the engine is suppressing.
    const applied = Number.isFinite(state.micApplied) ? state.micApplied : 0;
    if (badge && (advancedSettings.micEnabled || state.isTestingMic) && state.micAnalyser) {
        badge.classList.remove('hidden');
        if (applied > 0) {
            badge.textContent = `MIC +${applied}`;
            badge.className = 'text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-950/80 border border-rose-700 text-rose-300 ml-1';
        } else {
            badge.textContent = 'MIC LISTEN';
            badge.className = 'text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-700 text-emerald-300 ml-1';
        }
    } else if (badge) {
        // Test microphone with the toggle off used to leave MIC LISTEN lit
        // on the cockpit for the rest of the session.
        badge.classList.add('hidden');
    }
    renderMicProcessingNote();
}

// Tell the wearer when the browser refused to switch its audio processing
// off: their gate is then calibrated against a signal the browser is
// already flattening, which means something different.
function renderMicProcessingNote() {
    const note = document.getElementById('micProcessingNote');
    if (!note) return;
    const report = state.micProcessing;
    if (!state.micAnalyser || !report || report.clean) {
        note.classList.add('hidden');
        note.textContent = '';
        return;
    }
    note.textContent = report.message;
    note.classList.remove('hidden');
}

// A microphone that goes away mid-session is reported, never swallowed.
function handleMicLost(message) {
    advancedSettings.micEnabled = false;
    const toggle = document.getElementById('paramMicToggle');
    if (toggle) toggle.checked = false;
    document.getElementById('micActiveBadge')?.classList.add('hidden');
    state.isTestingMic = false;
    clearMicBoost(state);
    paintMicMeter(0);
    showMicReenable(true);
    // An advisory: nothing is moving because of this. It must never replace a
    // safety report (a motor that may still be running, a lost pulse) that is
    // already on the banner - it is appended to it instead.
    showAlertBanner(message, { severity: 'advisory', source: 'mic' });
}

function startMicMeterLoop() {
    if (state.micAnimId) cancelAnimationFrame(state.micAnimId);
    const tick = () => {
        paintMicMeter(sampleMicLevel(state));
        state.micAnimId = requestAnimationFrame(tick);
    };
    tick();
}

function updateEdgeHoldPreview() {
    const preview = document.getElementById('edgeHoldPreview');
    if (!preview) return;
    const limits = readHrLimits();
    const typedMax = limits.maxHr;
    // The percentage applies to the WORKING ceiling, which is what the
    // engine, the HOLD TO badge and the guards use. Previewing it against
    // the typed Climax HR promised a mark the session never pulls back at
    // (dual-stim dampening and decay are on by default).
    const max = workingCeiling(limits.minHr, typedMax).maxHr;
    const pct = clampEdgeHoldPercent(document.getElementById('edgeHoldPercentInput')?.value);
    preview.textContent = describeEdgeHoldPreview({
        typedMaxHr: typedMax,
        workingMaxHr: max,
        minHr: limits.minHr,
        holdPercent: pct
    });
}

document.getElementById('edgeHoldPercentInput')?.addEventListener('input', updateEdgeHoldPreview);

document.getElementById('paramMicTestBtn')?.addEventListener('click', async () => {
    try {
        state.isTestingMic = true;
        await startMicMonitor(state, { onLost: handleMicLost });
        document.getElementById('micActiveBadge')?.classList.remove('hidden');
        paintMicMeter(0);
        startMicMeterLoop();
    } catch (e) {
        state.isTestingMic = false;
        paintMicMeter(0);
        alert('Microphone permission denied or unavailable in this browser.');
    }
});

document.getElementById('micGateInput')?.addEventListener('input', (e) => {
    const gate = clampMicGate(e.target.value);
    const disp = document.getElementById('micGateValue');
    if (disp) disp.textContent = String(gate);
    paintMicMeter(sampleMicLevel(state));
});

document.getElementById('micBoostBpmInput')?.addEventListener('input', (e) => {
    const cap = clampMicBoostBpm(e.target.value);
    const disp = document.getElementById('micBoostBpmValue');
    if (disp) disp.textContent = String(cap);
    paintMicMeter(sampleMicLevel(state));
});

function paintClimaxSettings() {
    const drive = climaxDrive();
    const set = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.value = value;
    };
    set('forceSpeedSelect', drive.forceSpeed);
    set('forceStrokeSelect', drive.forceStroke);
    set('forceSpeedPercentInput', drive.forceSpeedPercent);
    set('forceStrokeMinInput', drive.forceStrokeMin);
    set('forceStrokeMaxInput', drive.forceStrokeMax);
    set('climaxSpeedSelect', drive.climaxSpeed);
    set('climaxStrokeSelect', drive.climaxStroke);
    set('climaxSpeedPercentInput', drive.climaxSpeedPercent);
    set('climaxStrokeMinInput', drive.climaxStrokeMin);
    set('climaxStrokeMaxInput', drive.climaxStrokeMax);
    set('climaxExitSelect', drive.climaxExit);
    const custom = document.getElementById('climaxCustomToggle');
    const mirror = document.getElementById('cameEarlyMirrorToggle');
    const forceAdvanced = document.getElementById('forceAdvancedToggle');
    const climaxAdvanced = document.getElementById('climaxAdvancedToggle');
    if (custom) custom.checked = drive.climaxCustom;
    if (mirror) mirror.checked = drive.cameEarlyMirrors;
    if (forceAdvanced) forceAdvanced.checked = drive.forceAdvanced;
    if (climaxAdvanced) climaxAdvanced.checked = drive.climaxAdvanced;
    document.getElementById('climaxCustomFields')?.classList.toggle('hidden', !drive.climaxCustom);
    document.getElementById('forceBasicFields')?.classList.toggle('hidden', drive.forceAdvanced);
    document.getElementById('forceAdvancedFields')?.classList.toggle('hidden', !drive.forceAdvanced);
    document.getElementById('climaxBasicFields')?.classList.toggle('hidden', drive.climaxAdvanced);
    document.getElementById('climaxAdvancedFields')?.classList.toggle('hidden', !drive.climaxAdvanced);
    const confirmCameEarly = document.getElementById('cameEarlyConfirmToggle');
    if (confirmCameEarly && document.activeElement !== confirmCameEarly) {
        confirmCameEarly.checked = advancedSettings.cameEarlyConfirm !== false;
    }
}

document.getElementById('climaxExitSelect')?.addEventListener('change', (e) => {
    if (isRemoteViewer || isRemoteController) return;
    const exit = e.target.value === 'drop' ? 'drop' : 'ease';
    if (isRemoteMirror) {
        sendPeerCommand({ type: 'SET_SETTINGS', settings: { climaxExit: exit } });
        return;
    }
    advancedSettings.climaxExit = exit;
    persistSettings();
});

document.getElementById('climaxCustomToggle')?.addEventListener('change', () => {
    document.getElementById('climaxCustomFields')?.classList.toggle('hidden', document.getElementById('climaxCustomToggle')?.checked !== true);
});
document.getElementById('forceAdvancedToggle')?.addEventListener('change', () => {
    const on = document.getElementById('forceAdvancedToggle')?.checked === true;
    document.getElementById('forceAdvancedFields')?.classList.toggle('hidden', !on);
    document.getElementById('forceBasicFields')?.classList.toggle('hidden', on);
});
document.getElementById('climaxAdvancedToggle')?.addEventListener('change', () => {
    const on = document.getElementById('climaxAdvancedToggle')?.checked === true;
    document.getElementById('climaxAdvancedFields')?.classList.toggle('hidden', !on);
    document.getElementById('climaxBasicFields')?.classList.toggle('hidden', on);
});

document.getElementById('recapSaveBtn')?.addEventListener('click', () => {
    if (isRemoteMirror || isRemoteController) {
        sendPeerCommand({ type: 'SAVE_THRESHOLDS' });
        const el = document.getElementById('sessionRecapStats');
        if (el) el.textContent += ' · Asked the host to save.';
        return;
    }
    const ok = saveLiveCalibrationValues();
    const el = document.getElementById('sessionRecapStats');
    if (el && state.recap) {
        paintRecap();
        el.textContent += ok ? ' · Thresholds saved.' : ' · Nothing new to save.';
    }
});

document.getElementById('recapLogBtn')?.addEventListener('click', () => {
    if (isRemotePage) return;
    downloadLiveCalibrationLog();
});

// What Apply sends to the host. The host keeps only the keys this role may
// change, so a partner's copy of the stall guard never leaves this page.
function collectRemoteSetup() {
    saveHrvSettingsUi();
    const voiceForm = currentVoiceCues();
    return {
        stallGuard: document.getElementById('stallGuardToggle')?.checked ?? true,
        stallGuardSeconds: document.getElementById('stallGuardSecondsInput')?.value,
        stallPauseSeconds: document.getElementById('stallPauseSecondsInput')?.value,
        ceilingBehaviour: document.getElementById('ceilingBehaviourSelect')?.value === 'stop' ? 'stop' : 'crawl',
        crawlPercent: document.getElementById('crawlPercentInput')?.value,
        orgasmSettleSeconds: document.getElementById('orgasmSettleSecondsInput')?.value,
        forceSpeed: document.getElementById('forceSpeedSelect')?.value,
        forceStroke: document.getElementById('forceStrokeSelect')?.value,
        forceAdvanced: document.getElementById('forceAdvancedToggle')?.checked === true,
        forceSpeedPercent: document.getElementById('forceSpeedPercentInput')?.value,
        forceStrokeMin: document.getElementById('forceStrokeMinInput')?.value,
        forceStrokeMax: document.getElementById('forceStrokeMaxInput')?.value,
        climaxCustom: document.getElementById('climaxCustomToggle')?.checked === true,
        climaxSpeed: document.getElementById('climaxSpeedSelect')?.value,
        climaxStroke: document.getElementById('climaxStrokeSelect')?.value,
        climaxAdvanced: document.getElementById('climaxAdvancedToggle')?.checked === true,
        climaxSpeedPercent: document.getElementById('climaxSpeedPercentInput')?.value,
        climaxStrokeMin: document.getElementById('climaxStrokeMinInput')?.value,
        climaxStrokeMax: document.getElementById('climaxStrokeMaxInput')?.value,
        climaxExit: document.getElementById('climaxExitSelect')?.value,
        cameEarlyMirrors: document.getElementById('cameEarlyMirrorToggle')?.checked === true,
        cameEarlyConfirm: document.getElementById('cameEarlyConfirmToggle')?.checked !== false,
        edgeHoldPercent: document.getElementById('edgeHoldPercentInput')?.value,
        adaptiveDecay: document.getElementById('adaptiveDecayToggle')?.checked ?? true,
        spikeBrake: document.getElementById('spikeBrakeToggle')?.checked !== false,
        spikeBrakeNearPercent: document.getElementById('spikeBrakeNearInput')?.value,
        spikeBrakeHorizon: document.getElementById('spikeBrakeHorizonInput')?.value,
        spikeBrakeFloorPercent: document.getElementById('spikeBrakeFloorInput')?.value,
        edgeRiderHoldPercent: document.getElementById('edgeRiderHoldInput')?.value,
        edgeRiderPushCap: document.getElementById('edgeRiderPushInput')?.value,
        resumeCrawl: document.getElementById('resumeCrawlToggle')?.checked !== false,
        resumeCrawlSeconds: document.getElementById('resumeCrawlSecondsInput')?.value,
        falseEdgeLoosen: document.getElementById('falseEdgeLoosenToggle')?.checked !== false,
        falseEdgeWindowMinutes: document.getElementById('falseEdgeWindowInput')?.value,
        falseEdgeStep: document.getElementById('falseEdgeStepInput')?.value,
        falseEdgeHrCap: document.getElementById('falseEdgeHrCapInput')?.value,
        falseEdgeHrvCap: document.getElementById('falseEdgeHrvCapInput')?.value,
        decayEdgeCount: document.getElementById('decayEdgeCountInput')?.value,
        decayBpm: document.getElementById('decayBpmInput')?.value,
        decayFloor: document.getElementById('decayFloorInput')?.value,
        hrStaleSeconds: document.getElementById('hrStaleSecondsInput')?.value,
        hrAutoResume: document.getElementById('hrAutoResumeToggle')?.checked ?? true,
        warmupMinutes: document.getElementById('warmupInput')?.value,
        warmupEnabled: document.getElementById('warmupToggle')?.checked === true,
        voiceEnabled: document.getElementById('paramVoiceToggle')?.checked ?? false,
        voiceLinesShown: document.getElementById('voiceLinesToggle')?.checked !== false,
        voiceURI: document.getElementById('paramVoiceSelect')?.value || '',
        voiceCues: voiceForm.cues,
        voiceEncourageSeconds: voiceForm.encourageSeconds,
        micEnabled: document.getElementById('paramMicToggle')?.checked ?? false,
        micSensitivityThreshold: document.getElementById('micGateInput')?.value,
        micBoostMaxBpm: document.getElementById('micBoostBpmInput')?.value,
        trainHoldSeconds: document.getElementById('trainHoldSecondsInput')?.value,
        trainEdges: document.getElementById('trainEdgesInput')?.value,
        speedSlowest: document.getElementById('speedSlowestInput')?.value,
        speedFastest: document.getElementById('speedFastestInput')?.value,
        hrvEnabled: advancedSettings.hrvEnabled,
        hrvWindowSeconds: advancedSettings.hrvWindowSeconds,
        hrvThresholdPercent: advancedSettings.hrvThresholdPercent,
        hrvSustainSeconds: advancedSettings.hrvSustainSeconds,
        hrvBaselineSeconds: advancedSettings.hrvBaselineSeconds,
        hrvBaselineMs: advancedSettings.hrvBaselineMs,
        hrvWeight: advancedSettings.hrvWeight,
        hrvCombine: advancedSettings.hrvCombine,
        hrvDirection: advancedSettings.hrvDirection,
        hrvStrongAlonePercent: advancedSettings.hrvStrongAlonePercent,
        hrvSlightHrPercent: advancedSettings.hrvSlightHrPercent,
        hrvSlightHrvPercent: advancedSettings.hrvSlightHrvPercent,
        hrvBaselineDrift: advancedSettings.hrvBaselineDrift !== false,
        hrvDriftMinutes: advancedSettings.hrvDriftMinutes,
        ...sessionLimitsPayload()
    };
}

// Apply Session Setup
document.getElementById('applyParamsBtn')?.addEventListener('click', async () => {
    if (isRemoteMirror || isRemoteController) {
        if (state.remoteSetupSeen) sendPeerCommand({ type: 'SET_SETTINGS', settings: collectRemoteSetup() });
        closeModal();
        return;
    }
    advancedSettings.stallGuard = document.getElementById('stallGuardToggle')?.checked ?? true;
    advancedSettings.stallGuardSeconds = clampStallGuardSeconds(document.getElementById('stallGuardSecondsInput')?.value);
    advancedSettings.stallPauseSeconds = clampStallPauseSeconds(document.getElementById('stallPauseSecondsInput')?.value);
    advancedSettings.ceilingBehaviour = document.getElementById('ceilingBehaviourSelect')?.value === 'stop' ? 'stop' : 'crawl';
    advancedSettings.crawlPercent = clampCrawlPercent(document.getElementById('crawlPercentInput')?.value);
    advancedSettings.orgasmSettleSeconds = clampOrgasmSettleSeconds(document.getElementById('orgasmSettleSecondsInput')?.value);
    Object.assign(advancedSettings, sanitizeClimaxDrive({
        forceSpeed: document.getElementById('forceSpeedSelect')?.value,
        forceStroke: document.getElementById('forceStrokeSelect')?.value,
        forceAdvanced: document.getElementById('forceAdvancedToggle')?.checked === true,
        forceSpeedPercent: document.getElementById('forceSpeedPercentInput')?.value,
        forceStrokeMin: document.getElementById('forceStrokeMinInput')?.value,
        forceStrokeMax: document.getElementById('forceStrokeMaxInput')?.value,
        climaxCustom: document.getElementById('climaxCustomToggle')?.checked === true,
        climaxSpeed: document.getElementById('climaxSpeedSelect')?.value,
        climaxStroke: document.getElementById('climaxStrokeSelect')?.value,
        climaxAdvanced: document.getElementById('climaxAdvancedToggle')?.checked === true,
        climaxSpeedPercent: document.getElementById('climaxSpeedPercentInput')?.value,
        climaxStrokeMin: document.getElementById('climaxStrokeMinInput')?.value,
        climaxStrokeMax: document.getElementById('climaxStrokeMaxInput')?.value,
        climaxExit: document.getElementById('climaxExitSelect')?.value,
        cameEarlyMirrors: document.getElementById('cameEarlyMirrorToggle')?.checked === true
    }));
    const cameEarlyConfirm = document.getElementById('cameEarlyConfirmToggle');
    if (cameEarlyConfirm) advancedSettings.cameEarlyConfirm = cameEarlyConfirm.checked === true;
    advancedSettings.edgeHoldPercent = clampEdgeHoldPercent(document.getElementById('edgeHoldPercentInput')?.value);
    advancedSettings.adaptiveDecay = document.getElementById('adaptiveDecayToggle')?.checked ?? true;
    const spikeBox = document.getElementById('spikeBrakeToggle');
    if (spikeBox) advancedSettings.spikeBrake = spikeBox.checked !== false;
    advancedSettings.spikeBrakeNearPercent = sanitizeSetting('spikeBrakeNearPercent', document.getElementById('spikeBrakeNearInput')?.value);
    advancedSettings.spikeBrakeHorizon = sanitizeSetting('spikeBrakeHorizon', document.getElementById('spikeBrakeHorizonInput')?.value);
    advancedSettings.spikeBrakeFloorPercent = sanitizeSetting('spikeBrakeFloorPercent', document.getElementById('spikeBrakeFloorInput')?.value);
    advancedSettings.edgeRiderHoldPercent = sanitizeSetting('edgeRiderHoldPercent', document.getElementById('edgeRiderHoldInput')?.value);
    advancedSettings.edgeRiderPushCap = sanitizeSetting('edgeRiderPushCap', document.getElementById('edgeRiderPushInput')?.value);
    const resumeBox = document.getElementById('resumeCrawlToggle');
    if (resumeBox) advancedSettings.resumeCrawl = resumeBox.checked !== false;
    advancedSettings.resumeCrawlSeconds = sanitizeSetting('resumeCrawlSeconds', document.getElementById('resumeCrawlSecondsInput')?.value);
    const falseBox = document.getElementById('falseEdgeLoosenToggle');
    if (falseBox) advancedSettings.falseEdgeLoosen = falseBox.checked !== false;
    advancedSettings.falseEdgeWindowMinutes = sanitizeSetting('falseEdgeWindowMinutes', document.getElementById('falseEdgeWindowInput')?.value);
    advancedSettings.falseEdgeStep = sanitizeSetting('falseEdgeStep', document.getElementById('falseEdgeStepInput')?.value);
    advancedSettings.falseEdgeHrCap = sanitizeSetting('falseEdgeHrCap', document.getElementById('falseEdgeHrCapInput')?.value);
    advancedSettings.falseEdgeHrvCap = sanitizeSetting('falseEdgeHrvCap', document.getElementById('falseEdgeHrvCapInput')?.value);
    advancedSettings.decayEdgeCount = parseInt(document.getElementById('decayEdgeCountInput')?.value, 10) || 2;
    advancedSettings.decayBpm = parseInt(document.getElementById('decayBpmInput')?.value, 10) || 2;
    advancedSettings.decayFloor = parseInt(document.getElementById('decayFloorInput')?.value, 10) || 105;
    advancedSettings.hrStaleSeconds = clampStaleSeconds(document.getElementById('hrStaleSecondsInput')?.value);
    advancedSettings.hrAutoResume = document.getElementById('hrAutoResumeToggle')?.checked ?? true;
    saveHrvSettingsUi();
    renderHrvSettingsVisibility();
    syncWatchdogSettings();
    const warmupParsed = parseInt(document.getElementById('warmupInput')?.value, 10);
    advancedSettings.warmupMinutes = Number.isFinite(warmupParsed) ? warmupParsed : 5;
    advancedSettings.warmupEnabled = document.getElementById('warmupToggle')?.checked === true && advancedSettings.warmupMinutes > 0;
    advancedSettings.voiceEnabled = document.getElementById('paramVoiceToggle')?.checked ?? false;
    advancedSettings.voiceLinesShown = document.getElementById('voiceLinesToggle')?.checked !== false;
    setVoiceLinesShown(advancedSettings.voiceLinesShown);
    advancedSettings.voiceURI = document.getElementById('paramVoiceSelect')?.value || '';
    const voiceForm = currentVoiceCues();
    advancedSettings.voiceCues = voiceForm.cues;
    advancedSettings.voiceEncourageSeconds = voiceForm.encourageSeconds;
    if (!advancedSettings.voiceEnabled) cancelSpeech();
    const micOn = document.getElementById('paramMicToggle')?.checked ?? false;
    advancedSettings.micSensitivityThreshold = clampMicGate(document.getElementById('micGateInput')?.value);
    advancedSettings.micBoostMaxBpm = clampMicBoostBpm(document.getElementById('micBoostBpmInput')?.value);
    syncGuardSettings();
    const micWasOn = Boolean(state.micAnalyser);
    // Only (re)start the monitor when the setting changed: the button click
    // that submits the form is the user gesture the microphone needs.
    if (micOn !== micWasOn) {
        await applyMicSetting(micOn);
    } else {
        advancedSettings.micEnabled = micOn;
        if (!micOn) showMicReenable(false);
    }
    paintIdlePrompt();

    persistSettings();
    closeModal();
    updateEngine();
    syncTelemetry();
});

// A <label> wrapping a display:none file input is not in the tab order and
// answers no key, so Import could only be reached with a mouse. The labels
// carry role="button" and tabindex="0" in the markup; this opens the picker
// on Enter and Space, which is what a button does.
document.querySelectorAll('[data-file-label]').forEach((label) => {
    label.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
        e.preventDefault();
        document.getElementById(label.dataset.fileLabel)?.click();
    });
});

// Export & Import Settings. The file shape, every clamp on the way in and
// every sentence the user reads live in backup.js; this side only reads the
// stores, offers the file and routes each restored piece home.
function paintExportNotice(notice) {
    const el = document.getElementById('exportKeyNotice');
    if (!el) return;
    el.textContent = notice.message;
    el.className = `text-[9px] leading-snug ${notice.tone === 'warn' ? 'text-rose-300' : 'text-slate-400'}`;
}

document.getElementById('exportSettingsBtn')?.addEventListener('click', () => {
    // The panel promises the phrase lists, so export what the Audio & Mic tab
    // currently shows (a backup is a copy, so this commits nothing).
    const live = currentVoiceCues();
    const includeKey = document.getElementById('exportIncludeKey')?.checked === true;
    const savedKey = safeGet('handy_connection_key', '') || '';
    const file = buildBackup({
        settings: { ...advancedSettings, voiceCues: live.cues, voiceEncourageSeconds: live.encourageSeconds },
        handyRole: state.handyRole,
        handyMaxCap: state.handyMaxCap,
        handyConnectionKey: savedKey,
        intifaceDevices: safeParse(INTIFACE_STORAGE_KEY, {}),
        tcodeDevices: safeParse(TCODE_STORAGE_KEY, {}),
        ageVerified: safeGet('edgeloop_age_verified') === 'true',
        wizardSeen: safeGet('edgeloop_wizard_seen') === 'true'
    }, { includeKey });
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = backupFilename(file);
    // Painted before the download starts, so "this file CONTAINS your key"
    // is on screen (and announced, the notice is a live region) by the time
    // the save dialog asks where to put it - not after it is already on disk.
    paintExportNotice(describeBackupExport(file, { requestedKey: includeKey, hasSavedKey: savedKey.trim().length > 0 }));
    try {
        a.click();
    } catch (err) {
        // The notice is painted first so the key warning is announced
        // before the file exists; if the download never starts, the claim
        // that it did must not be left on screen.
        paintExportNotice({ tone: 'warn', message: 'The download did not start, so nothing was written. Your browser may be blocking downloads from this page.' });
    } finally {
        URL.revokeObjectURL(url);
    }
});

// Everything an import restores that does not live in advancedSettings. A
// file that carries no key never clears the one saved here: restoring
// settings on a paired machine must not break that pairing. Nothing here
// connects anything - that stays behind the user's own click.
// Returns what the browser refused to save and what the merge had to drop,
// so the import can say so instead of announcing a restore that a reload
// undoes. safeSet reports whether the write landed; a full or blocked store
// is a live condition here, since session history is what fills it.
function applyImportedBackup(result) {
    const unsaved = [];
    if (result.keyPresent) {
        if (!safeSet('handy_connection_key', result.handyConnectionKey)) unsaved.push('key');
        const input = document.getElementById('modalHandyInput');
        if (input) input.value = result.handyConnectionKey;
    }
    if (result.handy.role) {
        // The role buttons own the badge and the button painting, so the
        // restored role is applied the way a tap applies it. The write
        // itself happens inside that handler, so it is verified by reading
        // it back: the role is the setting whose loss is worst of all,
        // because boot writes `primary` over a missing one and hands back a
        // live channel the user did not choose.
        const btnId = { primary: 'handyRolePrimaryBtn', secondary: 'handyRoleSecondaryBtn', off: 'handyRoleOffBtn' }[result.handy.role];
        document.getElementById(btnId)?.click();
        if (safeGet('handy_role', '') !== result.handy.role) unsaved.push('role');
    }
    if (result.handy.maxCap !== null) {
        state.handyMaxCap = result.handy.maxCap;
        if (!safeSet('handy_max_cap', String(result.handy.maxCap))) unsaved.push('cap');
        const slider = document.getElementById('handyCapSlider');
        const capVal = document.getElementById('handyCapVal');
        if (slider) slider.value = String(result.handy.maxCap);
        if (capVal) capVal.textContent = `${result.handy.maxCap}%`;
    }
    let droppedDeviceMaps = 0;
    if (Object.keys(result.devices.intiface).length) {
        const existing = safeParse(INTIFACE_STORAGE_KEY, {});
        droppedDeviceMaps += countDroppedOnMerge(existing, result.devices.intiface);
        if (!safeSet(INTIFACE_STORAGE_KEY, mergeDeviceMaps(existing, result.devices.intiface))) unsaved.push('intiface');
    }
    if (Object.keys(result.devices.tcode).length) {
        const existing = safeParse(TCODE_STORAGE_KEY, {});
        droppedDeviceMaps += countDroppedOnMerge(existing, result.devices.tcode);
        if (!safeSet(TCODE_STORAGE_KEY, mergeDeviceMaps(existing, result.devices.tcode))) unsaved.push('tcode');
    }
    // Only ever set: a file that never passed the age gate must not put the
    // overlay back in front of someone who did.
    let flagsRefused = false;
    if (result.flags.ageVerified && !safeSet('edgeloop_age_verified', 'true')) flagsRefused = true;
    if (result.flags.wizardSeen && !safeSet('edgeloop_wizard_seen', 'true')) flagsRefused = true;
    if (flagsRefused) unsaved.push('flags');
    return { unsaved, droppedDeviceMaps };
}

// How many of the file's Session Setup values are still what the file said
// once the app's own clamps have run. A pair like minHr 5 / maxHr 9999 is
// refused by sanitizeSessionLimits and comes back at the factory numbers,
// and "2 values imported" over two defaults is a count of nothing.
// Key order is not a difference: a backup re-serialised by any tool (jq -S,
// json.dump(sort_keys=True)) has the same values in another order, and
// reporting that as "outside what this app accepts" would be nonsense.
function canonical(value) {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === 'object') {
        return Object.keys(value).sort().reduce((out, key) => { out[key] = canonical(value[key]); return out; }, {});
    }
    return value;
}
const sameValue = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

function countStoredSettings(fileSettings) {
    let kept = 0;
    for (const [name, value] of Object.entries(fileSettings)) {
        if (name === 'voiceCues') {
            // mergeVoiceCues fills in every bank the file did not mention,
            // so only the banks the file DID carry can be compared. A
            // voiceCues that is not an object at all carries no bank and
            // restored nothing; `[].every()` is true, so it has to be
            // rejected before the comparison, not by it.
            if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
            const banks = Object.keys(value);
            // `[].every()` is true, so an empty cue object would count as a
            // restored value while restoring nothing.
            if (!banks.length) continue;
            const live = advancedSettings.voiceCues || {};
            if (banks.every((bank) => sameValue(live[bank], value[bank]))) kept += 1;
            continue;
        }
        if (sameValue(advancedSettings[name], value)) kept += 1;
    }
    return kept;
}

document.getElementById('importConfigFile')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // A restore reaches the motors: it writes the Handy speed cap, sets the
    // channel role, rewrites the stroke envelope and ticks the engine on the
    // same pass. Picking the file is the commit - there is no preview and no
    // undo - so it is not something to do to a session in progress. Measured
    // before this guard: importing a legitimate backup at 120 BPM took both
    // channels from 48% to 100% between one tick and the next.
    if (state.sessionStatus !== 'IDLE') {
        alert('Stop the session first. Restoring a backup changes the Handy speed cap, the channel roles and the stroke range, and those reach the toys the moment the file is read - not something to do mid-session.');
        e.target.value = '';
        return;
    }
    const reader = new FileReader();
    // A file that vanishes or loses its permission between the pick and the
    // read fires `error`, not `load`. Without this the button does nothing
    // at all, which reads as "the app ignored me".
    reader.onerror = () => alert('That file could not be read. Nothing was changed.');
    reader.onload = (evt) => {
        let parsed;
        try {
            parsed = JSON.parse(evt.target.result);
        } catch {
            // Picking the wrong file is the common mistake, so name that
            // case instead of reporting it as a bad backup.
            alert('That file is not JSON, so it is not an EdgeLoop backup. Pick the .json the Backup tab writes with Export.');
            return;
        }
        try {
            const result = readBackup(parsed);
            // describeBackupImport says which way the file is wrong.
            if (!result.ok) { alert(describeBackupImport(result)); return; }
            const existingKey = safeGet('handy_connection_key', '') || '';
            const hadExistingKey = Boolean(existingKey);
            const keyReplaced = result.keyPresent && hadExistingKey && existingKey !== result.handyConnectionKey;
            // An older build merged every unknown top-level field into the
            // settings store, so a connection key could be sitting in there
            // and ride along in every future export. Clear those names out
            // before merging, and never let the file add one back.
            pruneReservedKeys(advancedSettings);
            // What the store held before the merge, so the message can say
            // whether anything actually changed rather than inferring it
            // from how many values came through untouched.
            const settingsBefore = JSON.stringify(advancedSettings);
            Object.assign(advancedSettings, result.settings);
            syncHwEnvelopeInputs();
            syncWatchdogSettings();
            syncGuardSettings();
            // Counted after the clamps, before the write, so the number the
            // user reads is the number that is actually in the store.
            // One comparison: what the file ASKED for against what the
            // store ended up with. A value the app corrected does not match
            // and is reported as corrected, with no second list to keep in
            // step with this one.
            const settingsStored = countStoredSettings(result.requested);
            // Refusals are reported by part name (see RESTORE_PARTS), so the
            // message cannot name a part as lost and as restored at once.
            const unsaved = persistSettings() ? [] : ['settings'];
            syncParamsUI();
            // Before the engine tick, so a restored Handy speed cap reaches
            // the device on the same pass as the settings it came with.
            const applied = applyImportedBackup(result);
            // Repaints the learning line and ticks the engine, so the panel
            // agrees with the offset the engine has just been handed.
            renderLearningStatus();
            alert(describeBackupImport(result, {
                hadExistingKey,
                keyReplaced,
                settingsStored,
                settingsChanged: JSON.stringify(advancedSettings) !== settingsBefore,
                // The numbers themselves, so "the Handy speed cap" does not
                // leave the reader opening the Handy panel to find out what
                // it now is.
                handyCap: result.handy.maxCap,
                handyRole: result.handy.role,
                droppedDeviceMaps: applied.droppedDeviceMaps,
                unsaved: [...unsaved, ...applied.unsaved]
            }));
        } catch (err) {
            alert(`This backup could not be applied: ${err && err.message ? err.message : 'unknown error'}.`);
        }
    };
    reader.readAsText(file);
    // A file input fires no change event for the same file twice: clear it
    // so importing the same backup again (to revert edits) works.
    e.target.value = '';
});

// Partner Tab Switcher
const partnerTab1on1Btn = document.getElementById('partnerTab1on1Btn');
const partnerTabGroupBtn = document.getElementById('partnerTabGroupBtn');
const partner1on1Section = document.getElementById('partner1on1Section');
const partnerGroupSection = document.getElementById('partnerGroupSection');

partnerTab1on1Btn?.addEventListener('click', () => {
    partnerTab1on1Btn.className = "flex-1 py-1.5 rounded-lg bg-purple-600 text-white transition cursor-pointer";
    if (partnerTabGroupBtn) partnerTabGroupBtn.className = "flex-1 py-1.5 rounded-lg text-slate-400 hover:text-white transition cursor-pointer";
    partner1on1Section?.classList.remove('hidden');
    partnerGroupSection?.classList.add('hidden');
});

partnerTabGroupBtn?.addEventListener('click', () => {
    partnerTabGroupBtn.className = "flex-1 py-1.5 rounded-lg bg-purple-600 text-white transition cursor-pointer";
    if (partnerTab1on1Btn) partnerTab1on1Btn.className = "flex-1 py-1.5 rounded-lg text-slate-400 hover:text-white transition cursor-pointer";
    partnerGroupSection?.classList.remove('hidden');
    partner1on1Section?.classList.add('hidden');
});

// BLE modal "Status:" line. tone: 'idle' | 'busy' | 'ok' | 'error'
function setBleStatus(text, tone = 'idle') {
    const el = document.getElementById('modalBleMsg');
    if (!el) return;
    el.textContent = `Status: ${text}`;
    const toneClass = tone === 'ok' ? 'text-emerald-400'
        : tone === 'error' ? 'text-rose-400'
        : tone === 'busy' ? 'text-amber-300'
        : 'text-slate-500';
    el.className = `text-xs leading-snug ${toneClass}`;
}

function bleBatteryLabel() {
    return state.bleBattery !== null && state.bleBattery !== undefined ? `🔋 ${state.bleBattery}%` : null;
}

function bleBadgeName() {
    return state.hrDeviceName ? state.hrDeviceName.split(' ')[0] : 'HR Monitor';
}

// Tell the user why Web Bluetooth is missing instead of a silent failure.
function warnBluetoothUnsupported() {
    if (navigator.bluetooth) return false;
    setBleStatus(describeBluetoothSupport(navigator.userAgent), 'error');
    // The modal status line explains it; the card keeps the source in use.
    if (!state.simEngaged) setBadgeState('Ble', 'disconnected', 'Unsupported');
    return true;
}

// BLE Hardware Scanning

function bleSessionHandlers() {
    return {
            onHrMeasurement: (bpm, info) => {
                recordHrReading(bpm, info ? info.sensorContact : null, Date.now(), info ? info.rrIntervalsMs : null);
            },
            onBatteryLevel: (bat) => {
                state.bleBattery = bat;
                const batEl = document.getElementById('modalBleBatteryDisplay');
                if (batEl) {
                    batEl.textContent = `Battery: ${bat}%`;
                    batEl.classList.remove('hidden');
                }
                if (isBleConnected()) setBadgeState('Ble', 'connected', bleBadgeName(), bleBatteryLabel());
            },
            onReconnecting: (attempt, maxAttempts) => {
                setBadgeState('Ble', 'connecting', `Reconnecting ${attempt}/${maxAttempts}...`);
                setBleStatus(`Link dropped, reconnecting (attempt ${attempt} of ${maxAttempts})...`, 'busy');
            },
            onReconnected: () => {
                setBadgeState('Ble', 'connected', bleBadgeName(), bleBatteryLabel());
                setBleStatus(`Reconnected to ${state.hrDeviceName || 'the sensor'}.`, 'ok');
            },
            onDisconnected: ({ intentional, attempts }) => {
                const name = state.hrDeviceName || 'Heart-rate monitor';
                state.bleBattery = null;
                resetHrvTracker(hrvTracker);
                setBadgeState('Ble', 'disconnected', intentional ? 'Disconnected' : 'Lost');
                const gattHint = 'Turn the sensor off and on, or forget it in the computer\'s Bluetooth list and pair it again. A reboot is not required.';
                setBleStatus(intentional ? 'Disconnected.' : `${name} dropped and did not answer ${attempts} reconnect attempts. ${gattHint}`, intentional ? 'idle' : 'error');
                document.getElementById('modalBleDisconnectBtn')?.classList.add('hidden');
                document.getElementById('modalBleBatteryDisplay')?.classList.add('hidden');
                const devName = document.getElementById('modalBleDeviceName');
                if (devName) devName.textContent = 'No device paired';
                document.getElementById('hrContactHint')?.classList.add('hidden');
                state.hrNoContact = false;
                if (!state.simEngaged) {
                    document.getElementById('hrWarningTag')?.classList.remove('hidden');
                    state.hrReadingSeen = false;
                    paintLiveHr();
                }
                const sessionLive = state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN';
                if (intentional) {
                    if (sessionLive) triggerDisconnectAlert(`${name} (heart-rate monitor) was disconnected. Motors paused for safety.`, 'hr-link');
                } else {
                    const silentMs = Math.max(0, Date.now() - (hrWatchdog.lastValidAt || Date.now()));
                    triggerDisconnectAlert(`${name} (heart-rate monitor) dropped and did not answer ${attempts} reconnect attempts; no reading for ${Math.round(silentMs / 1000)} s. Motors paused for safety. Turn the sensor off and on, or forget it in the computer's Bluetooth list and pair it again. A reboot is not required.`, 'hr-link');
                    // A drop is a signal loss too: once the sensor is paired
                    // again and readings return, the session may auto-resume.
                    if (sessionLive && state.sessionStatus === 'PAUSED') {
                        state.hrSignalPaused = true;
                        state.hrSignalState = 'stale';
                        state.hrSignalSilentMs = silentMs;
                        renderHrSignal({ status: 'stale', noContact: false, sinceValidMs: silentMs });
                    }
                }
                if (!intentional) scheduleBleAuto();
                syncTelemetry();
            }
    };
}

let bleAutoTimer = null;
let bleAutoStopped = false;
let bleAutoAttempt = 0;

function clearBleAuto() {
    if (bleAutoTimer) clearTimeout(bleAutoTimer);
    bleAutoTimer = null;
}

function noteBleLinked(dev) {
    bleAutoAttempt = 0;
    clearBleAuto();
    state.hrDeviceName = dev.name || 'Bluetooth HR Monitor';
    const devName = document.getElementById('modalBleDeviceName');
    if (devName) devName.textContent = state.hrDeviceName;
    document.getElementById('modalBleDisconnectBtn')?.classList.remove('hidden');
    setBadgeState('Ble', 'connected', bleBadgeName(), bleBatteryLabel());
    setBleStatus(`Connected to ${state.hrDeviceName}.`, 'ok');
    document.getElementById('hrWarningTag')?.classList.add('hidden');
    document.getElementById('simActiveTag')?.classList.add('hidden');
    state.simEngaged = false;
    state.hrReadingSeen = false;
    paintLiveHr();
    hrWatchdog.reset(Date.now());
    state.hrNoContact = false;
    document.getElementById('hrContactHint')?.classList.add('hidden');
    closeModal();
    checkReadiness();
    syncTelemetry();
}

function scheduleBleAuto() {
    if (isRemotePage || bleAutoStopped || state.simEngaged || isBleConnected()) return;
    clearBleAuto();
    bleAutoAttempt += 1;
    const delay = nextRetryDelayMs(bleAutoAttempt);
    bleAutoTimer = setTimeout(() => { tryPermittedBle().catch(() => {}); }, delay);
}

async function tryPermittedBle() {
    if (isRemotePage || bleAutoStopped || state.simEngaged || isBleConnected() || isBleReconnecting()) return false;
    const dev = await reconnectPermittedHeartRate(bleSessionHandlers());
    if (dev) {
        noteBleLinked(dev);
        return true;
    }
    if (!bleAutoStopped && !isBleConnected()) scheduleBleAuto();
    return false;
}

document.getElementById('modalBleScanBtn')?.addEventListener('click', async () => {
    if (warnBluetoothUnsupported()) return;
    bleAutoStopped = false;
    try {
        setBadgeState('Ble', 'connecting', 'Scanning...');
        setBleStatus('Connecting. If the browser asks, pick the sensor that is advertising the Heart Rate service.', 'busy');
        const dev = await connectBleHeartRate(bleSessionHandlers());
        bleAutoStopped = false;
        noteBleLinked(dev);
    } catch (e) {
        const described = describeBleError(e);
        setBleStatus(described.message, described.kind === 'cancelled' ? 'idle' : 'error');
        if (isBleConnected()) {
            // The chooser was closed before anything changed: the previous
            // sensor is still linked and keeps its badge.
            setBadgeState('Ble', 'connected', bleBadgeName(), bleBatteryLabel());
        } else {
            // A re-scan drops the previous link before subscribing to the new
            // sensor, so a failure here leaves no pulse source at all, unless
            // the simulator is engaged and keeps driving the session.
            if (state.simEngaged) setBadgeState('Ble', 'connected', 'Simulator', null);
            else setBadgeState('Ble', 'disconnected', described.kind === 'cancelled' ? 'Disconnected' : 'Failed');
            document.getElementById('modalBleDisconnectBtn')?.classList.add('hidden');
            document.getElementById('modalBleBatteryDisplay')?.classList.add('hidden');
            const devName = document.getElementById('modalBleDeviceName');
            if (devName) devName.textContent = 'No device paired';
            if (!state.simEngaged) {
                document.getElementById('hrWarningTag')?.classList.remove('hidden');
                state.hrReadingSeen = false;
                paintLiveHr();
                if (state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN') {
                    triggerDisconnectAlert(`${state.hrDeviceName || 'Heart-rate monitor'} was released for a new pairing that failed (${described.message}). Motors paused for safety.`, 'hr-link');
                }
            }
            checkReadiness();
            syncTelemetry();
        }
    }
});
document.getElementById('modalBleDisconnectBtn')?.addEventListener('click', () => {
    bleAutoStopped = true;
    clearBleAuto();
    disconnectBle();
});

// Manual Simulation
const modalSimSlider = document.getElementById('modalSimHrSlider');
const modalSimVal = document.getElementById('modalSimHrVal');
modalSimSlider?.addEventListener('input', (e) => {
    const val = parseInt(e.target.value, 10);
    if (modalSimVal) modalSimVal.textContent = `${val} BPM`;
    if (state.simEngaged) recordHrReading(val, true);
});

document.getElementById('modalEngageSimBtn')?.addEventListener('click', () => {
    bleAutoStopped = true;
    clearBleAuto();
    // A real sensor still linked would fight the slider: drop it quietly.
    disconnectBle({ silent: true });
    state.simEngaged = true;
    state.hrDeviceName = 'Simulator';
    hrWatchdog.reset(Date.now());
    renderHrSignal(null);
    // A session the watchdog paused stays paused: the slider's first sample
    // is not a returning pulse, the user presses RESUME when ready.
    if (state.hrSignalPaused) holdAfterSignalReturn();
    recordHrReading(parseInt(modalSimSlider?.value || 70, 10), true);
    document.getElementById('simActiveTag')?.classList.remove('hidden');
    document.getElementById('hrWarningTag')?.classList.add('hidden');
    document.getElementById('modalBleDisconnectBtn')?.classList.add('hidden');
    setBadgeState('Ble', 'connected', 'Simulator', null);
    closeModal();
    checkReadiness();
    updateEngine();
    syncTelemetry();
});

// The Handy Connection
const handyInput = document.getElementById('modalHandyInput');
if (handyInput) handyInput.value = safeGet('handy_connection_key', '') || '';
let handyConnectedLabel = 'The Handy';

// Modal "Status:" line. tone: 'idle' | 'busy' | 'ok' | 'error'
function setHandyStatus(text, tone = 'idle') {
    const el = document.getElementById('modalHandyMsg');
    if (!el) return;
    el.textContent = `Status: ${text}`;
    const toneClass = tone === 'ok' ? 'text-emerald-400'
        : tone === 'error' ? 'text-rose-400'
        : tone === 'busy' ? 'text-amber-300'
        : 'text-slate-500';
    el.className = `text-xs ${toneClass}`;
}

function handyBatteryLabel() {
    return state.handyBattery !== null && state.handyBattery !== undefined ? `🔋 ${state.handyBattery}%` : null;
}

const HANDY_CONN_SELECTED = 'py-1.5 rounded-lg bg-rose-600 text-white font-bold text-xs transition cursor-pointer';
const HANDY_CONN_IDLE = 'py-1.5 rounded-lg bg-slate-800 text-slate-400 font-bold text-xs hover:text-white transition cursor-pointer';

function paintHandyConnection() {
    const status = getHandyConnectionStatus();
    const pref = status.preference;
    const buttons = [
        ['handyConnAuto', 'auto'],
        ['handyConnNewer', 'newer'],
        ['handyConnLegacy', 'legacy']
    ];
    for (const [id, mode] of buttons) {
        const btn = document.getElementById(id);
        if (btn) btn.className = mode === pref ? HANDY_CONN_SELECTED : HANDY_CONN_IDLE;
    }
    const line = document.getElementById('handyConnectionStatus');
    const error = document.getElementById('handyConnectionError');
    const card = document.getElementById('badgeHandyConnection');
    let text = 'Automatic. The choice is made when the Handy connects.';
    let cardText = '';
    if (!handyConnected) {
        if (pref === 'newer') text = 'Newer, chosen by you. It is tried when the Handy connects.';
        else if (pref === 'legacy') text = 'Legacy, chosen by you. The older connection is used when the Handy connects.';
    } else if (status.refused) {
        text = pref === 'newer' ? 'Newer was refused. The pattern is using the older connection until you choose again.' : 'The connection in use is the older one.';
    } else if (status.active === 'v3') {
        text = pref === 'newer'
            ? 'Newer, chosen by you. Range and pattern are separate strokes.'
            : 'Automatic chose Newer. Range and pattern are separate strokes.';
        cardText = 'Newer';
    } else if (status.active === 'v2') {
        text = pref === 'legacy'
            ? 'Legacy, chosen by you. Range and speed buttons are ignored. The power button still pauses.'
            : 'Automatic chose Legacy. Range and speed buttons are ignored. The power button still pauses.';
        cardText = 'Legacy';
    } else if (pref === 'legacy') {
        text = 'Legacy, chosen by you.';
        cardText = 'Legacy';
    } else {
        text = pref === 'newer' ? 'Checking the newer connection.' : 'Checking which connection this Handy can use.';
    }
    if (line) line.textContent = text;
    if (error) {
        if (status.refused) {
            error.textContent = status.refused.message;
            error.classList.remove('hidden');
        } else {
            error.textContent = '';
            error.classList.add('hidden');
        }
    }
    if (card) {
        const label = status.refused ? 'Newer refused' : cardText;
        card.textContent = label;
        card.classList.toggle('hidden', !handyConnected || !label);
        card.classList.toggle('text-rose-300', Boolean(status.refused));
        card.classList.toggle('text-slate-500', !status.refused);
    }
}

async function chooseHandyConnection(mode) {
    advancedSettings.handyConnection = mode;
    setHandyConnectionPreference(mode);
    persistSettings();
    paintHandyConnection();
    if (!handyConnected) return;
    await redecideStrokeControl();
    paintHandyConnection();
}

document.getElementById('handyConnectionInfoBtn')?.addEventListener('click', () => {
    const info = document.getElementById('handyConnectionInfo');
    const btn = document.getElementById('handyConnectionInfoBtn');
    if (!info) return;
    const open = info.classList.toggle('hidden') === false;
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
});
document.getElementById('handyConnAuto')?.addEventListener('click', () => { chooseHandyConnection('auto'); });
document.getElementById('handyConnNewer')?.addEventListener('click', () => { chooseHandyConnection('newer'); });
document.getElementById('handyConnLegacy')?.addEventListener('click', () => { chooseHandyConnection('legacy'); });
paintHandyConnection();

function paintProportionalCalibration() {
    const toggle = document.getElementById('proportionalCalibrationToggle');
    if (toggle && document.activeElement !== toggle) toggle.checked = advancedSettings.proportionalCalibration === true;
}

function paintNumber(id, value) {
    const el = document.getElementById(id);
    if (!el || document.activeElement === el || value === undefined || value === null) return;
    el.value = String(value);
}

function paintSpikeBrake() {
    const toggle = document.getElementById('spikeBrakeToggle');
    if (toggle && document.activeElement !== toggle) toggle.checked = advancedSettings.spikeBrake !== false;
    const knobs = document.getElementById('spikeBrakeKnobs');
    if (knobs) knobs.classList.toggle('hidden', advancedSettings.spikeBrake === false);
    paintNumber('spikeBrakeNearInput', advancedSettings.spikeBrakeNearPercent);
    paintNumber('spikeBrakeHorizonInput', advancedSettings.spikeBrakeHorizon);
    paintNumber('spikeBrakeFloorInput', advancedSettings.spikeBrakeFloorPercent);
}

function paintEdgeRider() {
    paintNumber('edgeRiderHoldInput', advancedSettings.edgeRiderHoldPercent);
    paintNumber('edgeRiderPushInput', advancedSettings.edgeRiderPushCap);
}

function paintResumeCrawl() {
    const toggle = document.getElementById('resumeCrawlToggle');
    if (toggle && document.activeElement !== toggle) toggle.checked = advancedSettings.resumeCrawl !== false;
    const knobs = document.getElementById('resumeCrawlKnobs');
    if (knobs) knobs.classList.toggle('hidden', advancedSettings.resumeCrawl === false);
    paintNumber('resumeCrawlSecondsInput', advancedSettings.resumeCrawlSeconds);
}

function paintFalseEdgeLoosen() {
    const toggle = document.getElementById('falseEdgeLoosenToggle');
    if (toggle && document.activeElement !== toggle) toggle.checked = advancedSettings.falseEdgeLoosen !== false;
    const knobs = document.getElementById('falseEdgeKnobs');
    if (knobs) knobs.classList.toggle('hidden', advancedSettings.falseEdgeLoosen === false);
    paintNumber('falseEdgeWindowInput', advancedSettings.falseEdgeWindowMinutes);
    paintNumber('falseEdgeStepInput', advancedSettings.falseEdgeStep);
    paintNumber('falseEdgeHrCapInput', advancedSettings.falseEdgeHrCap);
    paintNumber('falseEdgeHrvCapInput', advancedSettings.falseEdgeHrvCap);
}

function paintHrvDrift() {
    const toggle = document.getElementById('hrvBaselineDriftToggle');
    if (toggle && document.activeElement !== toggle) toggle.checked = advancedSettings.hrvBaselineDrift !== false;
    const knobs = document.getElementById('hrvDriftKnobs');
    if (knobs) knobs.classList.toggle('hidden', advancedSettings.hrvBaselineDrift === false);
    paintNumber('hrvDriftMinutesInput', advancedSettings.hrvDriftMinutes);
}

function commitGuardSetting(patch) {
    if (isRemoteViewer || isRemoteController) return;
    if (isRemoteMirror) {
        sendPeerCommand({ type: 'SET_SETTINGS', settings: patch });
        return;
    }
    Object.assign(advancedSettings, patch);
    persistSettings();
    updateEngine();
    syncTelemetry();
}

function bindGuardNumber(id, name) {
    document.getElementById(id)?.addEventListener('change', (e) => {
        const value = sanitizeSetting(name, e.target.value);
        e.target.value = String(value);
        commitGuardSetting({ [name]: value });
    });
}

function paintLogicMix() {
    const el = document.getElementById('logicMixNote');
    if (!el) return;
    const notes = [];
    const decayBox = document.getElementById('adaptiveDecayToggle');
    const decayOn = decayBox ? decayBox.checked === true : advancedSettings.adaptiveDecay !== false;
    const liveOn = Boolean(liveCalibration.enabled);
    if (decayOn && liveOn) {
        notes.push('Not recommended to mix ceiling decay with Live Edge. Decay lowers the line while Live Edge is learning it.');
    }
    const creepOn = advancedSettings.intensityCreep === true;
    const stopNear = advancedSettings.creepStopNear === true;
    const riding = state.teaseMode === 'edgerider' || state.activeMode === 'edgerider';
    if (creepOn && !stopNear && (liveOn || riding)) {
        notes.push('Not recommended: creep keeps adding up to the line. Stop within holds the last stretch.');
    }
    el.textContent = notes.join(' ');
    el.classList.toggle('hidden', notes.length === 0);
}

document.getElementById('adaptiveDecayToggle')?.addEventListener('change', () => paintLogicMix());

document.getElementById('proportionalCalibrationToggle')?.addEventListener('change', (e) => {
    if (isRemoteViewer || isRemoteController) return;
    const on = e.target.checked === true;
    if (isRemoteMirror) {
        sendPeerCommand({ type: 'SET_SETTINGS', settings: { proportionalCalibration: on } });
        return;
    }
    advancedSettings.proportionalCalibration = on;
    persistSettings();
    paintLogicMix();
});
document.getElementById('proportionalCalibrationInfoBtn')?.addEventListener('click', () => {
    const info = document.getElementById('proportionalCalibrationInfo');
    const btn = document.getElementById('proportionalCalibrationInfoBtn');
    if (!info) return;
    const open = info.classList.toggle('hidden') === false;
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
});
paintProportionalCalibration();

document.getElementById('spikeBrakeToggle')?.addEventListener('change', (e) => {
    const on = e.target.checked !== false;
    document.getElementById('spikeBrakeKnobs')?.classList.toggle('hidden', !on);
    commitGuardSetting({ spikeBrake: on });
});
paintSpikeBrake();
paintEdgeRider();
bindGuardNumber('spikeBrakeNearInput', 'spikeBrakeNearPercent');
bindGuardNumber('spikeBrakeHorizonInput', 'spikeBrakeHorizon');
bindGuardNumber('spikeBrakeFloorInput', 'spikeBrakeFloorPercent');
bindGuardNumber('edgeRiderHoldInput', 'edgeRiderHoldPercent');
bindGuardNumber('edgeRiderPushInput', 'edgeRiderPushCap');

document.getElementById('resumeCrawlToggle')?.addEventListener('change', (e) => {
    const on = e.target.checked !== false;
    document.getElementById('resumeCrawlKnobs')?.classList.toggle('hidden', !on);
    commitGuardSetting({ resumeCrawl: on });
});
paintResumeCrawl();
bindGuardNumber('resumeCrawlSecondsInput', 'resumeCrawlSeconds');

document.getElementById('falseEdgeLoosenToggle')?.addEventListener('change', (e) => {
    const on = e.target.checked !== false;
    document.getElementById('falseEdgeKnobs')?.classList.toggle('hidden', !on);
    commitGuardSetting({ falseEdgeLoosen: on });
});
paintFalseEdgeLoosen();
bindGuardNumber('falseEdgeWindowInput', 'falseEdgeWindowMinutes');
bindGuardNumber('falseEdgeStepInput', 'falseEdgeStep');
bindGuardNumber('falseEdgeHrCapInput', 'falseEdgeHrCap');
bindGuardNumber('falseEdgeHrvCapInput', 'falseEdgeHrvCap');

document.getElementById('hrvBaselineDriftToggle')?.addEventListener('change', (e) => {
    const on = e.target.checked !== false;
    document.getElementById('hrvDriftKnobs')?.classList.toggle('hidden', !on);
    commitGuardSetting({ hrvBaselineDrift: on });
});
paintHrvDrift();
bindGuardNumber('hrvDriftMinutesInput', 'hrvDriftMinutes');

// A stroke read back from The Handy that differs from what EdgeLoop sent:
// the wearer changed it with up/down. Move the session range limits by the
// same amount and return null, so the driver sends EdgeLoop's stroke placed
// in the new range rather than holding the device's own range.
function adoptHandyStroke(device, sent) {
    if (!handyButtonsWatched()) return null;
    const before = currentStroke(handySession);
    adoptDeviceRange(handySession, device, sent);
    logHandyEvent({ kind: 'range-adopted', source: 'hamp', device, sent, reason: `${before.min}-${before.max} -> ${handySession.stroke.min}-${handySession.stroke.max}` });
    renderHandySession();
    if (!isRemotePage) updateEngine();
    return null;
}

// Beat sync: the HSP window is the range in force with the end-stop margin.
// Returns the window the device should hold for the new session range.
function adoptHandyHspStroke(device, sent) {
    if (!handyButtonsWatched()) return null;
    const before = currentStroke(handySession);
    adoptDeviceRange(handySession, device, sent);
    logHandyEvent({ kind: 'range-adopted', source: 'beat-sync', device, sent, reason: `${before.min}-${before.max} -> ${handySession.stroke.min}-${handySession.stroke.max}` });
    renderHandySession();
    const w = handyHspWindow();
    if (!isRemotePage) updateEngine();
    return applyEndMargin(normalizeSlideRange(w.envMin, w.envMax, w.envMin, w.envMax), w.endMargin);
}

// A HAMP speed read back that differs from what EdgeLoop sent: left/right.
function adoptHandySpeed(device, sent) {
    if (!handyButtonsWatched()) return;
    const mapped = intensityForDeviceSpeed({
        lastSent: sent,
        device,
        current: currentIntensity(handySession),
        slowest: advancedSettings.speedSlowest,
        fastest: advancedSettings.speedFastest
    });
    if (!mapped) return;
    clearIntensityCreep();
    setSessionIntensity(handySession, mapped.intensity);
    logHandyEvent({ kind: 'intensity-adopted', source: 'hamp', device, sent });
    renderHandySession();
    if (!isRemotePage) updateEngine();
}

// Beat sync: left/right changed the playback rate away from 1.
function adoptHandyRate(rate) {
    if (!handyButtonsWatched()) return;
    const mapped = intensityForPlaybackRate({ rate, current: currentIntensity(handySession) });
    if (!mapped) return;
    clearIntensityCreep();
    setSessionIntensity(handySession, mapped.intensity);
    logHandyEvent({ kind: 'intensity-adopted', source: 'beat-sync', device: rate });
    renderHandySession();
    if (!isRemotePage) updateEngine();
}

// A pause the wearer asked for, from the on-screen pause button or the
// Handy power button. When Live Edge Calibration is on, the pause is also
// the missed-edge feedback, tuned once here. Resuming never tunes: by then
// the heart rate has started to recover.
function notePauseForLiveCalibration(source) {
    if (isRemotePage) return;
    if (!liveCalibrationActive(liveCalibration, state.activeMode)) return;
    markLiveEdge(source === 'power' ? 'power-pause' : 'pause');
}

// The Handy power button's single click: pause a running session, or resume
// a paused one. Same loop as the on-screen pause button.
let lastHandyPowerAt = 0;
async function handyPowerButton(origin = 'hamp') {
    if (isRemotePage) return;
    const now = Date.now();
    // A press and its short-press report can both arrive.
    if (now - lastHandyPowerAt < 1200) return;
    lastHandyPowerAt = now;
    logHandyEvent({ kind: 'power-button-session', origin, status: state.sessionStatus });
    if (state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN') {
        if (pauseSession('Paused.', 'power')) noteSessionPause('power');
    } else if (state.sessionStatus === 'PAUSED') {
        if (handyBeatSyncWanted()) {
            const ready = await handyHsp.prepare(handyHspWindow());
            if (!ready.ok) {
                triggerDisconnectAlert(ready.reason || 'Beat sync could not start. Switch it off to play the script as a rhythm.', 'beat-sync');
                checkReadiness();
                return;
            }
        }
        const started = startOrResumeSession();
        if (!started && handyHsp?.owns()) releaseHandyHsp();
    } else {
        return;
    }
    checkReadiness();
    syncTelemetry();
    updateEngine();
}

// The Handy action button (the one that enters the device's built-in
// patterns). Power still pauses. This button does what Edged does, including
// the smaller Live Edge tune, then the driver returns the device to the
// session stroke. A press and its mode read can both arrive.
let lastHandyPatternAt = 0;
function handyPatternButton() {
    if (isRemotePage) return;
    const now = Date.now();
    if (now - lastHandyPatternAt < 1200) return;
    lastHandyPatternAt = now;
    document.getElementById('edgedBtn')?.click();
}

function handyButtonsWatched() {
    return state.sessionStatus === 'RUNNING' || state.sessionStatus === 'PAUSED' || state.sessionStatus === 'RAMPDOWN';
}

setHandyHandlers({
    onBattery: (level) => {
        if (!handyConnected) return;
        state.handyBattery = level;
        setBadgeState('Handy', 'connected', 'The Handy', handyBatteryLabel());
    },
    onDeviceStroke: (device, sent) => adoptHandyStroke(device, sent),
    onDeviceSpeed: (device, sent) => adoptHandySpeed(device, sent),
    deviceButtonsWatched: () => handyButtonsWatched(),
    onPatternMode: () => { handyPatternButton(); },
    onPowerButton: (action) => handyPowerButton(action === 'resume' ? 'hamp-resume' : 'hamp-pause'),
    sessionPaused: () => state.sessionStatus === 'PAUSED',
    onLog: (entry) => logHandyEvent(entry),
    getAppId: () => resolveApplicationId(safeGet(HANDY_APP_ID_STORAGE_KEY, '') || ''),
    hspOwns: () => Boolean(handyHsp && handyHsp.owns()),
    isSessionActive: () => state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN',
    onError: (message) => {
        if (!handyConnected) return;
        if (message) {
            const short = message.length > 70 ? `${message.slice(0, 67)}...` : message;
            setHandyStatus(`API error: ${short}`, 'error');
            setBadgeState('Handy', 'warning', 'API Error', handyBatteryLabel());
        } else {
            setHandyStatus(handyConnectedLabel, 'ok');
            setBadgeState('Handy', 'connected', 'The Handy', handyBatteryLabel());
        }
    },
    onOffline: (reason) => {
        state.handyBattery = null;
        setHandyStatus('Offline', 'error');
        setBadgeState('Handy', 'disconnected', 'Offline');
        document.getElementById('modalHandyDisconnectBtn')?.classList.add('hidden');
        // Pauses the session and issues a stop to every other toy.
        triggerDisconnectAlert(reason || 'The Handy went offline. Motors paused for safety.', 'handy');
        if (!handyAutoStopped) scheduleHandyAuto();
    },
    // Something the device told us that is worth reading and is not a fault.
    onNotice: (message) => {
        if (!handyConnected || !message) return;
        setHandyStatus(message, 'busy');
        paintHandyConnection();
    },
    // Not gated on handyConnected: the Disconnect and offline paths drop the
    // link before their stop resolves, and an unconfirmed stop there is the
    // one thing the user must hear about.
    onStopUnconfirmed: (message) => {
        setHandyStatus(message, 'error');
        setBadgeState('Handy', handyConnected ? 'warning' : 'disconnected', 'Stop unconfirmed', handyConnected ? handyBatteryLabel() : null);
        triggerDisconnectAlert(`The Handy did not confirm a stop and may still be moving: check the device. (${message})`, 'handy-stop');
    },
    onStrokeControl: () => { paintHandyConnection(); }
});

// One connect at a time; a second click while a key is being verified is ignored.
let handyConnectInFlight = false;
let handyAutoTimer = null;
let handyAutoStopped = false;
let handyAutoAttempt = 0;

function clearHandyAuto() {
    if (handyAutoTimer) clearTimeout(handyAutoTimer);
    handyAutoTimer = null;
}

function scheduleHandyAuto() {
    if (isRemotePage || handyAutoStopped || handyConnected) return;
    clearHandyAuto();
    handyAutoAttempt += 1;
    const delay = nextRetryDelayMs(handyAutoAttempt);
    handyAutoTimer = setTimeout(() => { connectSavedHandy({ automatic: true }).catch(() => {}); }, delay);
}

async function connectSavedHandy({ automatic = false } = {}) {
    const key = (handyInput?.value || safeGet('handy_connection_key', '') || '').trim();
    if (!key || handyConnectInFlight || (automatic && handyAutoStopped)) return false;
    handyConnectInFlight = true;
    const wasConnected = handyConnected;
    if (!automatic) {
        setHandyStatus(wasConnected ? 'Verifying the key, then stopping the connected Handy...' : 'Connecting...', 'busy');
        setBadgeState('Handy', 'connecting', wasConnected ? 'Reconnecting...' : 'Connecting...');
    } else {
        setBadgeState('Handy', 'connecting', 'Reconnecting...');
    }
    try {
        const result = await connectHandy(key);
        handyAutoAttempt = 0;
        clearHandyAuto();
        handyAutoStopped = false;
        state.handyBattery = result.battery;
        handyConnectedLabel = result.description ? `Connected (${result.description})` : 'Connected';
        setHandyStatus(handyConnectedLabel, 'ok');
        setBadgeState('Handy', 'connected', 'The Handy', handyBatteryLabel());
        document.getElementById('modalHandyDisconnectBtn')?.classList.remove('hidden');
        await redecideStrokeControl();
        paintHandyConnection();
        if (!automatic) closeModal();
        syncTelemetry();
        return true;
    } catch (e) {
        const message = e && e.message ? e.message : 'Connection failed';
        if (handyConnected) {
            setHandyStatus(`${message} The current connection is unchanged.`, 'error');
            setBadgeState('Handy', 'connected', 'The Handy', handyBatteryLabel());
        } else {
            state.handyBattery = null;
            setHandyStatus(automatic ? `Reconnecting failed. Trying again. ${message}` : message, 'error');
            setBadgeState('Handy', 'disconnected', 'Offline');
            if (wasConnected) triggerDisconnectAlert('The Handy connection was lost while reconnecting. Motors paused for safety.', 'handy');
            if (!handyAutoStopped) scheduleHandyAuto();
        }
        return false;
    } finally {
        handyConnectInFlight = false;
    }
}

document.getElementById('modalHandyConnectBtn')?.addEventListener('click', async () => {
    const key = handyInput?.value.trim() || '';
    if (!key) {
        setHandyStatus('Enter your Handy Connection Key first.', 'error');
        return;
    }
    handyAutoStopped = false;
    safeSet('handy_connection_key', key);
    await connectSavedHandy({ automatic: false });
});

document.getElementById('modalHandyDisconnectBtn')?.addEventListener('click', async () => {
    handyAutoStopped = true;
    clearHandyAuto();
    // The link drops at once; the verified stop it sends is awaited so the
    // modal can say whether the device confirmed it.
    const stopped = disconnectHandy();
    state.handyBattery = null;
    setHandyStatus('Stopping the device...', 'busy');
    setBadgeState('Handy', 'disconnected', 'Stopping...');
    document.getElementById('modalHandyDisconnectBtn')?.classList.add('hidden');
    triggerDisconnectAlert("The Handy disconnected.", 'handy');
    const ok = await stopped.catch(() => false);
    // Reconnected meanwhile: the new link owns the modal and the badge.
    if (handyConnected) return;
    if (ok) {
        setHandyStatus('Offline', 'idle');
        setBadgeState('Handy', 'disconnected', 'Disconnected');
    } else {
        setHandyStatus('Disconnected, but the stop was not confirmed: check that The Handy is not moving.', 'error');
        setBadgeState('Handy', 'disconnected', 'Stop unconfirmed');
    }
    paintHandyConnection();
});

// Best effort: a keepalive stop to The Handy when the page goes away or is
// frozen. The motor is driven through the cloud and cannot notice that the
// app is gone, so this is the only stop it would ever get.
window.addEventListener('pagehide', () => { stopHandyOnUnload(); handyHsp?.stopOnUnload(); });
document.addEventListener('freeze', () => { stopHandyOnUnload(); handyHsp?.stopOnUnload(); });

// Intiface Central WebSocket. The driver reports its state through
// onStatus; the modal label, the summary badge and the buttons follow it.
const intifaceStatusColors = {
    offline: 'text-rose-400',
    connecting: 'text-amber-400',
    handshake: 'text-amber-400',
    connected: 'text-emerald-400',
    error: 'text-rose-400'
};

function renderIntifaceStatus(status) {
    const label = document.getElementById('modalIntifaceStatusText');
    if (label) {
        label.textContent = status.text;
        label.className = `text-[10px] font-mono text-right max-w-[60%] break-words ${intifaceStatusColors[status.state] || 'text-slate-400'}`;
    }
    const connectBtn = document.getElementById('modalIntifaceConnectBtn');
    const disconnectBtn = document.getElementById('modalIntifaceDisconnectBtn');
    const rescanBtn = document.getElementById('modalIntifaceRescanBtn');
    const busy = status.state === 'connecting' || status.state === 'handshake';
    const connected = status.state === 'connected';
    if (connectBtn) {
        connectBtn.disabled = busy;
        connectBtn.classList.toggle('opacity-50', busy);
        connectBtn.classList.toggle('cursor-not-allowed', busy);
        connectBtn.classList.toggle('hidden', connected);
        connectBtn.textContent = busy ? 'Connecting...' : 'Connect';
    }
    disconnectBtn?.classList.toggle('hidden', !(connected || busy));
    rescanBtn?.classList.toggle('hidden', !connected);
    renderIntifaceSummaryBadge();
}

document.getElementById('modalIntifaceConnectBtn')?.addEventListener('click', () => {
    const url = document.getElementById('modalIntifaceUrl')?.value.trim() || DEFAULT_INTIFACE_URL;
    connectIntifaceServer(url, {
        onStatus: renderIntifaceStatus,
        onDevicesChanged: () => {
            renderIntifaceDevices();
            syncTelemetry();
        },
        onError: () => {
            // The status label already carries the text; a failed connect
            // attempt must not pause a session running on other hardware.
        },
        onClose: ({ wasConnected, assignedDevices, intentional }) => {
            renderIntifaceDevices();
            syncTelemetry();
            if (!wasConnected || assignedDevices === 0) return;
            const toys = `${assignedDevices} assigned toy${assignedDevices === 1 ? '' : 's'}`;
            triggerDisconnectAlert(intentional
                ? `Intiface Central disconnected with ${toys} in use. Motors paused for safety.`
                : `Intiface Central connection lost: ${toys} unreachable. Motors paused for safety.`, 'intiface');
        }
    });
});
document.getElementById('modalIntifaceDisconnectBtn')?.addEventListener('click', () => disconnectIntiface());
document.getElementById('modalIntifaceRescanBtn')?.addEventListener('click', () => {
    rescanIntiface();
    renderIntifaceDevices();
});
document.getElementById('modalIntifaceSaveBtn')?.addEventListener('click', () => {
    const btn = document.getElementById('modalIntifaceSaveBtn');
    const saved = saveIntifaceConfig();
    if (btn) {
        btn.textContent = saved ? 'Saved' : 'Could not save (storage full or blocked)';
        setTimeout(() => { btn.textContent = 'Save & Apply Configuration'; }, 1500);
    }
    renderIntifaceSummaryBadge();
    syncTelemetry();
    if (saved) setTimeout(closeModal, 600);
});

// Best effort: stop every Intiface toy when the page goes away.
window.addEventListener('pagehide', () => { stopAllIntiface(); });

window.setDeviceRole = (devIdx, axisIdx, role) => {
    setAxisRole(devIdx, axisIdx, role, { envelope: { min: advancedSettings.handyHwMin, max: advancedSettings.handyHwMax } });
    renderIntifaceDevices();
    syncTelemetry();
};

window.setDeviceCap = (devIdx, axisIdx, val) => {
    setAxisMaxCap(devIdx, axisIdx, parseInt(val, 10));
    const el = document.getElementById(`capVal_${devIdx}_${axisIdx}`);
    if (el) el.textContent = `${val}%`;
    syncTelemetry();
};

window.setDeviceInvert = (devIdx, axisIdx, checked) => {
    setAxisInvert(devIdx, axisIdx, Boolean(checked));
};

window.setDeviceVibeMode = (devIdx, axisIdx, mode) => {
    setAxisVibeMode(devIdx, axisIdx, { mode });
    renderIntifaceDevices();
};

window.setDevicePulsePeriod = (devIdx, axisIdx, val) => {
    setAxisVibeMode(devIdx, axisIdx, { periodMs: parseInt(val, 10) });
};

window.setDeviceReverseOnEdge = (devIdx, checked) => {
    setDeviceRotation(devIdx, { reverseOnEdge: Boolean(checked) });
};

window.setDeviceAlternate = (devIdx, val) => {
    setDeviceRotation(devIdx, { alternateSeconds: parseInt(val, 10) || 0 });
};

window.testAxis = (devIdx, axisIdx) => testSingleAxis(devIdx, axisIdx);

function escapeHtml(text) {
    return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderIntifaceDevices() {
    const list = document.getElementById('modalIntifaceList');
    if (!list) return;
    if (intifaceDevices.size === 0) {
        let hint = 'Connect to Intiface server to detect your toys.';
        if (isIntifaceConnected()) {
            hint = isIntifaceScanning()
                ? 'Scanning... Power on your toys.'
                : 'No toys found. Power them on and tap Re-Scan Toys.';
        }
        list.innerHTML = `<div class="p-3 bg-slate-950 rounded-xl border border-slate-800 text-slate-500 text-xs italic text-center">${hint}</div>`;
        renderIntifaceSummaryBadge();
        return;
    }
    list.innerHTML = '';
    intifaceDevices.forEach((dev, devIdx) => {
        const item = document.createElement('div');
        item.className = 'p-2.5 bg-slate-950 rounded-xl border border-slate-800 space-y-2 text-xs';
        const batText = dev.hasBattery ? (dev.battery !== null ? `🔋 ${dev.battery}%` : '🔋 Reading...') : '🔋 N/A';

        let axisRows = '';
        dev.axes.forEach((axis, aIdx) => {
            const label = axis.descriptor ? `${escapeHtml(axis.type)} - ${escapeHtml(axis.descriptor)}` : escapeHtml(axis.type);
            const failing = axis.failing
                ? `<span class="text-[9px] font-bold text-rose-400 bg-rose-950/60 border border-rose-800 px-1 rounded" title="Intiface rejected the last 3 commands to this axis">Not responding</span>`
                : '';
            const twinNote = axis.twin
                ? `<p class="text-[9px] text-slate-500 leading-snug">${axis.kind === 'linear'
                    ? 'Same motor as Oscillate. This one strokes inside your travel range. STOP holds where it is. The first stroke after connecting runs to its end, up to about 2 seconds.'
                    : 'Same motor as Position. Oscillate uses the whole rail, so it only turns on when the travel range is 0-100%.'}</p>`
                : '';
            const invertRow = axis.kind === 'linear' ? `
            <label class="flex items-center justify-between text-[9px] text-slate-400 pt-1 border-t border-slate-800/60 cursor-pointer">
            <span>Invert direction (sleeve mounted upside down)</span>
            <input type="checkbox" ${axis.invert ? 'checked' : ''} onchange="setDeviceInvert(${devIdx}, ${aIdx}, this.checked)" class="accent-amber-500 cursor-pointer">
            </label>` : '';
            axisRows += `
            <div class="bg-slate-900 p-2 rounded-lg border ${axis.failing ? 'border-rose-800' : 'border-slate-800'} space-y-1.5 text-[10px]">
            <div class="flex justify-between items-center gap-1">
            <span class="font-bold text-slate-300 truncate">Axis ${axis.index} (${label})</span>
            <span class="flex items-center gap-1 shrink-0">${failing}
            <button onclick="testAxis(${devIdx}, ${aIdx})" class="bg-slate-800 hover:bg-slate-700 px-1.5 py-0.5 rounded text-[9px] cursor-pointer">Test</button></span>
            </div>
            ${twinNote}
            <div class="flex gap-1">
            <button onclick="setDeviceRole(${devIdx}, ${aIdx}, 'primary')" class="flex-1 py-1 rounded ${axis.role === 'primary' ? 'bg-rose-600 text-white font-bold' : 'bg-slate-800 text-slate-400'} transition cursor-pointer">Primary</button>
            <button onclick="setDeviceRole(${devIdx}, ${aIdx}, 'secondary')" class="flex-1 py-1 rounded ${axis.role === 'secondary' ? 'bg-purple-600 text-white font-bold' : 'bg-slate-800 text-slate-400'} transition cursor-pointer">Secondary</button>
            <button onclick="setDeviceRole(${devIdx}, ${aIdx}, 'off')" class="flex-1 py-1 rounded ${axis.role === 'off' ? 'bg-slate-700 text-amber-300 font-bold' : 'bg-slate-800 text-slate-400'} transition cursor-pointer">OFF</button>
            </div>
            <div class="space-y-0.5 pt-1 border-t border-slate-800/60">
            <div class="flex justify-between text-[9px] text-slate-400">
            <span>Max Power Cap:</span>
            <span id="capVal_${devIdx}_${aIdx}" class="font-bold font-mono text-amber-400">${axis.maxCap ?? 100}%</span>
            </div>
            <input type="range" min="10" max="100" step="5" value="${axis.maxCap ?? 100}" oninput="setDeviceCap(${devIdx}, ${aIdx}, this.value)" class="w-full accent-amber-500 h-1 bg-slate-800 rounded cursor-pointer">
            </div>
            ${axis.kind === 'scalar' && axis.type === 'Vibrate' ? (() => {
                const pulsed = axis.vibeMode === 'pulsed';
                const periods = PULSE_PERIODS_MS.map((ms) => `<option value="${ms}" ${axis.pulsePeriodMs === ms ? 'selected' : ''}>${(ms / 1000).toFixed(1)} s</option>`).join('');
                return `
            <div class="space-y-1 pt-1 border-t border-slate-800/60">
            <div class="flex items-center gap-1 text-[9px] text-slate-400">
            <span class="mr-1">Vibration:</span>
            <button onclick="setDeviceVibeMode(${devIdx}, ${aIdx}, 'constant')" class="flex-1 py-0.5 rounded ${!pulsed ? 'bg-slate-700 text-amber-300 font-bold' : 'bg-slate-800 text-slate-400'} cursor-pointer">Constant</button>
            <button onclick="setDeviceVibeMode(${devIdx}, ${aIdx}, 'pulsed')" class="flex-1 py-0.5 rounded ${pulsed ? 'bg-slate-700 text-amber-300 font-bold' : 'bg-slate-800 text-slate-400'} cursor-pointer">Pulsed</button>
            <select aria-label="Pulse period" onchange="setDevicePulsePeriod(${devIdx}, ${aIdx}, this.value)" ${pulsed ? '' : 'disabled'} class="bg-slate-800 border border-slate-700 rounded px-1 py-0.5 text-[9px] text-slate-200 ${pulsed ? 'cursor-pointer' : 'opacity-40'}">${periods}</select>
            </div>
            ${pulsed ? '<p class="text-[9px] text-slate-500 leading-snug">Ramps up and down a few times, then rests for a beat. The lengths change. Shorter spacing rests more often. The intensity sets the peak, and it stays under the cap.</p>' : ''}
            </div>`;
            })() : ''}
            ${invertRow}
            </div>
            `;
        });

        let rotationRow = '';
        if (dev.axes.some((a) => a.kind === 'rotate')) {
            let options = `<option value="0" ${!dev.alternateSeconds ? 'selected' : ''}>Off</option>`;
            for (let sec = ALTERNATE_SECONDS_MIN; sec <= ALTERNATE_SECONDS_MAX; sec += 5) {
                options += `<option value="${sec}" ${dev.alternateSeconds === sec ? 'selected' : ''}>${sec} s</option>`;
            }
            rotationRow = `
            <div class="bg-slate-900 p-2 rounded-lg border border-slate-800 space-y-1.5 text-[10px]">
            <div class="font-bold text-slate-300">Rotation</div>
            <label class="flex items-center justify-between text-[9px] text-slate-400 cursor-pointer">
            <span>Reverse direction on every edge</span>
            <input type="checkbox" ${dev.reverseOnEdge !== false ? 'checked' : ''} onchange="setDeviceReverseOnEdge(${devIdx}, this.checked)" class="accent-purple-500 cursor-pointer">
            </label>
            <label class="flex items-center justify-between text-[9px] text-slate-400">
            <span>Alternate direction every</span>
            <select onchange="setDeviceAlternate(${devIdx}, this.value)" class="bg-slate-800 border border-slate-700 rounded px-1 py-0.5 text-[9px] text-slate-200 cursor-pointer">${options}</select>
            </label>
            <p class="text-[9px] text-slate-500">Direction never changes more than once per second.</p>
            </div>`;
        }

        item.innerHTML = `
        <div class="flex justify-between items-center font-bold text-slate-200">
        <span class="truncate">${escapeHtml(dev.displayName || dev.name)}</span>
        <span class="text-[9px] font-mono text-emerald-400 shrink-0">${batText}</span>
        </div>
        <div class="space-y-1">${axisRows}${rotationRow}</div>
        `;
        list.appendChild(item);
    });
    renderIntifaceSummaryBadge();
}

function renderIntifaceSummaryBadge() {
    const status = getIntifaceStatus();
    if (!isIntifaceConnected()) {
        const busy = status.state === 'connecting' || status.state === 'handshake';
        let label = 'Disconnected';
        if (busy) label = status.state === 'handshake' ? 'Handshake...' : 'Connecting...';
        else if (status.state === 'error') label = 'Error';
        setBadgeState('Intiface', busy ? 'connecting' : 'disconnected', label, null);
        return;
    }
    if (intifaceDevices.size === 0) {
        setBadgeState('Intiface', 'connected', isIntifaceScanning() ? 'Scanning...' : '0 Toys Ready', null);
        return;
    }
    const firstToy = Array.from(intifaceDevices.values())[0];
    let nameLabel = (firstToy.displayName || firstToy.name).split(' ')[0];
    if (intifaceDevices.size > 1) nameLabel += ` +${intifaceDevices.size - 1}`;
    const assigned = countAssignedIntifaceDevices();
    if (assigned === 0) nameLabel += ' (all OFF)';
    const failing = Array.from(intifaceDevices.values()).some((d) => d.axes.some((a) => a.failing));
    setBadgeState('Intiface', failing ? 'warning' : 'connected', failing ? `${nameLabel} - errors` : nameLabel, firstToy.battery !== null ? `🔋 ${firstToy.battery}%` : null);
}

// TCode Serial (Web Serial). The driver reports its state through onStatus;
// the modal label, the summary badge and the buttons follow it.
function warnSerialUnsupported() {
    if (isSerialSupported()) return false;
    renderTCodeStatus({ state: 'error', text: describeSerialSupport(navigator.userAgent, window.isSecureContext !== false) });
    setBadgeState('TCode', 'disconnected', 'Unsupported');
    return true;
}

function renderTCodeStatus(status) {
    const label = document.getElementById('modalTCodeStatusText');
    if (label) {
        label.textContent = status.text;
        label.className = `text-[10px] font-mono text-right max-w-[70%] break-words ${intifaceStatusColors[status.state] || 'text-slate-400'}`;
    }
    const connectBtn = document.getElementById('modalTCodeConnectBtn');
    const disconnectBtn = document.getElementById('modalTCodeDisconnectBtn');
    const busy = status.state === 'connecting' || status.state === 'handshake';
    const connected = status.state === 'connected';
    if (connectBtn) {
        connectBtn.disabled = busy;
        connectBtn.classList.toggle('opacity-50', busy);
        connectBtn.classList.toggle('cursor-not-allowed', busy);
        connectBtn.classList.toggle('hidden', connected);
        connectBtn.textContent = busy ? 'Connecting...' : 'Connect';
    }
    disconnectBtn?.classList.toggle('hidden', !(connected || busy));
    renderTCodeSummaryBadge();
}

setTCodeHandlers({
    onStatus: renderTCodeStatus,
    onDevicesChanged: () => {
        renderTCodeDevice();
        syncTelemetry();
    },
    onError: () => {
        // The status label carries the text; the driver closes the port
        // itself and onClose decides whether the session must pause.
    },
    onClose: ({ wasConnected, assignedAxes, intentional }) => {
        renderTCodeDevice();
        syncTelemetry();
        if (!wasConnected || assignedAxes === 0) return;
        const axes = `${assignedAxes} assigned ax${assignedAxes === 1 ? 'is' : 'es'}`;
        triggerDisconnectAlert(intentional
            ? `TCode Serial device disconnected with ${axes} in use. Motors paused for safety.`
            : `TCode Serial device lost: ${axes} unreachable. Motors paused for safety.`, 'tcode');
    }
});

document.getElementById('modalTCodeConnectBtn')?.addEventListener('click', () => {
    if (warnSerialUnsupported()) return;
    // requestPort needs the click's user activation: call straight away.
    // The modal stays open so the identified axes can be checked with Test.
    connectTCode().then(() => syncTelemetry()).catch(() => {});
});
document.getElementById('modalTCodeDisconnectBtn')?.addEventListener('click', () => {
    disconnectTCode().catch(() => {});
});

// Best effort: rest every axis when the page goes away.
window.addEventListener('pagehide', () => { stopTCode(); });

// A refresh used to leave HeartCast connected to the dead page, and the next
// visit could not pair until the computer's Bluetooth list forgot the device.
bindBlePageLifecycle(window);
window.addEventListener('pageshow', () => {
    if (isRemotePage || state.simEngaged) return;
    if (isBleConnected()) return;
    scheduleBleAuto();
    const savedHandyKey = (safeGet('handy_connection_key', '') || '').trim();
    if (savedHandyKey && !handyConnected) connectSavedHandy({ automatic: true }).catch(() => {});
});

window.setTCodeRole = (axisIdx, role) => {
    setTCodeAxisRole(axisIdx, role);
    renderTCodeDevice();
    syncTelemetry();
};

window.setTCodeCap = (axisIdx, val) => {
    setTCodeAxisCap(axisIdx, parseInt(val, 10));
    const el = document.getElementById(`tcodeCapVal_${axisIdx}`);
    if (el) el.textContent = `${val}%`;
};

window.setTCodeInvert = (axisIdx, checked) => {
    setTCodeAxisInvert(axisIdx, Boolean(checked));
};

window.testTCodeAxis = (axisIdx) => testTCodeAxis(axisIdx);

function renderTCodeDevice() {
    const list = document.getElementById('modalTCodeList');
    const info = document.getElementById('modalTCodeInfo');
    if (!list) return;
    const dev = isTCodeConnected() ? getTCodeDevice() : null;
    if (info) {
        if (dev) {
            info.textContent = `${dev.name}${dev.version ? ` - ${dev.version}` : ''}${dev.identified ? '' : ' (no reply to D0/D1/D2: assuming the OSR2 axis set)'}`;
            info.classList.remove('hidden');
        } else {
            info.textContent = 'No device';
            info.classList.add('hidden');
        }
    }
    if (!dev) {
        list.innerHTML = `<div class="p-3 bg-slate-950 rounded-xl border border-slate-800 text-slate-500 text-xs italic text-center">Connect to list the device axes.</div>`;
        renderTCodeSummaryBadge();
        return;
    }
    list.innerHTML = '';
    dev.axes.forEach((axis, aIdx) => {
        const kindLabel = axis.kind === 'linear' ? 'Linear' : axis.kind === 'rotate' ? 'Rotate' : axis.kind === 'vibe' ? 'Vibe' : 'Aux';
        const invertRow = axis.kind === 'linear' ? `
        <label class="flex items-center justify-between text-[9px] text-slate-400 pt-1 border-t border-slate-800/60 cursor-pointer">
        <span>Invert direction (sleeve mounted upside down)</span>
        <input type="checkbox" ${axis.invert ? 'checked' : ''} onchange="setTCodeInvert(${aIdx}, this.checked)" class="accent-amber-500 cursor-pointer">
        </label>` : '';
        const item = document.createElement('div');
        item.className = 'bg-slate-900 p-2 rounded-lg border border-slate-800 space-y-1.5 text-[10px]';
        item.innerHTML = `
        <div class="flex justify-between items-center gap-1">
        <span class="font-bold text-slate-300 truncate">${escapeHtml(axis.id)} - ${escapeHtml(axis.description)} <span class="font-normal text-slate-500">(${kindLabel})</span></span>
        <button onclick="testTCodeAxis(${aIdx})" class="bg-slate-800 hover:bg-slate-700 px-1.5 py-0.5 rounded text-[9px] cursor-pointer shrink-0">Test</button>
        </div>
        <div class="flex gap-1">
        <button onclick="setTCodeRole(${aIdx}, 'primary')" class="flex-1 py-1 rounded ${axis.role === 'primary' ? 'bg-rose-600 text-white font-bold' : 'bg-slate-800 text-slate-400'} transition cursor-pointer">Primary</button>
        <button onclick="setTCodeRole(${aIdx}, 'secondary')" class="flex-1 py-1 rounded ${axis.role === 'secondary' ? 'bg-purple-600 text-white font-bold' : 'bg-slate-800 text-slate-400'} transition cursor-pointer">Secondary</button>
        <button onclick="setTCodeRole(${aIdx}, 'off')" class="flex-1 py-1 rounded ${axis.role === 'off' ? 'bg-slate-700 text-amber-300 font-bold' : 'bg-slate-800 text-slate-400'} transition cursor-pointer">OFF</button>
        </div>
        <div class="space-y-0.5 pt-1 border-t border-slate-800/60">
        <div class="flex justify-between text-[9px] text-slate-400">
        <span>Max speed:</span>
        <span id="tcodeCapVal_${aIdx}" class="font-bold font-mono text-amber-400">${axis.maxCap ?? 100}%</span>
        </div>
        <input type="range" min="10" max="100" step="5" value="${axis.maxCap ?? 100}" oninput="setTCodeCap(${aIdx}, this.value)" class="w-full accent-amber-500 h-1 bg-slate-800 rounded cursor-pointer">
        </div>
        ${invertRow}
        `;
        list.appendChild(item);
    });
    renderTCodeSummaryBadge();
}

function renderTCodeSummaryBadge() {
    const status = getTCodeStatus();
    if (!isTCodeConnected()) {
        const busy = status.state === 'connecting' || status.state === 'handshake';
        let label = 'Disconnected';
        if (busy) label = status.state === 'handshake' ? 'Identifying...' : 'Connecting...';
        else if (status.state === 'error') label = isSerialSupported() ? 'Error' : 'Unsupported';
        setBadgeState('TCode', busy ? 'connecting' : 'disconnected', label, null);
        return;
    }
    const dev = getTCodeDevice();
    let nameLabel = dev ? dev.name.split(' ')[0] : 'TCode';
    const assigned = countAssignedTCodeAxes();
    if (assigned === 0) nameLabel += ' (all OFF)';
    setBadgeState('TCode', 'connected', nameLabel, null);
}

function handyLogFields() {
    const info = getHandyInfo();
    const fw = info && (info.fwVersion ?? info.firmwareVersion ?? info.firmware);
    const model = info && (info.model ?? info.hwVersion);
    return {
        connected: Boolean(handyConnected),
        role: state.handyRole,
        maxCap: state.handyMaxCap,
        beatSync: Boolean(handyHsp && handyHsp.beatSync()),
        firmware: fw ? String(fw) : '',
        model: model ? String(model) : ''
    };
}

function deviceLogSnapshot() {
    const tcode = isTCodeConnected() ? getTCodeDevice() : null;
    return {
        handy: handyLogFields(),
        heartRate: {
            connected: isBleConnected(),
            simulator: Boolean(state.simEngaged),
            name: state.simEngaged ? 'Simulator' : (state.hrDeviceName || '')
        },
        intiface: isIntifaceConnected() ? Array.from(intifaceDevices.values()).map((dev) => ({
            name: dev.displayName || dev.name || '',
            axes: (dev.axes || []).filter((axis) => !axis.inert).map((axis) => ({
                kind: axis.type || axis.kind || '',
                role: axis.role,
                maxCap: axis.maxCap,
                vibeMode: axis.vibeMode,
                pulsePeriodMs: axis.pulsePeriodMs
            }))
        })) : [],
        vacuglide: {
            connected: isVacuglideConnected(),
            role: advancedSettings.vacuglideRole,
            maxCap: advancedSettings.vacuglideMaxCap
        },
        tcode: {
            connected: Boolean(tcode),
            name: tcode ? tcode.name : '',
            axes: tcode && Array.isArray(tcode.axes) ? tcode.axes.map((axis) => ({
                id: axis.id,
                role: axis.role,
                maxCap: axis.maxCap
            })) : []
        }
    };
}

function scriptLogSnapshot() {
    const loaded = player && player.script ? player.script() : null;
    const secondary = player && player.secondary ? player.secondary() : null;
    return {
        loaded: Boolean(loaded),
        actions: loaded && loaded.meta ? loaded.meta.actions : 0,
        durationMs: loaded && loaded.meta ? loaded.meta.durationMs : 0,
        offsetMs: scriptFeed ? scriptFeed.offset() : 0,
        hash: loaded && loaded.hash ? loaded.hash : '',
        secondary: Boolean(secondary),
        secondaryActions: secondary && secondary.meta ? secondary.meta.actions : 0,
        secondaryDurationMs: secondary && secondary.meta ? secondary.meta.durationMs : 0,
        climaxMarks: loadedClimaxMarks.slice(),
        videoSeconds: player && player.hasVideo() ? player.duration() : 0,
        strokeModel: advancedSettings.scriptStrokeModel
    };
}

// Session History & Funscript Downloader Hook
function saveSessionToHistory(outcome) {
    const history = safeParse('edgeloop_history', []);
    const sessionId = Date.now();
    const entry = {
        id: sessionId,
        date: new Date().toLocaleDateString() + ' ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        duration: state.sessionSeconds,
        edges: state.edges,
        pauses: state.pauses,
        climaxes: state.climaxes || 0,
        cameEarlyCount: state.cameEarlyCount || 0,
        peakHr: state.peakHr,
        outcome,
        // Raw 4 Hz timeline; both funscripts are built from it on download.
        samples: [...funscriptSamples]
    };
    if (sessionLogWanted()) {
        entry.telemetry = buildSessionExport({
            appVersion: APP_VERSION,
            session: {
                id: sessionId,
                date: entry.date,
                duration: state.sessionSeconds,
                edges: state.edges,
                pauses: state.pauses,
        climaxes: state.climaxes || 0,
        cameEarlyCount: state.cameEarlyCount || 0,
                peakHr: state.peakHr,
                outcome,
                intensity: state.intensityValue,
                targetSeconds: state.chosenTargetSeconds,
                videoClock: state.scriptVideoClock
            },
            settings: advancedSettings,
            devices: deviceLogSnapshot(),
            script: scriptLogSnapshot(),
            trace: sessionLog.snapshot()
        });
        if (liveCalibration.ended) liveHistoryId = sessionId;
    }
    history.unshift(entry);
    while (history.length > 10) history.pop();
    const result = saveHistoryTrimmed('edgeloop_history', history);
    if (!result.saved) {
        console.warn('Session history could not be saved (storage full or unavailable)');
    } else if (result.dropped > 0 || result.stripped) {
        console.warn(`Storage quota reached: dropped ${result.dropped} oldest session(s)${result.stripped ? ' and the motion trace of this one' : ''}`);
    }
}

// Build the requested channel script for a stored session. New entries carry
// the raw sample timeline; entries written by older versions carry
// pre-built primaryActions / secondaryActions and are exported as-is.
function funscriptForSession(session, channel) {
    if (Array.isArray(session.samples) && session.samples.length > 0) {
        const both = buildFunscripts(session.samples);
        return channel === 'primary' ? both.primary : both.secondary;
    }
    const legacy = channel === 'primary' ? session.primaryActions : session.secondaryActions;
    return toFunscript(Array.isArray(legacy) ? legacy : []);
}

window.downloadSessionTelemetry = (sessionId) => {
    const history = safeParse('edgeloop_history', []);
    const session = history.find(s => s.id === sessionId);
    if (!session || !session.telemetry) return alert('This session has no session log.');
    const stored = session.telemetry;
    const clean = buildSessionExport({
        appVersion: stored.appVersion,
        session: stored.session,
        settings: stored.settings,
        devices: stored.devices,
        script: stored.script,
        trace: { series: stored.series, events: stored.events, calibration: stored.liveCalibration, handy: stored.handyLog }
    });
    const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edgeloop_session_${sessionId}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
};

window.downloadFunscript = (sessionId, channel) => {
    const history = safeParse('edgeloop_history', []);
    const session = history.find(s => s.id === sessionId);
    if (!session) return alert("Session log not found.");

    const funscriptPayload = funscriptForSession(session, channel);
    if (funscriptPayload.actions.length === 0) return alert("No motion recorded for this channel during this session.");

    const blob = new Blob([JSON.stringify(funscriptPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const ext = channel === 'primary' ? '.funscript' : '.v0.funscript';
    a.href = url;
    a.download = `edgeloop_${sessionId}${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
};

function paintSessionLogOptIn() {
    const panel = document.getElementById('sessionLogPanel');
    if (panel) panel.classList.toggle('hidden', isRemotePage);
    const box = document.getElementById('sessionLogOptIn');
    if (box) box.checked = sessionLogOptIn;
    const label = document.getElementById('sessionLogOptInState');
    if (label) {
        label.textContent = sessionLogOptIn ? 'On' : 'Off';
        label.className = sessionLogOptIn
            ? 'font-mono text-[10px] font-bold text-amber-300'
            : 'font-mono text-[10px] font-bold text-slate-400';
    }
}

window.setSessionLogOptIn = (on) => {
    sessionLogOptIn = Boolean(on);
    safeSet(SESSION_LOG_KEY, sessionLogOptIn);
    if (!sessionLogOptIn) sessionLog.reset();
    paintSessionLogOptIn();
};

function renderHistory() {
    const history = safeParse('edgeloop_history', []);
    const list = document.getElementById('historyList');
    paintSessionLogOptIn();
    if (!list) return;
    if (history.length === 0) {
        list.innerHTML = `<div class="p-4 bg-slate-950 rounded-xl border border-slate-800 text-slate-500 text-xs text-center italic">No completed sessions recorded yet.</div>`;
        return;
    }
    list.innerHTML = '';
    history.forEach((s, idx) => {
        const mins = Math.floor(s.duration / 60);
        const secs = s.duration % 60;
        const item = document.createElement('div');
        item.className = 'p-2.5 bg-slate-950 rounded-xl border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs';
        item.innerHTML = `
        <div>
        <div class="font-bold text-slate-200">#${idx + 1} — ${s.date}</div>
        <div class="text-[10px] text-slate-400 mt-0.5">⏱ ${mins}m ${secs}s &bull; ⚡ ${s.edges} Edges &bull; 🔥 ${s.peakHr} BPM &bull; <span class="text-purple-300 font-semibold">${s.outcome}</span></div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
        <button onclick="downloadFunscript(${s.id}, 'primary')" class="px-2 py-1 bg-purple-950 hover:bg-purple-800 border border-purple-700 text-purple-200 rounded text-[10px] font-mono transition cursor-pointer flex items-center gap-1" title="Download Primary Stroker Funscript">
        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
        .funscript
        </button>
        <button onclick="downloadFunscript(${s.id}, 'secondary')" class="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 rounded text-[10px] font-mono transition cursor-pointer flex items-center gap-1" title="Download Secondary Milker Funscript">
        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
        .v0.funscript
        </button>
        ${s.telemetry ? `<button onclick="downloadSessionTelemetry(${s.id})" class="px-2 py-1 bg-amber-950 hover:bg-amber-900 border border-amber-700 text-amber-200 rounded text-[10px] font-mono transition cursor-pointer" title="Download this session log. It stays on your device until you share it.">Session log</button>` : ''}
        </div>
        `;
        list.appendChild(item);
    });
}
document.getElementById('clearHistoryBtn')?.addEventListener('click', () => {
    safeRemove('edgeloop_history');
    renderHistory();
});

// Partner WebRTC Sync (host side): one controller plus any number of
// read-only viewers. Commands arrive already validated by peer-messages.js.
function setPartnerStatus(text, tone = 'wait') {
    const status = document.getElementById('partnerStatusText');
    if (!status) return;
    status.textContent = text;
    status.className = tone === 'ok' ? 'font-bold text-emerald-400'
        : tone === 'error' ? 'font-bold text-rose-400'
        : 'font-bold text-amber-400';
}

// Header badge ("1C+2V") and the Share modal's viewer list, counted apart.
function renderPeerCounts() {
    const counts = getPeerCounts();
    const badge = document.getElementById('shareControlBadge');
    if (badge) {
        const parts = [];
        if (counts.controllers > 0) parts.push(`${counts.controllers}C`);
        if (counts.viewers > 0) parts.push(`${counts.viewers}V`);
        badge.textContent = parts.join('+');
        badge.title = `${counts.controllers} controller, ${counts.viewers} viewer(s) connected`;
        badge.classList.toggle('hidden', parts.length === 0);
    }
    const viewerBadge = document.getElementById('groupViewerCountBadge');
    if (viewerBadge) viewerBadge.textContent = `${counts.viewers} Watching`;
    const viewerList = document.getElementById('groupViewersList');
    if (viewerList) {
        viewerList.textContent = counts.viewers > 0
            ? `${counts.viewers} read-only viewer(s) receiving live telemetry.`
            : 'No viewers currently connected.';
    }
}

function setupPartnerHost() {
    if (!peerLibraryAvailable()) {
        setPartnerStatus('Signalling library not loaded (CDN blocked or offline). Remote control is unavailable.', 'error');
        ['partnerShareUrl', 'groupShareUrl'].forEach((id) => {
            const el = document.getElementById(id);
            if (el) el.value = 'Unavailable: the PeerJS library could not be loaded';
        });
        return;
    }
    initHostPeer({
        onPeerReady: (id) => {
            const share = document.getElementById('partnerShareUrl');
            const group = document.getElementById('groupShareUrl');
            if (share) share.value = `${window.location.origin}${window.location.pathname}?partner=${id}`;
            const vr = document.getElementById('vrShareUrl');
            if (vr) vr.value = `${window.location.origin}${window.location.pathname}?vr=${id}`;
            if (group) group.value = `${window.location.origin}${window.location.pathname}?group_sub=${id}`;
            // Also fires after a signalling reconnect: keep a live controller shown as such.
            if (getPeerCounts().controllers > 0) setPartnerStatus('Controller Connected', 'ok');
            else setPartnerStatus('Ready (Awaiting Controller)');
            renderPeerCounts();
        },
        onPartnerConnected: () => {
            setPartnerStatus('Controller Connected', 'ok');
            renderPeerCounts();
            syncTelemetry();
        },
        onControllerDisconnected: (reason) => {
            setPartnerStatus(reason === 'timeout' ? 'Partner disconnected (no response)' : 'Partner disconnected', 'error');
            renderPeerCounts();
        },
        onViewerConnected: () => {
            renderPeerCounts();
            syncTelemetry();
        },
        onViewerDisconnected: () => renderPeerCounts(),
        onCountsChanged: () => renderPeerCounts(),
        onSignallingLost: () => setPartnerStatus('Signalling lost, reconnecting...', 'error'),
        onPeerClosed: () => {
            setPartnerStatus('Signalling closed. Reopen Share Control to create a new room.', 'error');
            renderPeerCounts();
        },
        onPeerError: (message) => {
            setPartnerStatus(`Signalling error: ${message}`, 'error');
            renderPeerCounts();
        },
        onCommandReceived: (cmd) => {
            if (cmd.type === 'SESSION_STATE') {
                const hostActive = state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN';
                if (cmd.status === 'RUNNING' && state.sessionStatus === 'PAUSED') resumePausedSession();
                else if (cmd.status === 'RUNNING' && !hostActive) playPauseBtn?.click();
                else if (cmd.status === 'PAUSED' && hostActive) {
                    pendingPauseReason = 'remote';
                    playPauseBtn?.click();
                }
                else if (cmd.status === 'IDLE') stopBtn?.click();
            } else if (cmd.type === 'SESSION_RESET') resetBtn?.click();
            else if (cmd.type === 'ORGASM_TOGGLE') orgasmBtn?.click();
            else if (cmd.type === 'CAME_EARLY') performCameEarly();
            else if (cmd.type === 'SET_SETTINGS') applyRemoteSettings(cmd.settings);
            else if (cmd.type === 'CALIBRATE') {
                if (cmd.pass === 'off') leaveCalibration();
                else if (state.sessionStatus !== 'RUNNING' && state.sessionStatus !== 'PAUSED' && state.sessionStatus !== 'RAMPDOWN') {
                    const roles = stimulationRoles();
                    armCalibration(roles.dual ? 'dual' : 'primary');
                }
            }
            else if (cmd.type === 'SAVE_THRESHOLDS') saveLiveCalibrationValues();
            else if (cmd.type === 'MODE_CHANGE') {
                applyModeSelection(cmd.mode, cmd.enabled);
                syncTelemetry();
            } else if (cmd.type === 'GREEN') {
                applyGreen();
            } else if (cmd.type === 'EDGED') {
                document.getElementById('edgedBtn')?.click();
            } else if (cmd.type === 'RECONNECT_HR') {
                bleAutoStopped = false;
                bleAutoAttempt = 0;
                tryPermittedBle().catch(() => {});
            } else if (cmd.type === 'RECONNECT_HANDY') {
                handyAutoStopped = false;
                handyAutoAttempt = 0;
                connectSavedHandy({ automatic: true }).catch(() => {});
            } else if (cmd.type === 'SET_INTENSITY') {
                clearIntensityCreep();
                setSessionIntensity(handySession, cmd.value);
                state.intensityValue = cmd.value;
                if (intensitySlider) intensitySlider.value = String(cmd.value);
                renderHandySession();
                updateEngine();
                syncTelemetry();
            }
        }
    });
}

// ---- Remote page (controller or viewer) ----------------------------------

// A viewer page renders everything but can change nothing. Re-applied after
// every telemetry frame because some renderers reset element classes.
const VIEWER_LOCKED_IDS = [
    'sessionPlayPauseBtn', 'sessionStopBtn', 'sessionResetBtn', 'edgedBtn', 'clearBtn', 'cameEarlyBtn', 'orgasmBtn',
    'intensitySlider', 'speedSlowestInput', 'speedFastestInput', 'openParamsBtn', 'sessionParamsHeaderBtn',
    'partnerShareBtn', 'historyBtn', 'cardBle', 'cardHandy', 'cardIntiface', 'cardVacuglide', 'cardTCode',
    // Nested in the Edge Training card: a disabled ancestor does not stop a
    // browser from focusing and editing them, so they are disabled themselves.
    'trainHoldSecondsInput', 'trainEdgesInput', 'calibrateBtn',
    'intensityCreepToggle', 'intensityCreepSecondsInput', 'intensityCreepStepInput', 'intensityCreepCapInput',
    'creepStopNearToggle', 'creepStopPercentInput'
];
function lockElement(el) {
    if (!el) return;
    el.disabled = true;
    el.setAttribute('aria-disabled', 'true');
    el.classList.remove('cursor-pointer');
    el.classList.add('opacity-60', 'cursor-not-allowed');
}
function lockViewerControls() {
    VIEWER_LOCKED_IDS.forEach((id) => lockElement(document.getElementById(id)));
    modeCards.forEach(lockElement);
}

// A controller page sends transport, Force Orgasm and mode commands only.
// Everything else is host-only (its handlers return or its state never
// leaves the page), so it is locked rather than left looking clickable.
const CONTROLLER_LOCKED_IDS = [
    'edgedBtn', 'clearBtn', 'intensitySlider', 'speedSlowestInput', 'speedFastestInput',
    'partnerShareBtn', 'cardBle', 'cardHandy', 'cardIntiface', 'cardVacuglide', 'cardTCode',
    'trainHoldSecondsInput', 'trainEdgesInput', 'calibrateBtn',
    'warmupToggle', 'warmupInput', 'durFixedBtn', 'durRangeBtn', 'durEndlessBtn',
    'paramFixedInput', 'paramMinInput', 'paramMaxInput',
    'hrvEnabledToggle', 'hrvWindowSecondsInput', 'hrvThresholdPercentInput', 'hrvCombineSelect'
];
function lockControllerControls() {
    CONTROLLER_LOCKED_IDS.forEach((id) => lockElement(document.getElementById(id)));
    lockPartnerSetup();
    lockRemoteBackup();
}

// Re-applied after every telemetry frame because some renderers reset classes.
function lockRemoteControls() {
    if (isRemoteViewer) lockViewerControls();
    else if (isRemoteMirror) lockMirrorControls();
    else if (isRemoteController) lockControllerControls();
}

const MIRROR_LOCKED_IDS = [
    'partnerShareBtn', 'cardBle', 'cardHandy', 'cardIntiface', 'cardVacuglide', 'cardTCode'
];
function lockMirrorControls() {
    MIRROR_LOCKED_IDS.forEach((id) => lockElement(document.getElementById(id)));
    lockRemoteBackup();
}

// A partner can open Session Setup for the climax options. Everything that
// stops the toy for a fault, and everything that is not one of those options,
// stays locked. The tab buttons stay so the rest is still visible.
const PARTNER_SETUP_IDS = new Set([
    'forceSpeedSelect', 'forceStrokeSelect', 'forceAdvancedToggle', 'forceSpeedPercentInput',
    'forceStrokeMinInput', 'forceStrokeMaxInput',
    'climaxCustomToggle', 'climaxSpeedSelect', 'climaxStrokeSelect', 'climaxAdvancedToggle',
    'climaxSpeedPercentInput', 'climaxStrokeMinInput', 'climaxStrokeMaxInput',
    'climaxExitSelect', 'cameEarlyMirrorToggle', 'cameEarlyConfirmToggle', 'orgasmSettleSecondsInput',
    'applyParamsBtn', 'paramsTabGuardsBtn', 'paramsTabButtonsBtn', 'paramsTabAudioBtn', 'paramsTabBackupBtn', 'paramsTabKeysBtn'
]);
function lockPartnerSetup() {
    document.querySelectorAll('#modalBodyParams button, #modalBodyParams input, #modalBodyParams select, #modalBodyParams textarea').forEach((el) => {
        if (el.id && PARTNER_SETUP_IDS.has(el.id)) return;
        lockElement(el);
    });
}

// Backup reads and writes the browser that holds the connection key.
function lockRemoteBackup() {
    ['exportSettingsBtn', 'exportIncludeKey', 'wipeLearningBtn'].forEach((id) => {
        if (id === 'wipeLearningBtn' && isRemoteMirror) return;
        lockElement(document.getElementById(id));
    });
    document.querySelectorAll('[data-file-label]').forEach(lockElement);
}

// The typed limits belong to the host: on a remote page the inputs only
// mirror what the host reports.
function lockRemoteLimitInputs() {
    if (isRemoteMirror) return;
    ['minHr', 'maxHr', 'dualMaxHr'].forEach((id) => {
        const input = document.getElementById(id);
        if (!input) return;
        input.disabled = true;
        input.title = 'Set by the host';
        input.classList.add('opacity-70');
    });
}

let lastTelemetryAt = 0;
let remoteLinkUp = false;
let applyingRemoteIntensity = false;

function showRemoteBanner(message) {
    showAlertBanner(message, { severity: 'safety', source: 'remote' });
}

// Telemetry arrives every second; a long silence with the channel still
// nominally open means the host is gone.
const REMOTE_TELEMETRY_STALE_MS = 10000;
function checkRemoteLinkHealth(now = Date.now()) {
    if (!remoteLinkUp || remoteLinkLost || !lastTelemetryAt) return;
    if (now - lastTelemetryAt > REMOTE_TELEMETRY_STALE_MS) {
        markRemoteLinkLost(`No telemetry from the host for ${Math.round((now - lastTelemetryAt) / 1000)} s. The host may have closed the page or lost its connection.`);
    }
}

function markRemoteLinkLost(message) {
    remoteLinkLost = true;
    state.remoteHostReady = false;
    setRemoteRoleStatus('Disconnected');
    showRemoteBanner(message);
    checkReadiness();
}

function applyRemoteTelemetry(data) {
    if (!data || data.type !== 'TELEMETRY') return;
    lastTelemetryAt = Date.now();
    // Telemetry proves the data channel is alive even after a signalling
    // error, so the stale check stays armed.
    remoteLinkUp = true;
    if (remoteLinkLost || remoteRoleSuffix !== 'Live') {
        // Also clears a transient "Signalling lost" once frames keep coming.
        remoteLinkLost = false;
        setRemoteRoleStatus('Live');
        hideAlertBanner('remote');
    }
    if (data.hr !== undefined) state.hrCurrent = data.hr;
    if (data.hrSeen === true || data.hrSeen === false) state.hrReadingSeen = data.hrSeen;
    else if (data.hr !== undefined) state.hrReadingSeen = true;
    if (data.seconds !== undefined) state.sessionSeconds = data.seconds;
    if (data.chosenTargetSeconds !== undefined) state.chosenTargetSeconds = data.chosenTargetSeconds;
    if (data.sessionStatus !== undefined) state.sessionStatus = data.sessionStatus;
    if (data.edges !== undefined) state.edges = data.edges;
    if (data.pauses !== undefined) state.pauses = data.pauses;
    if (data.climaxes !== undefined) state.climaxes = data.climaxes;
    if (data.cameEarlyCount !== undefined) state.cameEarlyCount = data.cameEarlyCount;
    if (data.strokerSpeed !== undefined) state.strokerSpeed = data.strokerSpeed;
    if (data.prostateSpeed !== undefined) state.prostateSpeed = data.prostateSpeed;
    if (data.history !== undefined) state.history = data.history;
    if (data.minHr !== undefined) state.effectiveMinHr = data.minHr;
    if (data.maxHr !== undefined) state.effectiveMaxHr = data.maxHr;
    if (data.edgeTriggerHr !== undefined) state.edgeTriggerHr = data.edgeTriggerHr;
    // The Edge Training card and the pullback input are host settings, so a
    // remote page mirrors the host rather than its own localStorage. Until a
    // frame carries them they stay blank (see syncParamsUI), never a number
    // from this browser.
    renderRemoteHostSettings(data);
    // The HOLD TO badge is written by the host's engine loop, which never
    // runs here, so a remote page labels the chart's pullback line itself.
    const remoteHoldBadge = document.getElementById('edgeHoldBadge');
    const remoteHoldText = document.getElementById('edgeHoldText');
    const showHoldBadge = shouldDrawPullbackLine(state.edgeTriggerHr, state.effectiveMaxHr);
    if (remoteHoldText && showHoldBadge) remoteHoldText.textContent = `${state.edgeTriggerHr}`;
    remoteHoldBadge?.classList.toggle('hidden', !showHoldBadge);
    if (data.teaseMode !== undefined) state.teaseMode = data.teaseMode;
    if (data.gameMode === 'off') state.gameMode = null;
    else if (data.gameMode !== undefined) state.gameMode = data.gameMode;
    if (data.activeMode !== undefined) state.activeMode = data.activeMode;
    if (data.calibrationPass === 'primary' || data.calibrationPass === 'dual') state.calibrationPass = data.calibrationPass;
    else if (data.calibrationPass === 'off') state.calibrationPass = null;
    if (data.teaseMode !== undefined || data.gameMode !== undefined || data.activeMode !== undefined || data.calibrationPass !== undefined) {
        highlightModeCard();
        renderModeDetail();
        renderCalibration();
        renderCameEarlyButton();
    }
    if (data.orgasmMode !== undefined && data.orgasmMode !== state.orgasmMode) setOrgasmMode(data.orgasmMode);
    if (data.orgasmPhase === 'off' || data.orgasmPhase === 'push' || data.orgasmPhase === 'climax') {
        state.orgasmPhase = data.orgasmPhase;
    }
    if (data.climaxSplit === true || data.climaxSplit === false) state.remoteClimaxSplit = data.climaxSplit;
    if (data.clearAction) state.remoteClearAction = data.clearAction;
    if (data.creep !== undefined) state.intensityCreepExtra = data.creep;
    paintIntensityCreep();
    if (data.orgasmPhase !== undefined || data.climaxSplit !== undefined || data.orgasmMode !== undefined) paintClimaxButtons();
    paintRemoteSetup(data.setup);
    if (data.ready !== undefined) state.remoteHostReady = data.ready;
    // Watchdog state is rendered, never evaluated, on a remote page.
    if (data.hrSignal) {
        state.hrSignalState = data.hrSignal.status;
        state.hrNoContact = data.hrSignal.noContact;
        renderHrSignal({
            status: state.hrSignalState,
            noContact: state.hrNoContact,
            sinceValidMs: data.hrSignal.silentMs
        });
    }
    checkReadiness();

    paintLiveHr();
    const maxInput = document.getElementById('maxHr');
    // The mirror edits the typed Climax HR. The working ceiling is a different
    // number, and writing it here would be what Apply saved.
    if (maxInput && !isRemoteMirror && document.activeElement !== maxInput) maxInput.value = state.effectiveMaxHr;
    const strokerVal = document.getElementById('strokerVal');
    const strokerBar = document.getElementById('strokerBar');
    const prostateVal = document.getElementById('prostateVal');
    const prostateBar = document.getElementById('prostateBar');
    if (strokerVal) strokerVal.textContent = `${Math.round(state.strokerSpeed)}%`;
    if (strokerBar) strokerBar.style.width = `${state.strokerSpeed}%`;
    if (prostateVal) prostateVal.textContent = `${Math.round(state.prostateSpeed)}%`;
    if (prostateBar) prostateBar.style.width = `${state.prostateSpeed}%`;
    const edgeEl = document.getElementById('edgeCount');
    const pauseEl = document.getElementById('pauseCount');
    if (edgeEl) edgeEl.textContent = state.edges;
    if (pauseEl) pauseEl.textContent = state.pauses;
    const climaxSyncEl = document.getElementById('climaxCount');
    if (climaxSyncEl) climaxSyncEl.textContent = String(state.climaxes || 0);
    const earlySyncEl = document.getElementById('cameEarlyCount');
    if (earlySyncEl) earlySyncEl.textContent = String(state.cameEarlyCount || 0);
    if (data.intensity !== undefined && intensitySlider && document.activeElement !== intensitySlider) {
        applyingRemoteIntensity = true;
        intensitySlider.value = String(data.intensity);
        state.intensityValue = data.intensity;
        applyingRemoteIntensity = false;
    }
    updateTimerDisplay();
    redrawChart();
    lockRemoteControls();
}

// A remote page renders the host's game settings; it never computes them.
function renderRemoteHostSettings(data) {
    const write = (id, value) => {
        const el = document.getElementById(id);
        if (!el || value === undefined || document.activeElement === el) return;
        el.value = value;
    };
    write('trainHoldSecondsInput', data.trainHoldSeconds);
    write('trainEdgesInput', data.trainEdges);
    write('edgeHoldPercentInput', data.edgeHoldPercent);
}

function hostSetupSnapshot() {
    const setup = {};
    for (const key of MIRROR_SETTING_KEYS) setup[key] = advancedSettings[key];
    return setup;
}

function applyRemoteSettings(patch) {
    if (!patch || isRemotePage) return;
    const micBefore = advancedSettings.micEnabled === true;
    Object.assign(advancedSettings, patch);
    if (advancedSettings.intensityCreep !== true) clearIntensityCreep();
    else {
        const limit = creepLimit(currentIntensity(handySession), creepSettings(advancedSettings).intensityCreepCap);
        if ((state.intensityCreepExtra || 0) > limit) state.intensityCreepExtra = limit;
    }
    syncGuardSettings();
    syncWatchdogSettings();
    if (patch.durationMode) state.durationMode = advancedSettings.durationMode;
    if (patch.endgameType) {
        state.endgameType = advancedSettings.endgameType;
        highlightEndgameCard(state.endgameType);
        renderModeDetail();
    }
    persistSettings();
    syncParamsUI();
    renderLearningStatus();
    paintKeybinds();
    if (Object.prototype.hasOwnProperty.call(patch, 'micEnabled') && advancedSettings.micEnabled !== micBefore) {
        applyMicSetting(advancedSettings.micEnabled === true).catch(() => {});
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'scriptContinueAfterVideo')
        && state.sessionStatus === 'RUNNING' && !state.endgameFired) {
        if (!advancedSettings.scriptContinueAfterVideo) applyVideoSessionLength();
        else {
            state.scriptVideoClock = false;
            if (Number.isFinite(state.configuredTargetSeconds)) state.chosenTargetSeconds = state.configuredTargetSeconds;
        }
        updateTimerDisplay();
    }
    updateEngine();
    syncTelemetry();
}

let lastRemoteSetupKey = '';
function remoteFormBusy() {
    const el = document.activeElement;
    if (!el || el === document.body) return false;
    return el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA';
}

// Paint the host's saved setup onto this page. Skip while a field is being
// edited so a one-second refresh does not snap it back.
function paintRemoteSetup(setup) {
    if (!setup) return;
    const key = JSON.stringify(setup);
    if (key === lastRemoteSetupKey) return;
    if (remoteFormBusy() || listeningBind) return;
    state.remoteSetupSeen = true;
    lastRemoteSetupKey = key;
    Object.assign(advancedSettings, setup);
    if (setup.durationMode) {
        state.durationMode = setup.durationMode;
        setDurationMode(setup.durationMode);
    }
    if (setup.endgameType) {
        state.endgameType = setup.endgameType;
        highlightEndgameCard(setup.endgameType);
    }
    if (Number.isFinite(setup.minHr) && Number.isFinite(setup.maxHr)) {
        state.lastGoodHrLimits = {
            minHr: setup.minHr,
            maxHr: setup.maxHr,
            dualMaxHr: Number.isFinite(setup.dualMaxHr) ? setup.dualMaxHr : setup.maxHr
        };
    }
    const write = (id, value) => {
        const el = document.getElementById(id);
        if (!el || value === undefined || value === null) return;
        el.value = String(value);
    };
    write('minHr', setup.minHr);
    write('maxHr', setup.maxHr);
    write('dualMaxHr', setup.dualMaxHr);
    write('paramFixedInput', setup.durationFixedMinutes);
    write('paramMinInput', setup.durationMinMinutes);
    write('paramMaxInput', setup.durationMaxMinutes);
    write('trainHoldSecondsInput', setup.trainHoldSeconds);
    write('trainEdgesInput', setup.trainEdges);
    write('edgeHoldPercentInput', setup.edgeHoldPercent);
    write('crawlPercentInput', setup.crawlPercent);
    write('orgasmSettleSecondsInput', setup.orgasmSettleSeconds);
    write('stallGuardSecondsInput', setup.stallGuardSeconds);
    write('stallPauseSecondsInput', setup.stallPauseSeconds);
    write('decayEdgeCountInput', setup.decayEdgeCount);
    write('decayBpmInput', setup.decayBpm);
    write('decayFloorInput', setup.decayFloor);
    write('spikeBrakeNearInput', setup.spikeBrakeNearPercent);
    write('spikeBrakeHorizonInput', setup.spikeBrakeHorizon);
    write('spikeBrakeFloorInput', setup.spikeBrakeFloorPercent);
    write('edgeRiderHoldInput', setup.edgeRiderHoldPercent);
    write('edgeRiderPushInput', setup.edgeRiderPushCap);
    write('resumeCrawlSecondsInput', setup.resumeCrawlSeconds);
    write('falseEdgeWindowInput', setup.falseEdgeWindowMinutes);
    write('falseEdgeStepInput', setup.falseEdgeStep);
    write('falseEdgeHrCapInput', setup.falseEdgeHrCap);
    write('falseEdgeHrvCapInput', setup.falseEdgeHrvCap);
    write('hrvDriftMinutesInput', setup.hrvDriftMinutes);
    write('hrStaleSecondsInput', setup.hrStaleSeconds);
    write('micGateInput', setup.micSensitivityThreshold);
    write('micBoostBpmInput', setup.micBoostMaxBpm);
    const check = (id, on) => {
        const el = document.getElementById(id);
        if (el && on !== undefined) el.checked = on === true;
    };
    check('stallGuardToggle', setup.stallGuard);
    check('adaptiveDecayToggle', setup.adaptiveDecay);
    check('spikeBrakeToggle', setup.spikeBrake !== false);
    check('resumeCrawlToggle', setup.resumeCrawl !== false);
    check('falseEdgeLoosenToggle', setup.falseEdgeLoosen !== false);
    check('hrvBaselineDriftToggle', setup.hrvBaselineDrift !== false);
    check('hrAutoResumeToggle', setup.hrAutoResume);
    check('paramVoiceToggle', setup.voiceEnabled);
    check('voiceLinesToggle', setup.voiceLinesShown);
    check('paramMicToggle', setup.micEnabled);
    const ceiling = document.getElementById('ceilingBehaviourSelect');
    if (ceiling && setup.ceilingBehaviour) ceiling.value = setup.ceilingBehaviour === 'stop' ? 'stop' : 'crawl';
    paintClimaxSettings();
    paintCreepSettings();
    paintWarmup();
    paintProportionalCalibration();
    paintSpikeBrake();
    paintEdgeRider();
    paintResumeCrawl();
    paintFalseEdgeLoosen();
    paintHrvDrift();
    paintSpeedWindow();
    loadHrvSettingsUi();
    renderHrvSettingsVisibility();
    populateVoiceSelect();
    renderVoiceCueEditor();
    paintKeybinds();
    renderLearningStatus();
    renderModeDetail();
}

function syncTelemetry() {
    if (isRemotePage) return;
    const readiness = hardwareReadiness();
    broadcastPeerTelemetry({
        type: 'TELEMETRY',
        hr: state.hrCurrent,
        hrSeen: Boolean(state.hrReadingSeen),
        seconds: state.sessionSeconds,
        chosenTargetSeconds: state.chosenTargetSeconds,
        sessionStatus: state.sessionStatus,
        edges: state.edges,
        pauses: state.pauses,
        climaxes: state.climaxes || 0,
        cameEarlyCount: state.cameEarlyCount || 0,
        strokerSpeed: state.strokerSpeed,
        prostateSpeed: state.prostateSpeed,
        history: state.history,
        // The WORKING limits after every offset, so remote charts draw the
        // guide lines where edges really trigger.
        minHr: state.effectiveMinHr,
        maxHr: state.effectiveMaxHr,
        edgeTriggerHr: state.edgeTriggerHr,
        activeMode: state.activeMode,
        teaseMode: state.teaseMode,
        gameMode: state.gameMode || 'off',
        calibrationPass: state.calibrationPass === 'dual' ? 'dual' : state.calibrationPass === 'primary' ? 'primary' : 'off',
        // The host's game settings. A remote page holds its own persisted
        // copies of these; without them on the wire the Edge Training card a
        // partner is reading quotes THEIR numbers for the wearer's session.
        trainHoldSeconds: clampTrainHoldSeconds(advancedSettings.trainHoldSeconds),
        trainEdges: clampTrainEdges(advancedSettings.trainEdges),
        edgeHoldPercent: clampEdgeHoldPercent(advancedSettings.edgeHoldPercent),
        orgasmMode: state.orgasmMode,
        orgasmPhase: state.orgasmPhase || 'off',
        climaxSplit: climaxDriveDiffers(climaxDrive()),
        clearAction: currentGreenDecision().action,
        creep: Math.max(0, Math.round(state.intensityCreepExtra || 0)),
        setup: hostSetupSnapshot(),
        ready: readiness.hrReady && readiness.toyReady,
        intensity: currentIntensity(handySession),
        hrSignal: {
            status: state.hrSignalState,
            noContact: state.hrNoContact,
            silentMs: state.hrSignalSilentMs
        }
    });
}

// Copy a share link. navigator.clipboard only exists in secure contexts
// (https / localhost): on plain http over a LAN fall back to selecting the
// field and execCommand('copy'). Never throws; when even that fails the
// text is left selected so the user can copy it by hand.
async function copyLinkFrom(inputId, btnId) {
    const input = document.getElementById(inputId);
    const btn = document.getElementById(btnId);
    if (!input || !input.value) return false;
    let copied = false;
    try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(input.value);
            copied = true;
        }
    } catch (e) {
        copied = false;
    }
    if (!copied) {
        try {
            input.focus();
            input.select();
            input.setSelectionRange(0, input.value.length);
            copied = typeof document.execCommand === 'function' && document.execCommand('copy');
        } catch (e) {
            copied = false;
        }
    }
    if (btn) {
        btn.textContent = copied ? 'Copied!' : 'Select & copy';
        setTimeout(() => { btn.textContent = 'Copy'; }, 2000);
    }
    if (!copied) {
        try {
            input.focus();
            input.select();
        } catch (e) { /* nothing more to do */ }
    }
    return copied;
}

document.getElementById('copyShareUrlBtn')?.addEventListener('click', () => {
    copyLinkFrom('partnerShareUrl', 'copyShareUrlBtn').catch(() => {});
});
document.getElementById('copyVrUrlBtn')?.addEventListener('click', () => {
    copyLinkFrom('vrShareUrl', 'copyVrUrlBtn').catch(() => {});
});

document.getElementById('copyGroupUrlBtn')?.addEventListener('click', () => {
    copyLinkFrom('groupShareUrl', 'copyGroupUrlBtn').catch(() => {});
});

let loadedScriptHash = '';
function storedScriptOffsets() {
    try {
        return readOffsets(JSON.parse(safeGet(SCRIPT_OFFSETS_STORAGE_KEY, '') || 'null'));
    } catch (e) {
        return {};
    }
}
function storedClimaxMarks() {
    try {
        return readClimaxMarks(JSON.parse(safeGet(SCRIPT_CLIMAX_STORAGE_KEY, '') || 'null'));
    } catch (e) {
        return {};
    }
}
if (!isRemotePage && scriptFeed && document.getElementById('playerVideo')) {
    const byId = (id) => document.getElementById(id);
    player = createPlayer({
        feed: scriptFeed,
        els: {
            video: byId('playerVideo'),
            stage: byId('playerStage'),
            stageEmpty: byId('playerStageEmpty'),
            hud: byId('playerHud'),
            hudHr: byId('hudHr'),
            hudMark: byId('hudMark'),
            hudPhase: byId('hudPhase'),
            hudEdges: byId('hudEdges'),
            hudTimer: byId('hudTimer'),
            hudPrimary: byId('hudPrimary'),
            hudSecondary: byId('hudSecondary'),
            hudNotice: byId('hudNotice'),
            hudBar: byId('hudBar'),
            hudPause: byId('hudPauseBtn'),
            hudStop: byId('hudStopBtn'),
            hudExit: byId('hudExitBtn'),
            hudSeek: byId('hudSeek'),
            hudVolume: byId('hudVolume'),
            hudMute: byId('hudMuteBtn'),
            climaxList: byId('playerClimaxList'),
            fileInput: byId('playerFileInput'),
            chooseBtn: byId('playerChooseBtn'),
            primaryBtn: byId('playerPrimaryBtn'),
            primaryInput: byId('playerPrimaryInput'),
            secondaryBtn: byId('playerSecondaryBtn'),
            secondaryInput: byId('playerSecondaryInput'),
            bothBtn: byId('playerBothBtn'),
            clearScriptsBtn: byId('playerClearScriptsBtn'),
            heatmap: byId('playerHeatmap'),
            heatmapHint: byId('playerHeatmapHint'),
            clearBtn: byId('playerClearBtn'),
            dropZone: byId('playerDrop'),
            packRow: byId('playerPackRow'),
            packSelect: byId('playerPackSelect'),
            pairList: byId('playerPairList'),
            error: byId('playerError'),
            playBtn: byId('playerPlayBtn'),
            muteBtn: byId('playerMuteBtn'),
            seek: byId('playerSeek'),
            scrub: byId('playerScrub'),
            seekThumb: byId('playerSeekThumb'),
            seekHeat: byId('playerSeekHeat'),
            markBtn: byId('playerMarkBtn'),
            time: byId('playerTime'),
            offsetMinus: byId('playerOffsetMinus'),
            offsetPlus: byId('playerOffsetPlus'),
            offsetValue: byId('playerOffsetValue'),
            theaterBtn: byId('playerTheaterBtn'),
            fullscreenBtn: byId('playerFullscreenBtn'),
            formatHint: byId('playerFormatHint'),
            videoUrl: byId('playerVideoUrl'),
            videoUrlBtn: byId('playerVideoUrlBtn')
        },
        handlers: {
            transport: () => ({
                coupled: videoCoupled({
                    activeMode: state.activeMode,
                    hasTrack: Boolean(scriptFeed?.hasTrack()),
                    hasVideo: Boolean(player?.hasVideo())
                }),
                sessionStatus: state.sessionStatus
            }),
            canChangeFiles: () => (state.activeMode === 'script' && (state.sessionStatus === 'RUNNING' || state.sessionStatus === 'PAUSED' || state.sessionStatus === 'RAMPDOWN')
                ? 'Press STOP before changing the files.'
                : null),
            onScript: (script) => {
                loadedScriptHash = script.hash || '';
                scriptFeed.setTrack(script.track, script.meta);
                player?.setOffset(offsetFor(storedScriptOffsets(), script.hash));
                loadedClimaxMarks = climaxMarksFor(storedClimaxMarks(), script.hash);
                player?.setClimaxMarks(loadedClimaxMarks);
                if (state.teaseMode !== 'script') strokeBeforeScript = state.teaseMode || 'classic';
                applyModeSelection('script');
                channelConfig = 'primary';
                paintPlayerChannels();
                checkReadiness();
            },
            onSecondary: (script) => {
                secondaryTrack = script.track || null;
                channelConfig = 'secondary';
                paintPlayerChannels();
            },
            onSecondaryCleared: () => {
                secondaryTrack = null;
                paintPlayerChannels();
            },
            onClimax: (marks) => {
                loadedClimaxMarks = Array.isArray(marks) ? marks.slice() : [];
                if (!loadedScriptHash) return;
                const next = rememberClimaxMarks(storedClimaxMarks(), loadedScriptHash, loadedClimaxMarks, Date.now());
                safeSet(SCRIPT_CLIMAX_STORAGE_KEY, JSON.stringify(next));
            },
            onScriptCleared: () => {
                loadedScriptHash = '';
                loadedClimaxMarks = [];
                scriptFeed.setTrack(null);
                if (state.teaseMode === 'script') {
                    applyModeSelection(strokeBeforeScript && strokeBeforeScript !== 'script' ? strokeBeforeScript : 'classic');
                } else syncFollowScript();
                paintPlayerChannels();
                checkReadiness();
            },
            onImmersive: (on) => placeSessionControls(Boolean(on)),
            onControlActivity: () => syncSessionControlChrome(),
            onPlayRequest: () => {
                if (state.sessionStatus === 'PAUSED') resumePausedSession();
                else playPauseBtn?.click();
            },
            onPauseRequest: () => {
                if (state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN') {
                    if (pauseSession('Paused.', 'player')) noteSessionPause('player');
                }
            },
            onEnded: () => {
                const live = state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN' || state.sessionStatus === 'PAUSED';
                if (!live) return;
                if (advancedSettings.scriptContinueAfterVideo) {
                    continueAfterVideo();
                    return;
                }
                if (state.activeMode === 'survival' || state.activeMode === 'calibrate') return;
                if (state.sessionStatus === 'RUNNING' && !state.endgameFired) {
                    state.scriptVideoClock = true;
                    state.chosenTargetSeconds = Math.max(1, state.sessionSeconds);
                    state.endgameFired = true;
                    handleTargetTimeReached();
                }
            },
            onDuration: () => {
                if (state.sessionStatus !== 'RUNNING' || state.endgameFired) return;
                if (advancedSettings.scriptContinueAfterVideo) return;
                if (!(state.activeMode === 'script' || state.teaseMode === 'script')) return;
                applyVideoSessionLength();
                updateTimerDisplay();
            },
            onStall: (seconds) => {
                if (state.activeMode === 'script' && state.sessionStatus === 'RUNNING') triggerDisconnectAlert(describeVideoStall(seconds), 'video');
            },
            onMediaError: (message) => {
                if (state.activeMode === 'script' && state.sessionStatus !== 'IDLE') triggerDisconnectAlert(`${message} Every toy was stopped and the session paused.`, 'video');
            },
            onOffset: (ms) => {
                if (!loadedScriptHash) return;
                const next = rememberOffset(storedScriptOffsets(), loadedScriptHash, ms, Date.now());
                safeSet(SCRIPT_OFFSETS_STORAGE_KEY, JSON.stringify(next));
            },
            onHudPause: () => { if (state.sessionStatus === 'RUNNING' || state.sessionStatus === 'RAMPDOWN') playPauseBtn?.click(); },
            onHudStop: () => stopBtn?.click(),
            onVideo: () => renderPlayerHardwareNotice(),
            onPlayButton: () => {
                if (state.sessionStatus === 'PAUSED') resumePausedSession();
                else playPauseBtn?.click();
            }
        }
    });
    const STROKE_MODEL_DETAILS = {
        cactus: 'Strokes get shorter as your heart rate climbs. At your edge, the toy skips strokes and the video keeps going.',
        keep: 'Strokes stay the shape in the file. Your heart rate only turns them down. A pause in the file is a real stop.'
    };
    function renderStrokeModel() {
        const model = advancedSettings.scriptStrokeModel === 'keep' ? 'keep' : 'cactus';
        document.querySelectorAll('.stroke-model-card').forEach((card) => {
            const on = card.getAttribute('data-stroke-model') === model;
            const check = card.querySelector('.stroke-model-check');
            const title = card.querySelector('.font-bold');
            if (on) {
                card.className = 'stroke-model-card text-left p-2 rounded-xl bg-purple-950/20 border border-purple-800 hover:border-purple-600 transition cursor-pointer flex flex-col justify-between';
                if (title) title.className = 'font-bold text-[11px] text-purple-300 flex justify-between items-center gap-1';
                check?.classList.remove('hidden');
            } else {
                card.className = 'stroke-model-card text-left p-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition cursor-pointer flex flex-col justify-between';
                if (title) title.className = 'font-bold text-[11px] text-slate-200 flex justify-between items-center gap-1';
                check?.classList.add('hidden');
            }
        });
        const detail = document.getElementById('strokeModelDetail');
        if (detail) detail.textContent = STROKE_MODEL_DETAILS[model];
    }
    document.querySelectorAll('.stroke-model-card').forEach((card) => {
        card.addEventListener('click', () => {
            const next = card.getAttribute('data-stroke-model') === 'keep' ? 'keep' : 'cactus';
            advancedSettings.scriptStrokeModel = next;
            if (isRemoteMirror) sendPeerCommand({ type: 'SET_SETTINGS', settings: { scriptStrokeModel: next } });
            else if (!isRemotePage) persistSettings();
            renderStrokeModel();
            updateEngine();
        });
    });
    renderStrokeModel();
    document.getElementById('playerFollowScript')?.addEventListener('change', () => {
        if (isRemoteViewer) {
            syncFollowScript();
            return;
        }
        const on = document.getElementById('playerFollowScript').checked;
        if (on) {
            if (state.teaseMode !== 'script') strokeBeforeScript = state.teaseMode || 'classic';
            applyModeSelection('script');
        } else if (state.teaseMode === 'script') {
            applyModeSelection(strokeBeforeScript && strokeBeforeScript !== 'script' ? strokeBeforeScript : 'classic');
        }
        syncFollowScript();
        if (isRemoteController || isRemoteMirror) sendPeerCommand({ type: 'MODE_CHANGE', mode: state.teaseMode, enabled: true });
        else syncTelemetry();
    });
    function togglePlayer(force) {
        const section = document.getElementById('playerSection');
        const body = document.getElementById('playerBody');
        const header = document.getElementById('playerHeaderBtn');
        if (!section || !body) return;
        const open = typeof force === 'boolean' ? force : body.dataset.player !== 'on';
        section.classList.remove('hidden');
        body.classList.remove('hidden');
        if (!open && player && typeof player.leaveImmersive === 'function') player.leaveImmersive();
        header?.setAttribute('aria-expanded', open ? 'true' : 'false');
        placeSessionSetup(open);
        if (!open) channelConfig = null;
        paintPlayerChannels();
    }
    document.getElementById('playerHeaderBtn')?.addEventListener('click', () => togglePlayer());
    document.getElementById('playerToggleBtn')?.addEventListener('click', () => togglePlayer());
    document.getElementById('playerPrimaryConfigBtn')?.addEventListener('click', () => {
        channelConfig = channelConfig === 'primary' ? null : 'primary';
        paintPlayerChannels();
    });
    document.getElementById('playerSecondaryConfigBtn')?.addEventListener('click', () => {
        channelConfig = channelConfig === 'secondary' ? null : 'secondary';
        paintPlayerChannels();
    });
    document.getElementById('playerPrimaryEdgeBtn')?.addEventListener('click', () => {
        if (player?.script()) player.clearPrimary();
        else paintPlayerChannels();
    });
    document.getElementById('playerSecondaryEdgeBtn')?.addEventListener('click', () => {
        if (player?.secondary()) player.clearSecondaryScript();
        else paintPlayerChannels();
    });
    document.getElementById('playerClearPrimaryBtn')?.addEventListener('click', () => player?.clearPrimary());
    document.getElementById('playerClearSecondaryBtn')?.addEventListener('click', () => player?.clearSecondaryScript());
    function bindClimaxSeconds(id, key, read, write) {
        const input = document.getElementById(id);
        if (!input) return;
        input.value = String(read());
        input.addEventListener('change', () => {
            const next = write(input.value);
            input.value = String(next);
            if (isRemoteMirror) sendPeerCommand({ type: 'SET_SETTINGS', settings: { [key]: next } });
            else if (!isRemotePage) persistSettings();
        });
    }
    bindClimaxSeconds(
        'scriptClimaxRampSeconds',
        'scriptClimaxRampSeconds',
        () => clampClimaxPhaseSeconds(advancedSettings.scriptClimaxRampSeconds, DEFAULT_CLIMAX_RAMP_SECONDS),
        (value) => { advancedSettings.scriptClimaxRampSeconds = clampClimaxPhaseSeconds(value, DEFAULT_CLIMAX_RAMP_SECONDS); return advancedSettings.scriptClimaxRampSeconds; }
    );
    bindClimaxSeconds(
        'scriptClimaxSeconds',
        'scriptClimaxSeconds',
        () => clampClimaxSeconds(advancedSettings.scriptClimaxSeconds),
        (value) => { advancedSettings.scriptClimaxSeconds = clampClimaxSeconds(value); return advancedSettings.scriptClimaxSeconds; }
    );
    bindClimaxSeconds(
        'scriptClimaxEaseSeconds',
        'scriptClimaxEaseSeconds',
        () => clampClimaxPhaseSeconds(advancedSettings.scriptClimaxEaseSeconds, DEFAULT_CLIMAX_EASE_SECONDS),
        (value) => { advancedSettings.scriptClimaxEaseSeconds = clampClimaxPhaseSeconds(value, DEFAULT_CLIMAX_EASE_SECONDS); return advancedSettings.scriptClimaxEaseSeconds; }
    );
    const continueAfter = document.getElementById('scriptContinueAfterVideo');
    if (continueAfter) {
        continueAfter.checked = Boolean(advancedSettings.scriptContinueAfterVideo);
        continueAfter.addEventListener('change', () => {
            advancedSettings.scriptContinueAfterVideo = continueAfter.checked;
            if (isRemoteMirror) sendPeerCommand({ type: 'SET_SETTINGS', settings: { scriptContinueAfterVideo: continueAfter.checked } });
            else if (!isRemotePage) persistSettings();
            if (isRemotePage) return;
            if (state.sessionStatus === 'RUNNING' && !state.endgameFired) {
                if (!continueAfter.checked) applyVideoSessionLength();
                else {
                    state.scriptVideoClock = false;
                    if (Number.isFinite(state.configuredTargetSeconds)) state.chosenTargetSeconds = state.configuredTargetSeconds;
                }
                updateTimerDisplay();
            }
        });
    }
    const beatToggle = document.getElementById('beatSyncToggle');
    if (beatToggle && handyHsp) {
        const savedOn = safeGet(BEAT_SYNC_CONSENT_KEY, '') === 'yes' && safeGet(BEAT_SYNC_STORAGE_KEY, '') === 'on';
        beatToggle.checked = savedOn;
        if (savedOn) handyHsp.setBeatSync(true);
        beatToggle.addEventListener('change', () => {
            if (beatToggle.checked && safeGet(BEAT_SYNC_CONSENT_KEY, '') !== 'yes') {
                if (!window.confirm(BEAT_SYNC_CONSENT_TEXT)) {
                    beatToggle.checked = false;
                    return;
                }
                safeSet(BEAT_SYNC_CONSENT_KEY, 'yes');
            }
            handyHsp.setBeatSync(beatToggle.checked);
            safeSet(BEAT_SYNC_STORAGE_KEY, beatToggle.checked ? 'on' : 'off');
            const line = document.getElementById('beatSyncRoute');
            if (line) {
                line.textContent = beatToggle.checked
                    ? 'On. With a funscript, the next few seconds of stroke positions go to The Handy. Firmware 4 or later.'
                    : 'Off. The Handy follows speed and depth. It does not chase each stroke in a file.';
            }
        });
        beatToggle.dispatchEvent(new Event('change'));
    }
    startLocalApp();
}

const loadedAppScripts = { stroke: '', vib: '' };

async function loadAppScript(which, file) {
    if (!file || !file.id || !player) return;
    if (loadedAppScripts[which] === file.id) return;
    const response = await fetch(`/app/script?id=${encodeURIComponent(file.id)}`);
    if (!response.ok) return;
    const body = await response.json();
    if (!body || typeof body.text !== 'string' || !body.name) return;
    const blob = new File([body.text], body.name, { type: 'application/json' });
    const ok = which === 'vib' ? await player.chooseSecondary(blob) : await player.choosePrimary(blob);
    if (ok) loadedAppScripts[which] = file.id;
}

function startLocalApp() {
    const card = document.getElementById('appSyncCard');
    if (!card || !player) return;
    fetch('/edgeloop-app.json', { cache: 'no-store' }).then((response) => {
        if (!response.ok) return null;
        return response.json();
    }).then((info) => {
        if (!info || info.app !== true) return;
        card.classList.remove('hidden');
        const hostInput = document.getElementById('appHeadsetHost');
        const portInput = document.getElementById('appHeadsetPort');
        const kindInput = document.getElementById('appSyncKind');
        const passwordInput = document.getElementById('appVlcPassword');
        const help = document.getElementById('appSyncHelp');
        const libraryInput = document.getElementById('appLibraryPath');
        const status = document.getElementById('appSyncStatus');
        const VLC_HELP = 'VLC plays the video on this computer. In VLC: Preferences, Show All, Interface, Main interfaces, turn on Web. Then Interface, Main interfaces, Lua, and set the HTTP password if you want one. Leave the password here empty when VLC has none. Port 8080 is the usual one. Play a file whose name matches a script in the folder.';
        const HEADSET_HELP = 'HereSphere or DeoVR plays the video. This app follows its clock and runs the toys. In the headset, turn on the timestamp server and put that address here. Port 23554 is the usual one. To test without a headset, choose VLC.';
        function applyKind() {
            const vlc = kindInput && kindInput.value === 'vlc';
            passwordInput?.classList.toggle('hidden', !vlc);
            if (help) help.textContent = vlc ? VLC_HELP : HEADSET_HELP;
            if (hostInput && !hostInput.value) hostInput.placeholder = vlc ? '127.0.0.1' : '192.168.1.20';
            if (portInput && document.activeElement !== portInput) {
                const current = Number(portInput.value);
                if (!current || current === 23554 || current === 8080) portInput.value = vlc ? '8080' : '23554';
            }
        }
        kindInput?.addEventListener('change', applyKind);
        const source = new EventSource('/app/events');
        source.onmessage = (event) => {
            let data = null;
            try { data = JSON.parse(event.data); } catch (e) { return; }
            if (!data || data.type !== 'sync') return;
            if (kindInput && data.source && document.activeElement !== kindInput && kindInput.value !== data.source) {
                kindInput.value = data.source === 'vlc' ? 'vlc' : 'headset';
                applyKind();
            }
            if (hostInput && data.host && document.activeElement !== hostInput) hostInput.value = data.host;
            if (portInput && data.port && document.activeElement !== portInput) portInput.value = String(data.port);
            if (libraryInput && data.library && document.activeElement !== libraryInput) libraryInput.value = data.library;
            if (player.usingExternalClock() || data.connected) {
                player.followExternal({
                    state: data.state === 'playing' ? 'playing' : 'paused',
                    mediaMs: data.mediaMs,
                    rate: data.rate
                });
            }
            const video = data.name ? `Video: ${data.name}. ` : '';
            const script = data.stroke ? `Script: ${data.stroke.name}. ` : (data.name ? 'No script with that name in the folder. ' : '');
            const who = data.source === 'vlc' ? 'VLC' : 'Headset';
            const link = data.connected ? `${who} connected. ` : (data.error || 'Not connected. ');
            const count = data.libraryCount ? `${data.libraryCount} scripts in the folder. ` : '';
            if (status) status.textContent = `${link}${count}${video}${script}Start the session here once a heart-rate monitor and a toy are connected. The player only supplies the time.`;
            if (data.scriptChanged) {
                loadAppScript('stroke', data.stroke).catch(() => {});
                loadAppScript('vib', data.vib).catch(() => {});
            }
        };
        document.getElementById('appConnectBtn')?.addEventListener('click', () => {
            fetch('/app/connect', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    kind: kindInput ? kindInput.value : 'headset',
                    host: hostInput ? hostInput.value : '',
                    port: portInput ? portInput.value : 23554,
                    password: passwordInput ? passwordInput.value : ''
                })
            }).then((response) => response.json()).then((body) => {
                if (status && body && body.error) status.textContent = body.error;
            }).catch(() => {
                if (status) status.textContent = 'Could not reach the local app.';
            });
        });
        document.getElementById('appQuitBtn')?.addEventListener('click', () => {
            if (status) status.textContent = 'EdgeLoop is closing. The player connection closes with it.';
            fetch('/app/quit', { method: 'POST' }).catch(() => {});
        });
        document.getElementById('appLibraryBtn')?.addEventListener('click', () => {
            fetch('/app/library', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ path: libraryInput ? libraryInput.value : '' })
            }).then((response) => response.json()).then((body) => {
                if (status && body && body.error) status.textContent = body.error;
                else if (status && body && body.ok) status.textContent = `${body.count} videos and scripts in that folder.`;
            }).catch(() => {
                if (status) status.textContent = 'Could not read that folder.';
            });
        });
    }).catch(() => {});
}

function setupVrMirror() {
    const stored = safeGet('edgeloop_vr_layout', 'on');
    document.body.classList.toggle('vr-ui', stored !== 'off');
    const bar = document.getElementById('sessionTransport');
    if (bar && !document.getElementById('vrReconnectHr')) {
        const box = document.createElement('div');
        box.className = 'flex flex-wrap gap-2 mt-2';
        box.innerHTML = ''
            + '<button id="vrReconnectHr" type="button" class="bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold py-3 px-3 rounded-xl text-xs cursor-pointer">Reconnect heart rate</button>'
            + '<button id="vrReconnectHandy" type="button" class="bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold py-3 px-3 rounded-xl text-xs cursor-pointer">Reconnect Handy</button>'
            + '<button id="vrLayoutToggle" type="button" class="bg-emerald-800 hover:bg-emerald-700 border border-emerald-600 text-white font-bold py-3 px-3 rounded-xl text-xs cursor-pointer">VR layout</button>';
        bar.appendChild(box);
        document.getElementById('vrReconnectHr')?.addEventListener('click', () => sendPeerCommand({ type: 'RECONNECT_HR' }));
        document.getElementById('vrReconnectHandy')?.addEventListener('click', () => sendPeerCommand({ type: 'RECONNECT_HANDY' }));
        const layoutBtn = document.getElementById('vrLayoutToggle');
        const paintLayout = () => {
            if (layoutBtn) layoutBtn.textContent = document.body.classList.contains('vr-ui') ? 'VR layout on' : 'VR layout off';
        };
        paintLayout();
        layoutBtn?.addEventListener('click', () => {
            document.body.classList.toggle('vr-ui');
            safeSet('edgeloop_vr_layout', document.body.classList.contains('vr-ui') ? 'on' : 'off');
            paintLayout();
        });
    }
    document.addEventListener('input', (event) => {
        if (!document.body.classList.contains('vr-ui')) return;
        const el = event.target;
        if (!el || el.type !== 'range') return;
        const n = Number(el.value);
        if (!Number.isFinite(n)) return;
        const min = el.min === '' ? n : Number(el.min);
        const max = el.max === '' ? n : Number(el.max);
        const snapped = Math.max(min, Math.min(max, Math.round(n / 5) * 5));
        if (snapped !== n) el.value = String(snapped);
    }, true);
}

// Boot Initialization
initHandyRoleUI();
renderLearningStatus();
syncParamsUI();
// A persisted mic setting waits for a tap (browser gesture rule).
if (advancedSettings.micEnabled && !isRemotePage) showMicReenable(true);
setVoiceLinesShown(advancedSettings.voiceLinesShown !== false);
if (advancedSettings.voiceEnabled) paintIdlePrompt();
watchChartResize(document.getElementById('hrChart'), redrawChart);
if (isRemotePage && remoteRoom) {
    lockRemoteLimitInputs();
    if (isRemoteMirror) setupVrMirror();
    lockRemoteControls();
    const started = initRemotePeer(remoteRoom, isRemoteMirror ? 'mirror' : (isRemoteViewer ? 'viewer' : 'controller'), {
        onConnected: () => {
            remoteLinkUp = true;
            remoteLinkLost = false;
            lastTelemetryAt = Date.now();
            setRemoteRoleStatus('Live');
            hideAlertBanner('remote');
        },
        onTelemetryReceived: applyRemoteTelemetry,
        onDisconnected: () => {
            remoteLinkUp = false;
            markRemoteLinkLost('Host disconnected. Reload this link once the host has reopened Share Control.');
        },
        onSignallingLost: () => setRemoteRoleStatus(remoteLinkLost ? 'Disconnected' : 'Signalling lost'),
        onPeerClosed: () => {
            remoteLinkUp = false;
            markRemoteLinkLost('The signalling connection closed. Reload this link to reconnect.');
        },
        onPeerError: (message) => {
            remoteLinkUp = false;
            markRemoteLinkLost(`Signalling error: ${message}.`);
        }
    });
    if (!started) {
        markRemoteLinkLost('This remote link cannot start: the PeerJS signalling library could not be loaded (CDN blocked or offline).');
        setRemoteRoleStatus('Unavailable');
    }
}
checkReadiness();
updateEngine();
redrawChart();
if (!isRemotePage) maybeShowFirstRunWizard();

// HRV is holding the wearer at the edge: used by the stall guard and by the
// games' release checks, which otherwise only look at heart rate. False
// whenever HRV is off or has no usable baseline.
function hrvGuardHold() {
    if (!advancedSettings.hrvEnabled) return false;
    const combine = resolveHrvCombine(advancedSettings.hrvCombine);
    // "Agree unless one is strong": hold a guard or game only while the
    // blended rule itself is holding, not merely because the plain HRV
    // signal is on.
    if (combine === 'agree') return Boolean(state.hrvAgreeHold);
    if (!state.hrvHolding) return false;
    // In "HR and HRV" mode the heart rate still has to be at the mark, so
    // HRV alone does not hold a guard or a game there.
    return combine !== 'both';
}

function loadHrvSettingsUi() {
    const set = (id, value) => { const el = document.getElementById(id); if (el) el.value = value; };
    const toggle = document.getElementById('hrvEnabledToggle');
    if (toggle) toggle.checked = advancedSettings.hrvEnabled === true;
    set('hrvWindowSecondsInput', clampHrvWindowSeconds(advancedSettings.hrvWindowSeconds));
    set('hrvThresholdPercentInput', clampHrvThresholdPercent(advancedSettings.hrvThresholdPercent));
    set('hrvSustainSecondsInput', clampHrvSustainSeconds(advancedSettings.hrvSustainSeconds));
    set('hrvBaselineSecondsInput', clampHrvBaselineSeconds(advancedSettings.hrvBaselineSeconds));
    set('hrvBaselineMsInput', clampHrvBaselineMs(advancedSettings.hrvBaselineMs));
    set('hrvWeightInput', clampHrvWeight(advancedSettings.hrvWeight));
    set('hrvCombineSelect', resolveHrvCombine(advancedSettings.hrvCombine));
    set('hrvDirectionSelect', resolveHrvDirection(advancedSettings.hrvDirection));
    set('hrvStrongAlonePercentInput', clampHrvStrongAlonePercent(advancedSettings.hrvStrongAlonePercent));
    set('hrvSlightHrPercentInput', clampHrvSlightHrPercent(advancedSettings.hrvSlightHrPercent));
    set('hrvSlightHrvPercentInput', clampHrvSlightHrvPercent(advancedSettings.hrvSlightHrvPercent));
    const driftToggle = document.getElementById('hrvBaselineDriftToggle');
    if (driftToggle && document.activeElement !== driftToggle) driftToggle.checked = advancedSettings.hrvBaselineDrift !== false;
    const driftKnobs = document.getElementById('hrvDriftKnobs');
    if (driftKnobs) driftKnobs.classList.toggle('hidden', advancedSettings.hrvBaselineDrift === false);
    set('hrvDriftMinutesInput', advancedSettings.hrvDriftMinutes ?? 3);
}

function saveHrvSettingsUi() {
    const val = (id) => document.getElementById(id)?.value;
    const toggle = document.getElementById('hrvEnabledToggle');
    if (toggle) advancedSettings.hrvEnabled = toggle.checked === true;
    advancedSettings.hrvWindowSeconds = clampHrvWindowSeconds(val('hrvWindowSecondsInput'));
    advancedSettings.hrvThresholdPercent = clampHrvThresholdPercent(val('hrvThresholdPercentInput'));
    advancedSettings.hrvSustainSeconds = clampHrvSustainSeconds(val('hrvSustainSecondsInput'));
    advancedSettings.hrvBaselineSeconds = clampHrvBaselineSeconds(val('hrvBaselineSecondsInput'));
    advancedSettings.hrvBaselineMs = clampHrvBaselineMs(val('hrvBaselineMsInput'));
    advancedSettings.hrvWeight = clampHrvWeight(val('hrvWeightInput'));
    advancedSettings.hrvCombine = resolveHrvCombine(val('hrvCombineSelect'));
    advancedSettings.hrvDirection = resolveHrvDirection(val('hrvDirectionSelect'));
    advancedSettings.hrvStrongAlonePercent = clampHrvStrongAlonePercent(val('hrvStrongAlonePercentInput'));
    advancedSettings.hrvSlightHrPercent = clampHrvSlightHrPercent(val('hrvSlightHrPercentInput'));
    advancedSettings.hrvSlightHrvPercent = clampHrvSlightHrvPercent(val('hrvSlightHrvPercentInput'));
    const driftToggle = document.getElementById('hrvBaselineDriftToggle');
    if (driftToggle) advancedSettings.hrvBaselineDrift = driftToggle.checked !== false;
    advancedSettings.hrvDriftMinutes = sanitizeSetting('hrvDriftMinutes', val('hrvDriftMinutesInput'));
}


// ---- Handy session values: starting vs current, and saving on request ----

// Show the session intensity on the slider without making it the saved
// starting intensity. Setting .value fires no input event, so the starting
// value and state.intensityValue stay as they were until a save.
function paintIntensityReadout(internal) {
    if (!intensityValDisplay) return;
    const val = Math.round(Number(internal) || 0);
    intensityValDisplay.textContent = intensityLabel(val);
    intensityValDisplay.className = val > 65
        ? 'font-mono font-bold text-rose-400 shrink-0'
        : (val < 35 ? 'font-mono font-bold text-emerald-400 shrink-0' : 'font-mono font-bold text-amber-400 shrink-0');
}

function intensityLabel(v) {
    return `${Math.round(50 + (Number(v) || 0))}%`;
}

function renderHandySession() {
    const sEl = document.getElementById('handySessionStroke');
    const btn = document.getElementById('handySessionSaveBtn');
    const note = document.getElementById('handySessionNote');
    const panel = document.getElementById('handySessionPanel');
    const strokeLine = document.getElementById('handySessionStrokeLine');
    const modalLine = document.getElementById('handySessionStrokeModalLine');
    if (!sEl && !panel) return;
    const now = currentIntensity(handySession);
    if (!isRemotePage && intensitySlider && document.activeElement !== intensitySlider && String(intensitySlider.value) !== String(now)) {
        intensitySlider.value = String(now);
    }
    const st = handySession.startStroke;
    const cur = currentStroke(handySession);
    const strokeText = `${Math.round(cur.min)}-${Math.round(cur.max)}%`;
    if (sEl) sEl.textContent = strokeText;
    const modalStroke = document.getElementById('handySessionStrokeModal');
    if (modalStroke) modalStroke.textContent = strokeText;
    paintIntensityReadout(now);
    const dirtyStroke = strokeChanged(handySession);
    const dirty = intensityChanged(handySession) || dirtyStroke;
    if (panel) panel.classList.toggle('hidden', !dirty);
    if (btn) btn.disabled = !dirty || isRemotePage;
    if (strokeLine) strokeLine.classList.toggle('hidden', !dirtyStroke);
    if (modalLine) modalLine.classList.toggle('hidden', !dirtyStroke);
    if (note) {
        note.classList.toggle('hidden', !dirty);
        note.textContent = dirtyStroke
            ? `Stroke is ${Math.round(cur.min)}-${Math.round(cur.max)}% for this session. It started at ${Math.round(st.min)}-${Math.round(st.max)}%.`
            : (handySession.active ? 'Intensity moved for this session. Not saved.' : 'Session ended. Save to keep this as the starting intensity, or start again to go back.');
    }
}

// Save the current session values as the new starting values. Only runs when
// the wearer presses the button. Intensity becomes the slider value. A stroke
// set with the buttons becomes the saved Handy setup stroke range.
function saveHandySessionValues() {
    if (isRemotePage) return false;
    const vals = savedStartingValues(handySession);
    const strokeSaved = Boolean(vals.stroke);
    state.intensityValue = vals.intensity;
    clearIntensityCreep();
    if (intensitySlider) intensitySlider.value = String(vals.intensity);
    paintIntensityReadout(vals.intensity);
    if (strokeSaved) {
        advancedSettings.handyHwMin = Math.round(vals.stroke.min);
        advancedSettings.handyHwMax = Math.round(vals.stroke.max);
        syncHwEnvelopeInputs();
        persistSettings();
    }
    markSaved(handySession, { strokeSaved });
    renderHandySession();
    if (!isRemotePage) updateEngine();
    return true;
}

document.getElementById('handySessionSaveBtn')?.addEventListener('click', () => saveHandySessionValues());
renderHandySession();


document.getElementById('showSecondaryInfoBtn')?.addEventListener('click', (event) => {
    event.preventDefault();
    const info = document.getElementById('showSecondaryInfo');
    const btn = document.getElementById('showSecondaryInfoBtn');
    if (!info || !btn) return;
    const open = info.classList.contains('hidden');
    info.classList.toggle('hidden', !open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
});

document.getElementById('liveCalibrationInfoBtn')?.addEventListener('click', () => {
    const info = document.getElementById('liveCalibrationInfo');
    const btn = document.getElementById('liveCalibrationInfoBtn');
    if (!info || !btn) return;
    const open = info.classList.contains('hidden');
    info.classList.toggle('hidden', !open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
});

document.getElementById('intensityCreepInfoBtn')?.addEventListener('click', () => {
    const info = document.getElementById('intensityCreepInfo');
    const btn = document.getElementById('intensityCreepInfoBtn');
    if (!info || !btn) return;
    const open = info.classList.contains('hidden');
    info.classList.toggle('hidden', !open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
});

function saveMainHrvControls() {
    saveHrvSettingsUi();
    if (isRemoteMirror) {
        sendPeerCommand({
            type: 'SET_SETTINGS',
            settings: {
                hrvEnabled: advancedSettings.hrvEnabled,
                hrvWindowSeconds: advancedSettings.hrvWindowSeconds,
                hrvThresholdPercent: advancedSettings.hrvThresholdPercent,
                hrvSustainSeconds: advancedSettings.hrvSustainSeconds,
                hrvBaselineSeconds: advancedSettings.hrvBaselineSeconds,
                hrvBaselineMs: advancedSettings.hrvBaselineMs,
                hrvWeight: advancedSettings.hrvWeight,
                hrvCombine: advancedSettings.hrvCombine,
                hrvDirection: advancedSettings.hrvDirection,
                hrvStrongAlonePercent: advancedSettings.hrvStrongAlonePercent,
                hrvSlightHrPercent: advancedSettings.hrvSlightHrPercent,
                hrvSlightHrvPercent: advancedSettings.hrvSlightHrvPercent
            }
        });
        return;
    }
    if (isRemotePage) return;
    persistSettings();
    loadHrvSettingsUi();
    renderHrvSettingsVisibility();
    updateEngine();
}
for (const id of ['hrvEnabledToggle', 'hrvWindowSecondsInput', 'hrvThresholdPercentInput', 'hrvCombineSelect']) {
    document.getElementById(id)?.addEventListener('change', saveMainHrvControls);
}

function paintLiveSessionValues() {
    const c = liveCalibration;
    const { base, ctx } = currentLiveContext();
    const showFor = (target) => {
        const drop = c.hrDrop[target] || 0;
        const start = Number.isFinite(c.startHr[target]) ? c.startHr[target] : (target === 'dual' ? base.dualMaxHr : base.maxHr);
        const ceiling = target === 'dual' ? base.dualMaxHr : base.maxHr;
        const current = drop
            ? Math.min(ceiling, Math.max(liveHrFloor(ctx.minHr, ceiling), Math.round((ceiling - drop) * 10) / 10))
            : ceiling;
        return { start, current, changed: drop > 0 && current !== start };
    };
    const paint = (id, info) => {
        const el = document.getElementById(id);
        if (!el) return;
        if (!info.changed) {
            el.textContent = '';
            el.classList.add('hidden');
            return;
        }
        el.textContent = `Session ${info.current}`;
        el.classList.remove('hidden');
    };
    paint('liveSessionSingle', showFor('single'));
    paint('liveSessionDual', showFor('dual'));
    const hrv = document.getElementById('liveSessionHrv');
    if (hrv) {
        const start = Number.isFinite(c.startHrv) ? c.startHrv : ctx.hrvThreshold;
        const current = tunedHrv(c, ctx.hrvThreshold);
        if (c.hrvDrop > 0 && current !== start) {
            hrv.textContent = `Session ${Math.round(current * 10) / 10}%`;
            hrv.classList.remove('hidden');
        } else {
            hrv.textContent = '';
            hrv.classList.add('hidden');
        }
    }
}

const SHOW_SECONDARY_KEY = 'edgeloopShowSecondary';
function showSecondaryWanted() {
    try { return localStorage.getItem(SHOW_SECONDARY_KEY) === '1'; } catch { return false; }
}
function renderSecondaryVisibility() {
    const connected = stimulationRoles().hasSecondary;
    const show = connected || showSecondaryWanted();
    const toggle = document.getElementById('showSecondaryToggle');
    if (toggle) {
        toggle.checked = showSecondaryWanted();
        const row = document.getElementById('showSecondaryToggleWrap');
        if (row) row.classList.toggle('hidden', connected);
        const info = document.getElementById('showSecondaryInfo');
        const infoBtn = document.getElementById('showSecondaryInfoBtn');
        if (connected && info) {
            info.classList.add('hidden');
            infoBtn?.setAttribute('aria-expanded', 'false');
        }
        const label = document.getElementById('showSecondaryLabel');
        if (label) label.textContent = showSecondaryWanted() ? 'Secondary shown' : 'No secondary';
    }
    for (const id of ['secondaryChannelPanel', 'hudSecondaryWrap', 'dualMaxTile', 'playerSecondaryConfigBtn']) {
        const el = document.getElementById(id);
        if (!el) continue;
        el.classList.toggle('hidden', !show);
        el.style.display = show ? '' : 'none';
    }
    if (!show) document.getElementById('playerSecondaryConfig')?.classList.add('hidden');
}
document.getElementById('showSecondaryToggle')?.addEventListener('change', (event) => {
    try { localStorage.setItem(SHOW_SECONDARY_KEY, event.target.checked ? '1' : '0'); } catch {}
    renderSecondaryVisibility();
});
renderSecondaryVisibility();

function renderHrvSettingsVisibility() {
    const on = advancedSettings.hrvEnabled === true;
    document.querySelectorAll('.hrv-detail-tile').forEach((el) => {
        el.classList.toggle('hidden', !on);
        el.style.display = on ? '' : 'none';
    });
    const setup = document.getElementById('hrvSetupBlock');
    if (setup) {
        setup.classList.toggle('hidden', !on);
        setup.style.display = on ? '' : 'none';
    }
}

layoutDeviceCards();
