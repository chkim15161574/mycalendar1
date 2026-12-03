import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

// 설계 원칙 4.3, PL-13: 이 파일에서만 짧은 TTL(시계 조작 없음).
// 정적 import는 끌어올려져 config가 먼저 읽히므로 helpers·src는 동적 import한다
process.env.ACCESS_TOKEN_TTL_SEC = '2';
process.env.REFRESH_TOKEN_TTL_SEC = '5';
const { api, pool, resetDb, signupAndLogin, U1 } = await import('../helpers.js');
const { default: config } = await import('../../src/config.js');

beforeEach(resetDb);
after(async () => {
  await resetDb();
  await pool.end();
});

const UNAUTHORIZED = { error: { code: 'UNAUTHORIZED', message: '로그인이 필요합니다.' } };
const quiet = (t) => t.mock.method(console, 'log', () => {});
const me = (auth) => api().get('/api/users/me').set('Authorization', auth);
const refresh = (cookie) => api().post('/api/auth/token/refresh').set('Cookie', cookie);

test('PL-13: short TTL is applied in this file', () => {
  assert.equal(config.accessTokenTtlSec, 2);
  assert.equal(config.refreshTokenTtlSec, 5);
});

test('US-18 2단계, E1, FR-21, PA-03, BR-29: AT expiry → refresh → retry, then RT expiry → 401', async (t) => {
  quiet(t);
  const { auth, cookie } = await signupAndLogin(U1);
  const t1 = Date.now();
  // JWT exp는 초 단위 내림이라 응답 시각 + TTL + 100ms면 확실히 만료
  await sleep(t1 + 2100 - Date.now());

  const expired = await me(auth);
  assert.equal(expired.status, 401);
  assert.deepEqual(expired.body, UNAUTHORIZED);

  const r = await refresh(cookie);
  assert.equal(r.status, 200);
  assert.equal(r.headers['set-cookie'], undefined);
  const { exp, iat } = JSON.parse(Buffer.from(r.body.accessToken.split('.')[1], 'base64url'));
  assert.equal(exp - iat, 2);

  const retry = await me(`Bearer ${r.body.accessToken}`);
  assert.equal(retry.status, 200);

  await sleep(t1 + 5100 - Date.now());
  const late = await refresh(cookie);
  assert.equal(late.status, 401);
  assert.deepEqual(late.body, UNAUTHORIZED);
});
