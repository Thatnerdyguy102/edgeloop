// Read-back of Handy button changes (up/down stroke, left/right speed) with a mocked fetch.
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { connectHandy, disconnectHandy, dispatchHandy, readDeviceButtons, setHandyHandlers, checkPatternMode, setHandyConnectionPreference, redecideStrokeControl, getHandyConnectionStatus } from './handy.js';
import { HANDY_API_BASE } from './handy-protocol.js';
import { HANDY_V3_BASE } from './handy-hsp-protocol.js';

const KEY = 'buttons-key';
let calls = [];
let device = { min: 5, max: 95, velocity: 50 };
let watched = true;
let strokeReports = [];
let speedReports = [];
let mode = 0;
let patternCalls = 0;
let hampState = 2;
let v3Available = true;
let fwVersion = '4.4.0';
let modePutOk = true;
let velocityGate = null;
let velocitySample = null;

const tick = (ms) => new Promise((r) => setTimeout(r, ms));
const sent = (path, method) => calls.filter((c) => c.path === path && c.method === method);

beforeEach(async () => {
    calls = [];
    strokeReports = [];
    speedReports = [];
    watched = true;
    mode = 0;
    patternCalls = 0;
    hampState = 2;
    v3Available = true;
    fwVersion = '4.4.0';
    modePutOk = true;
    velocityGate = null;
    velocitySample = null;
    device = { min: 5, max: 95, velocity: 50, gmin: 0.05, gmax: 0.95, lmin: 0, lmax: 1 };
    globalThis.fetch = async (url, init = {}) => {
        const method = init.method || 'GET';
        const body = init.body ? JSON.parse(init.body) : undefined;
        if (String(url).startsWith(HANDY_V3_BASE)) {
            const path = url.slice(HANDY_V3_BASE.length);
            calls.push({ path: 'v3' + path, method, body });
            if (path === '/slider/stroke') {
                if (!v3Available) return { ok: false, status: 401, json: async () => ({ error: { message: 'Unauthenticated' } }) };
                if (method === 'PUT') device = { ...device, gmin: body.min, gmax: body.max };
                return { ok: true, status: 200, json: async () => ({ result: { min: device.gmin, max: device.gmax, min_absolute: 0, max_absolute: 100 } }) };
            }
            if (path === '/hamp/stroke') {
                if (method === 'PUT') device = { ...device, lmin: body.min, lmax: body.max };
                return { ok: true, status: 200, json: async () => ({ result: { play_state: 1, velocity: 0.5 } }) };
            }
            if (path === '/hamp/state') return { ok: true, status: 200, json: async () => ({ result: { play_state: 1, velocity: 0.5 } }) };
            return { ok: true, status: 200, json: async () => ({ result: { mode, mode_session_id: 1 } }) };
        }
        const path = url.slice(HANDY_API_BASE.length);
        calls.push({ path, method, body });
        let reply = { result: 0 };
        if (path === '/connected') reply = { connected: true };
        if (path === '/info') reply = { fwVersion };
        if (method === 'PUT' && path === '/slide') device = { ...device, min: body.min, max: body.max };
        if (method === 'PUT' && path === '/hamp/velocity') device.velocity = body.velocity;
        if (method === 'GET' && path === '/slide') reply = { min: device.min, max: device.max };
        if (method === 'GET' && path === '/hamp/velocity') {
            if (velocityGate) await velocityGate;
            reply = { velocity: velocitySample !== null ? velocitySample : device.velocity };
        }
        if (method === 'GET' && path === '/hamp/state') reply = { result: 0, state: hampState };
        if (method === 'PUT' && path === '/mode') {
            if (modePutOk) { mode = body.mode; reply = { result: 0 }; }
            else reply = { result: -1 };
        }
        if (method === 'PUT' && path === '/hamp/start') hampState = 2;
        return { ok: true, status: 200, json: async () => reply };
    };
    setHandyHandlers({
        deviceButtonsWatched: () => watched,
        onDeviceStroke: (dev, s) => { strokeReports.push({ dev, sent: s }); return null; },
        onDeviceSpeed: (v, s) => { speedReports.push({ v, sent: s }); },
        getAppId: () => 'test-app',
        isSessionActive: () => true,
        onPatternMode: () => { patternCalls += 1; }
    });
    await connectHandy(KEY);
    calls = [];
});

afterEach(async () => {
    setHandyConnectionPreference('auto');
    disconnectHandy();
    await tick(0);
});

async function running() {
    dispatchHandy(50, 5, 95, true, 0, 100, 5);
    await tick(20);
    device.velocity = 50;
    calls = [];
}

describe('Handy button read-back (HAMP)', () => {
    it('reads the global window, not the pattern stroke, for the range buttons', async () => {
        await running();
        // Global window 5-95 (envelope 0-100, margin 5). Buttons move it to 15-75.
        device.gmin = 0.15; device.gmax = 0.75;
        await tick(550);
        await readDeviceButtons();
        assert.equal(strokeReports.length, 1);
        assert.deepEqual(strokeReports[0].dev, { min: 15, max: 75 });
        assert.deepEqual(strokeReports[0].sent, { min: 5, max: 95 });
    });

    it('keeps sending the dynamic pattern stroke as the HAMP stroke after a range button', async () => {
        await running();
        device.gmin = 0.15; device.gmax = 0.75;
        await tick(550);
        await readDeviceButtons();
        assert.equal(strokeReports.length, 1);
        calls = [];
        // app.js moves the session envelope to 15-75 and places the pattern inside it.
        dispatchHandy(50, 20, 70, true, 15, 75, 5);
        await tick(20);
        dispatchHandy(50, 30, 60, true, 15, 75, 5);
        await tick(20);
        dispatchHandy(50, 25, 50, true, 15, 75, 5);
        await tick(20);
        // The pattern stroke keeps changing, on /hamp/stroke.
        const locals = sent('v3/hamp/stroke', 'PUT').map((c) => c.body);
        assert.ok(locals.length >= 2, JSON.stringify(locals));
        assert.notDeepEqual(locals[0], locals[locals.length - 1]);
        // The pattern is never written to the global window or to v2 /slide.
        assert.equal(sent('/slide', 'PUT').length, 0);
        for (const c of sent('v3/slider/stroke', 'PUT')) {
            assert.deepEqual(c.body, { min: 0.15, max: 0.75 });
        }
        assert.equal(device.gmin, 0.15);
        assert.equal(device.gmax, 0.75);
    });

    it('keeps the button window when the stroke handler dispatches immediately', async () => {
        await running();
        device.gmin = 0.05; device.gmax = 0.86;
        setHandyHandlers({
            onDeviceStroke: () => {
                // The session envelope is now 0-91. Margin 5 would recompute
                // 5-91 and walk the button window back if that send landed
                // before the button window was held.
                dispatchHandy(60, 10, 80, true, 0, 91, 5);
                return null;
            }
        });
        calls = [];
        await tick(550);
        await readDeviceButtons();
        assert.equal(device.gmin, 0.05);
        assert.equal(device.gmax, 0.86);
        assert.equal(sent('v3/slider/stroke', 'PUT').length, 0);
        calls = [];
        await tick(600);
        await readDeviceButtons();
        assert.equal(sent('v3/slider/stroke', 'PUT').length, 0);
        assert.equal(device.gmax, 0.86);
    });

    it('does not overwrite the button window when the session envelope plus margin differs', async () => {
        await running();
        device.gmin = 0.15; device.gmax = 0.75;
        await tick(550);
        await readDeviceButtons();
        assert.equal(strokeReports.length, 1);
        calls = [];
        // Delta adoption moves a 0-100 session to 10-80. With margin 5 that
        // would recompute a 10-80 window and overwrite the 15-75 the buttons set.
        dispatchHandy(50, 20, 70, true, 10, 80, 5);
        await tick(20);
        dispatchHandy(50, 30, 55, true, 10, 80, 5);
        await tick(20);
        assert.equal(sent('v3/slider/stroke', 'PUT').length, 0);
        assert.equal(device.gmin, 0.15);
        assert.equal(device.gmax, 0.75);
        assert.ok(sent('v3/hamp/stroke', 'PUT').length >= 1);
    });

    it('sends the envelope as the global window and the pattern stroke inside it', async () => {
        dispatchHandy(50, 20, 80, true, 10, 90, 5);
        await tick(30);
        assert.deepEqual(sent('v3/slider/stroke', 'PUT').map((c) => c.body), [{ min: 0.1, max: 0.9 }]);
        // 20-80 inside 10-90 is 0.125-0.875 of the window.
        assert.deepEqual(sent('v3/hamp/stroke', 'PUT')[0].body, { min: 0.125, max: 0.875 });
        assert.equal(sent('/slide', 'PUT').length, 0);
        calls = [];
        dispatchHandy(50, 30, 60, true, 10, 90, 5);
        await tick(20);
        assert.equal(sent('v3/slider/stroke', 'PUT').length, 0, 'an unchanged envelope is not rewritten');
        assert.deepEqual(sent('v3/hamp/stroke', 'PUT').map((c) => c.body), [{ min: 0.25, max: 0.625 }]);
    });

    it('does not mistake its own global window for a range button', async () => {
        await running();
        await tick(550);
        await readDeviceButtons();
        assert.equal(strokeReports.length, 0);
    });

    it('falls back to the dynamic v2 pattern stroke, and says so, when v3 is unavailable', async () => {
        disconnectHandy();
        await tick(5);
        v3Available = false;
        const noticesSeen = [];
        setHandyHandlers({ onNotice: (m) => noticesSeen.push(m) });
        await connectHandy(KEY);
        calls = [];
        dispatchHandy(50, 20, 80, true, 0, 100, 5);
        await tick(30);
        dispatchHandy(50, 30, 60, true, 0, 100, 5);
        await tick(30);
        assert.deepEqual(sent('/slide', 'PUT').map((c) => c.body), [{ min: 20, max: 80 }, { min: 30, max: 60 }]);
        assert.equal(sent('v3/hamp/stroke', 'PUT').length, 0);
        assert.equal(noticesSeen.filter((m) => /newer Handy connection is not available/.test(m)).length, 1);
        assert.equal(noticesSeen.filter((m) => /pattern stroke stays dynamic/.test(m)).length, 1);
    });

    it('ignores range and speed buttons on the older connection, and the next pattern stroke still goes out', async () => {
        disconnectHandy();
        await tick(5);
        v3Available = false;
        await connectHandy(KEY);
        dispatchHandy(50, 5, 95, true, 0, 100, 5);
        await tick(30);
        device.min = 20; device.max = 70;
        device.velocity = 65;
        calls = [];
        await tick(550);
        await readDeviceButtons();
        assert.equal(strokeReports.length, 0);
        assert.equal(speedReports.length, 0);
        assert.equal(sent('/slide', 'GET').length, 0);
        assert.equal(sent('/hamp/velocity', 'GET').length, 0);
        calls = [];
        dispatchHandy(50, 30, 60, true, 15, 75, 5);
        await tick(20);
        assert.deepEqual(sent('/slide', 'PUT').map((c) => c.body), [{ min: 30, max: 60 }]);
    });

    it('reports a speed changed on the device and does not undo it while the target is unchanged', async () => {
        await running();
        device.velocity = 65;
        await tick(550);
        await readDeviceButtons();
        assert.deepEqual(speedReports, [{ v: 65, sent: 50 }]);
        dispatchHandy(65, 5, 95);
        await tick(10);
        assert.equal(sent('/hamp/velocity', 'PUT').length, 0);
        assert.equal(device.velocity, 65);
    });

    it('sends the newest pattern speed when a read shows no button', async () => {
        await running();
        let release;
        velocityGate = new Promise((r) => { release = r; });
        velocitySample = 50;
        dispatchHandy(80, 5, 95, true);
        await tick(10);
        dispatchHandy(90, 5, 95, true);
        velocitySample = null;
        release();
        velocityGate = null;
        await tick(30);
        assert.equal(device.velocity, 90);
        assert.equal(speedReports.length, 0);
    });

    it('counts a speed the pattern already used once the device was seen at the last command', async () => {
        await running();
        await tick(450);
        await readDeviceButtons();
        assert.equal(speedReports.length, 0);
        dispatchHandy(70, 5, 95, true);
        await tick(30);
        device.velocity = 70;
        await tick(450);
        await readDeviceButtons();
        device.velocity = 50;
        calls = [];
        speedReports = [];
        await tick(450);
        await readDeviceButtons();
        assert.deepEqual(speedReports, [{ v: 50, sent: 70 }]);
        assert.equal(sent('/hamp/velocity', 'PUT').length, 0);
    });

    it('restarts HAMP when a button change left it stopped', async () => {
        await running();
        device.velocity = 65;
        hampState = 1;
        await tick(550);
        await readDeviceButtons();
        await tick(20);
        assert.ok(sent('/hamp/start', 'PUT').length >= 1);
    });

    it('ignores read-backs when no session is being watched', async () => {
        await running();
        watched = false;
        device.min = 20; device.max = 70;
        device.velocity = 65;
        await tick(550);
        await readDeviceButtons();
        assert.equal(strokeReports.length, 0);
        assert.equal(speedReports.length, 0);
    });

    it('does not mistake its own unchanged values for a button', async () => {
        await running();
        await tick(550);
        await readDeviceButtons();
        assert.equal(strokeReports.length, 0);
        assert.equal(speedReports.length, 0);
    });
});

describe('Handy action button as pattern mode', () => {
    it('counts the action button as Edged and returns the device to HAMP', async () => {
        await running();
        mode = 9;
        assert.equal(await checkPatternMode(KEY, { force: true }), false);
        assert.equal(patternCalls, 1);
        assert.equal(mode, 0);
        assert.equal(sent('/mode', 'PUT').length, 1);
        assert.deepEqual(sent('/mode', 'PUT')[0].body, { mode: 0 });
    });

    it('does not count the same pattern press twice', async () => {
        await running();
        mode = 9;
        modePutOk = false;
        await checkPatternMode(KEY, { force: true });
        await checkPatternMode(KEY, { force: true });
        assert.equal(patternCalls, 1);
        assert.equal(mode, 9);
        modePutOk = true;
        await checkPatternMode(KEY, { force: true });
        assert.equal(patternCalls, 1);
        assert.equal(mode, 0);
    });

    it('does not mistake HAMP or beat-sync HSP for the action button', async () => {
        await running();
        mode = 0;
        assert.equal(await checkPatternMode(KEY, { force: true }), false);
        mode = 4;
        assert.equal(await checkPatternMode(KEY, { force: true }), false);
        assert.equal(patternCalls, 0);
        assert.equal(sent('/mode', 'PUT').length, 0);
    });
});

describe('Handy connection choice', () => {
    it('uses the older stroke when Legacy is chosen, and does not call that a failure', async () => {
        const notices = [];
        setHandyHandlers({ onNotice: (m) => notices.push(m) });
        setHandyConnectionPreference('legacy');
        calls = [];
        await redecideStrokeControl();
        dispatchHandy(50, 20, 80, true, 0, 100, 5);
        await tick(30);
        assert.equal(getHandyConnectionStatus().active, 'v2');
        assert.equal(getHandyConnectionStatus().refused, null);
        assert.equal(sent('v3/slider/stroke', 'GET').length, 0);
        assert.equal(sent('v3/hamp/stroke', 'PUT').length, 0);
        assert.deepEqual(sent('/slide', 'PUT').map((c) => c.body), [{ min: 20, max: 80 }]);
        assert.equal(notices.length, 0);
    });

    it('refuses Newer on firmware 3 and says to update or choose again', async () => {
        disconnectHandy();
        await tick(5);
        fwVersion = '3.2.0';
        const notices = [];
        setHandyHandlers({ onNotice: (m) => notices.push(m) });
        setHandyConnectionPreference('newer');
        await connectHandy(KEY);
        calls = [];
        await redecideStrokeControl();
        const status = getHandyConnectionStatus();
        assert.equal(status.active, 'v2');
        assert.equal(status.refused.code, 'firmware');
        assert.match(status.refused.message, /firmware 3/);
        assert.match(status.refused.message, /Automatic or Legacy/);
        assert.equal(sent('v3/slider/stroke', 'GET').length, 0);
        assert.equal(notices.length, 1);
    });

    it('retries Newer after a failed attempt', async () => {
        v3Available = false;
        setHandyConnectionPreference('newer');
        await redecideStrokeControl();
        assert.equal(getHandyConnectionStatus().refused.code, 'probe');
        assert.match(getHandyConnectionStatus().refused.message, /try again/);
        v3Available = true;
        await redecideStrokeControl();
        assert.equal(getHandyConnectionStatus().active, 'v3');
        assert.equal(getHandyConnectionStatus().refused, null);
    });
});
