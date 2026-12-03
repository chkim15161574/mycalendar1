import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import config from '../../src/config.js';
import { hashToken, signRefreshToken, verifyAccessToken } from '../../src/modules/auth/tokens.js';
import { api, pool, resetDb, insertUser, signupAndLogin, U1, U2 } from '../helpers.js';

beforeEach(resetDb);
after(async () => {
  await resetDb();
  await pool.end();
});

const UNAUTHORIZED = { error: { code: 'UNAUTHORIZED', message: '로그인이 필요합니다.' } };

const quiet = (t) => t.mock.method(console, 'log', () => {});
const parts = (c) => c.split('; ');
const cookieOf = (res, name) => res.headers['set-cookie']?.find((c) => c.startsWith(`${name}=`));
const valueOf = (c) => c.split(';')[0].split('=')[1];
const countOf = async (table) =>
  (await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;
const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const nowSec = () => Math.floor(Date.now() / 1000);
// 서명은 그대로 두고 payload만 sub '2'로 바꾼 토큰
const tamper = (token) => {
  const [h, , s] = token.split('.');
  return `${h}.${b64({ sub: '2', exp: nowSec() + 600 })}.${s}`;
};

const withCookie = (r, cookie) => (cookie ? r.set('Cookie', cookie) : r);
const refresh = (cookie) => withCookie(api().post('/api/auth/token/refresh'), cookie);
const logout = (cookie) => withCookie(api().delete('/api/auth/token'), cookie);
const me = (auth) => api().get('/api/users/me').set('Authorization', auth);

// NFR-08: RT 쿠키만 삭제(AT 쿠키는 더 이상 없음)
function assertCleared(res) {
  assert.equal(res.headers['set-cookie'].length, 1);
  const c = cookieOf(res, 'refreshToken');
  assert.equal(valueOf(c), '');
  const p = parts(c);
  assert.ok(p.includes('Path=/api/auth/token'));
  assert.ok(p.includes('Expires=Thu, 01 Jan 1970 00:00:00 GMT'));
  assert.ok(p.includes('HttpOnly'));
  assert.ok(p.includes('SameSite=Lax'));
  assert.equal(p.includes('Secure'), config.cookieSecure);
  assert.equal(
    p.some((x) => x.startsWith('Max-Age=')),
    false,
  );
}

test('US-03, FR-04, NFR-07: protected paths without token → 401', async (t) => {
  quiet(t);
  for (const r of [
    api().get('/api/users/me'),
    api().delete('/api/users/me'),
    api().get('/api/schedules'),
    api().get('/api/categories'),
    api().post('/api/categories'),
  ]) {
    const res = await r;
    assert.equal(res.status, 401, `${res.req.method} ${res.req.path}`);
    assert.deepEqual(res.body, UNAUTHORIZED);
  }
});

test('FR-05, BR-04: GET /api/users/me returns profile without hash', async (t) => {
  quiet(t);
  const { auth } = await signupAndLogin(U1);
  const res = await me(auth);
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body).sort(), ['createdAt', 'email', 'id', 'name']);
  assert.equal(res.body.id, 1);
  assert.equal(res.body.email, 'student@example.com');
  assert.equal(res.body.name, '김학생');
  assert.match(res.body.createdAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.ok(Math.abs(Date.now() - new Date(res.body.createdAt).getTime()) < 60_000);
  const { rows } = await pool.query('SELECT password_hash FROM users');
  assert.equal(res.text.includes(U1.password), false);
  assert.equal(res.text.includes(rows[0].password_hash), false);
});

test('US-18 E3: tampered access token on /api/users/me → 401', async (t) => {
  quiet(t);
  const { accessToken } = await signupAndLogin(U1);
  await insertUser(U2);
  const res = await me(`Bearer ${tamper(accessToken)}`);
  assert.equal(res.status, 401);
  assert.deepEqual(res.body, UNAUTHORIZED);
});

test('US-03, FR-12: authenticated GET /api/schedules → 200 own list', async (t) => {
  quiet(t);
  const { auth } = await signupAndLogin(U1);
  const res = await api().get('/api/schedules').set('Authorization', auth);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, []);
});

test('FR-21, PA-03, NFR-08, NFR-18: refresh returns only a new access token in the body', async (t) => {
  quiet(t);
  const { cookie } = await signupAndLogin(U1);
  const before = (await pool.query('SELECT token_hash FROM refresh_tokens')).rows;

  const res = await refresh(cookie);
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body), ['accessToken']);
  assert.equal(res.headers['set-cookie'], undefined);
  const at = res.body.accessToken;
  assert.equal(verifyAccessToken(at), 1);

  const after = (await pool.query('SELECT token_hash FROM refresh_tokens')).rows;
  assert.equal(after.length, 1);
  assert.deepEqual(after, before);

  const r = await me(`Bearer ${at}`);
  assert.equal(r.status, 200);
});

test('US-18 E2, NFR-18: refresh without, tampered or wrong-key token → 401', async (t) => {
  quiet(t);
  const { accessToken, cookie: rt } = await signupAndLogin(U1);
  await insertUser(U2);
  for (const cookie of [
    undefined,
    `refreshToken=${tamper(rt.split('=')[1])}`,
    `refreshToken=${accessToken}`,
    'refreshToken=abc',
  ]) {
    const res = await refresh(cookie);
    assert.equal(res.status, 401, String(cookie));
    assert.deepEqual(res.body, UNAUTHORIZED);
    assert.equal(res.headers['set-cookie'], undefined);
  }
});

test('NFR-18: valid-signature refresh token not in DB → 401', async (t) => {
  quiet(t);
  const id = await insertUser(U1);
  const res = await refresh(`refreshToken=${signRefreshToken(id)}`);
  assert.equal(res.status, 401);
  assert.deepEqual(res.body, UNAUTHORIZED);
  assert.equal(res.headers['set-cookie'], undefined);
});

test('NFR-18, BR-29: refresh token row expired in DB → 401', async (t) => {
  quiet(t);
  const { cookie } = await signupAndLogin(U1);
  await pool.query("UPDATE refresh_tokens SET expires_at = now() - interval '1 second'");
  const res = await refresh(cookie);
  assert.equal(res.status, 401);
  assert.deepEqual(res.body, UNAUTHORIZED);
});

test('US-04, FR-03, NFR-18: logout deletes RT row, clears RT cookie, old RT refresh → 401', async (t) => {
  quiet(t);
  const { cookie } = await signupAndLogin(U1);
  const res = await logout(cookie);
  assert.equal(res.status, 204);
  assert.equal(res.text, '');
  assertCleared(res);
  assert.equal(await countOf('refresh_tokens'), 0);

  const r = await refresh(cookie);
  assert.equal(r.status, 401);
  assert.deepEqual(r.body, UNAUTHORIZED);
});

test('설계 원칙 5.2: logout without any cookie or with garbage token is 204', async (t) => {
  quiet(t);
  const { accessToken } = await signupAndLogin(U1);
  for (const cookie of [undefined, 'refreshToken=abc', `accessToken=${accessToken}`]) {
    const res = await logout(cookie);
    assert.equal(res.status, 204, String(cookie));
    assertCleared(res);
    assert.equal(await countOf('refresh_tokens'), 1);
  }
});

test('NFR-18, PP-03: logout needs only the refresh token cookie', async (t) => {
  quiet(t);
  const { cookie } = await signupAndLogin(U1);
  const res = await logout(cookie);
  assert.equal(res.status, 204);
  assert.equal(await countOf('refresh_tokens'), 0);
});

test('US-17, NFR-07: logout of U1 keeps U2 refresh token', async (t) => {
  quiet(t);
  const c1 = await signupAndLogin(U1);
  const c2 = await signupAndLogin(U2);
  assert.equal((await logout(c1.cookie)).status, 204);
  const { rows } = await pool.query('SELECT user_id FROM refresh_tokens');
  assert.deepEqual(rows, [{ user_id: 2 }]);
  assert.equal((await refresh(c2.cookie)).status, 200);
  // 남은 행이 U2 RT의 해시인지
  const [{ token_hash: h }] = (await pool.query('SELECT token_hash FROM refresh_tokens')).rows;
  assert.equal(h, hashToken(c2.cookie.split('=')[1]));
});
