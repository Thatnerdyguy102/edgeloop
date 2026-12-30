import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { nextRetryDelayMs } from './device-retry.js';

describe('device reconnect backoff', () => {
    it('grows, then stays at 30 seconds', () => {
        assert.equal(nextRetryDelayMs(1), 2000);
        assert.equal(nextRetryDelayMs(2), 5000);
        assert.equal(nextRetryDelayMs(3), 10000);
        assert.equal(nextRetryDelayMs(4), 20000);
        assert.equal(nextRetryDelayMs(5), 30000);
        assert.equal(nextRetryDelayMs(9), 30000);
        assert.equal(nextRetryDelayMs(0), 2000);
    });
});
