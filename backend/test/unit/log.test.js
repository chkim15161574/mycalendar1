import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logEvent } from '../../src/lib/log.js';

test('P-09, NFR-16: logEvent writes one JSON line with level, msg and fields', (t) => {
  const log = t.mock.method(console, 'log', () => {});
  logEvent('info', 'login', { userId: 1, reason: undefined });
  assert.equal(log.mock.callCount(), 1);
  assert.equal(log.mock.calls[0].arguments[0], '{"level":"info","msg":"login","userId":1}');

  logEvent('warn', 'x');
  assert.equal(log.mock.callCount(), 2);
  assert.equal(log.mock.calls[1].arguments[0], '{"level":"warn","msg":"x"}');
});
