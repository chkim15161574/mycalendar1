import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setImmediate as tick } from 'node:timers/promises';
import request from 'supertest';
import { start, cleanupExpiredTokens, CLEANUP_INTERVAL_MS } from '../../src/server.js';
import { deleteExpiredRefreshTokens } from '../../src/modules/auth/refreshTokens.repository.js';
import { resetDb, insertUser, pool, U1 } from '../helpers.js';

// pool.end는 마지막 테스트(start)의 shutdown이 한다. after에서 다시 end하면 reject
let userId;
let seq = 0;
const insertToken = (interval) =>
  pool.query(
    'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, now() + $3::interval)',
    [userId, `h-${seq++}`, interval],
  );
const count = async (where) =>
  (await pool.query(`SELECT count(*)::int AS n FROM refresh_tokens WHERE ${where}`)).rows[0].n;
const expired = () => count('expires_at < now()');
const valid = () => count('expires_at >= now()');

// 앞 테스트가 실패해 start 테스트까지 못 간 경우에만 정리
after(async () => {
  if (pool.ended) return;
  await resetDb();
  await pool.end();
});

before(async () => {
  await resetDb();
  userId = await insertUser(U1);
});

test('NFR-18: deleteExpiredRefreshTokens deletes only expired rows and returns the count', async () => {
  await insertToken('-1 minute');
  await insertToken('-1 minute');
  await insertToken('1 hour');
  assert.equal(await deleteExpiredRefreshTokens(pool), 2);
  assert.equal(await count('true'), 1);
  assert.equal(await valid(), 1);
  assert.equal(await expired(), 0);
});

test('NFR-18, 설계 원칙 5.6: cleanupExpiredTokens uses pool by default', async () => {
  await insertToken('-1 minute');
  await cleanupExpiredTokens();
  assert.equal(await expired(), 0);
  assert.equal(await valid(), 1);
});

test('NFR-18, NFR-16: cleanup failure is only logged with code, no detail', async (t) => {
  const err = t.mock.method(console, 'error', () => {});
  await cleanupExpiredTokens({
    query: async () => {
      throw Object.assign(new Error('secret detail'), { code: '57P01' });
    },
  });
  assert.equal(err.mock.callCount(), 1);
  const text = err.mock.calls[0].arguments.join(' ');
  assert.deepEqual(JSON.parse(text), {
    level: 'error',
    msg: 'refresh token cleanup failed',
    code: '57P01',
  });
  assert.equal(text.includes('secret'), false);
});

test('설계 원칙 5.6: cleanup interval is 1 hour', () => {
  assert.equal(CLEANUP_INTERVAL_MS, 3600000);
});

// 마지막에 둔다: shutdown이 pool.end를 호출한다
test('설계 원칙 5.3, 5.6, NFR-18: start serves health, cleans up at start, unref timer, shutdown closes server and pool', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'error', () => {});
  await insertToken('-1 minute');
  const { server, timer, shutdown } = start(0);
  try {
    await once(server, 'listening');
    const res = await request(server).get('/api/health');
    assert.equal(res.status, 200);

    for (let i = 0; i < 100 && (await expired()) > 0; i++) await tick();
    assert.equal(await expired(), 0);

    const port = server.address().port;
    for (let i = 0; i < 50 && !log.mock.calls.some((c) => isListening(c, port)); i++) await tick();
    assert.equal(log.mock.calls.filter((c) => isListening(c, port)).length, 1);

    assert.equal(timer.hasRef(), false);
    assert.ok(process.listeners('SIGINT').includes(shutdown));
    assert.ok(process.listeners('SIGTERM').includes(shutdown));
  } finally {
    await resetDb(); // 데이터를 남기지 않는다. shutdown 뒤에는 pool이 닫혀 있어 여기서 정리
    await shutdown();
  }
  assert.equal(process.listeners('SIGINT').includes(shutdown), false);
  assert.equal(process.listeners('SIGTERM').includes(shutdown), false);
  assert.equal(server.listening, false);
  assert.equal(pool.ended, true);
});

function isListening(call, port) {
  try {
    const line = JSON.parse(call.arguments.join(' '));
    return line.msg === 'listening' && line.port === port;
  } catch {
    return false;
  }
}
