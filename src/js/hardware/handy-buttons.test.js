// Read-back of Handy button changes (up/down stroke, left/right speed) with a mocked fetch.
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { connectHandy, disconnectHandy, dispatchHandy, readDeviceButtons, setHandyHandlers, checkPatternMode } from './handy.js';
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
    device = { min: 5, max: 95, velocity: 50 };
    globalThis.fetch = async (url, init = {}) => {
        const method = init.method || 'GET';
        const body = init.body ? JSON.parse(init.body) : undefined;
        if (String(url).startsWith(HANDY_V3_BASE)) {
            calls.push({ path: 'v3/mode', method, body });
            return { ok: true, status: 200, json: async () => ({ result: { mode, mode_session_id: 1 } }) };
        }
        const path = url.slice(HANDY_API_BASE.length);
        calls.push({ path, method, body });
        let reply = { result: 0 };
        if (path === '/connected') reply = { connected: true };
        if (path === '/info') reply = { fwVersion: '4.4.0' };
        if (method === 'PUT' && path === '/slide') device = { ...device, min: body.min, max: body.max };
        if (method === 'PUT' && path === '/hamp/velocity') device.velocity = body.velocity;
        if (method === 'GET' && path === '/slide') reply = { min: device.min, max: device.max };
        if (method === 'GET' && path === '/hamp/velocity') reply = { velocity: device.velocity };
        if (method === 'GET' && path === '/hamp/state') reply = { result: 0, state: hampState };
        if (method === 'PUT' && path === '/mode') { mode = body.mode; reply = { result: 0 }; }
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
    it('reports a stroke changed on the device and leaves that button range on the device', async () => {
        await running();
        device.min = 20; device.max = 70;
        await tick(550);
        await readDeviceButtons();
        assert.equal(strokeReports.length, 1);
        assert.deepEqual(strokeReports[0].dev, { min: 20, max: 70 });
        // A later pattern stroke must not overwrite the window the buttons set.
        dispatchHandy(50, 20, 70, true, 15, 75, 5);
        dispatchHandy(50, 30, 60);
        await tick(20);
        assert.equal(sent('/slide', 'PUT').length, 0);
        assert.equal(device.min, 20);
        assert.equal(device.max, 70);
    });

    it('does not clamp a widened device range back during the read', async () => {
        await running();
        device.min = 0; device.max = 100;
        await tick(550);
        await readDeviceButtons();
        assert.equal(strokeReports.length, 1);
        assert.deepEqual(strokeReports[0].dev, { min: 0, max: 100 });
        assert.equal(sent('/slide', 'PUT').length, 0);
    });

    it('does not send EdgeLoop stroke over a range the buttons set', async () => {
        await running();
        device.min = 20; device.max = 70;
        await tick(550);
        await readDeviceButtons();
        dispatchHandy(50, 30, 60);
        await tick(10);
        assert.deepEqual(sent('/slide', 'PUT').map((c) => c.body), []);
        assert.equal(device.min, 20);
        assert.equal(device.max, 70);
    });

    it('reports a speed changed on the device and does not undo it while the target is unchanged', async () => {
        await running();
        device.velocity = 65;
        await tick(550);
        await readDeviceButtons();
        assert.deepEqual(speedReports, []);
        await readDeviceButtons();
        assert.deepEqual(speedReports, [{ v: 65, sent: 50 }]);
        dispatchHandy(65, 5, 95);
        await tick(10);
        assert.equal(sent('/hamp/velocity', 'PUT').length, 0);
        assert.equal(device.velocity, 65);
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
    it('leaves the action button in pattern mode and does not treat it as Edged', async () => {
        await running();
        mode = 9;
        assert.equal(await checkPatternMode(KEY, { force: true }), false);
        assert.equal(patternCalls, 0);
        assert.equal(mode, 9);
        assert.equal(sent('/mode', 'PUT').length, 0);
    });

    it('does not switch the device back out of pattern mode', async () => {
        await running();
        mode = 9;
        await checkPatternMode(KEY, { force: true });
        mode = 9;
        await checkPatternMode(KEY, { force: true });
        assert.equal(patternCalls, 0);
        assert.equal(sent('/mode', 'PUT').length, 0);
    });

    it('does not mistake HAMP or beat-sync HSP for the action button', async () => {
        await running();
        mode = 0;
        assert.equal(await checkPatternMode(KEY, { force: true }), false);
        mode = 4;
        assert.equal(await checkPatternMode(KEY, { force: true }), false);
        assert.equal(patternCalls, 0);
    });
});
