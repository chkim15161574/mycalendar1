import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import config from '../../src/config.js';
import { requireAuth } from '../../src/middleware/auth.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { signAccessToken, signRefreshToken } from '../../src/modules/auth/tokens.js';
import { pool, resetDb, insertUser, loginAs, signupAndLogin, U1, U2 } from '../helpers.js';

beforeEach(resetDb);
after(async () => {
  await resetDb();
  await pool.end();
});

const UNAUTHORIZED = { error: { code: 'UNAUTHORIZED', message: '로그인이 필요합니다.' } };

// cookieParser를 붙여 둬야 "쿠키로 보낸 AT는 무시" 검증이 의미가 있다
const mini = express();
mini.use(cookieParser());
mini.get('/protected', requireAuth, (req, res) => res.json({ userId: req.userId }));
mini.use(errorHandler);
const call = (auth) => {
  const r = request(mini).get('/protected');
  return auth === undefined ? r : r.set('Authorization', auth);
};

const quiet = (t) => t.mock.method(console, 'log', () => {});
const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const nowSec = () => Math.floor(Date.now() / 1000);

async function assert401(auth) {
  const res = await call(auth);
  assert.equal(res.status, 401, String(auth));
  assert.deepEqual(res.body, UNAUTHORIZED);
}

test('US-03, NFR-07: no Authorization header → 401', async () => {
  await assert401();
});

test('NFR-07: valid Bearer access token sets req.userId', async () => {
  const id = await insertUser(U1);
  const res = await call(`Bearer ${signAccessToken(id)}`);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { userId: 1 });
});

test('NFR-08: Bearer scheme is case-insensitive', async () => {
  const id = await insertUser(U1);
  for (const scheme of ['bearer', 'BEARER'])
    assert.equal((await call(`${scheme} ${signAccessToken(id)}`)).status, 200, scheme);
});

test('NFR-07, NFR-08: malformed Authorization header → 401', async () => {
  const id = await insertUser(U1);
  const at = signAccessToken(id);
  for (const auth of [
    '',
    'Bearer',
    'Bearer ',
    'Basic x',
    `Basic ${at}`,
    at,
    `Bearer  ${at}`,
    `Bearer ${at} x`,
  ])
    await assert401(auth);
});

test('NFR-08: access token sent only as a cookie → 401', async () => {
  const id = await insertUser(U1);
  const res = await request(mini)
    .get('/protected')
    .set('Cookie', `accessToken=${signAccessToken(id)}`);
  assert.equal(res.status, 401);
  assert.deepEqual(res.body, UNAUTHORIZED);
});

test('US-18 E3: tampered access token → 401', async () => {
  const id = await insertUser(U1);
  await insertUser(U2);
  const [h, , s] = signAccessToken(id).split('.');
  await assert401(`Bearer ${h}.${b64({ sub: '2', exp: nowSec() + 600 })}.${s}`);
});

test('NFR-08: refresh token as Bearer → 401', async () => {
  const id = await insertUser(U1);
  await assert401(`Bearer ${signRefreshToken(id)}`);
});

test('NFR-07: expired access token → 401', async () => {
  const id = await insertUser(U1);
  const expired = jwt.sign({ sub: String(id), exp: nowSec() - 60 }, config.jwtAccessSecret);
  await assert401(`Bearer ${expired}`);
});

test("BR-28, US-16 4단계: deleted user's token → 401", async () => {
  const id = await insertUser(U1);
  const at = signAccessToken(id);
  await pool.query('DELETE FROM users WHERE id = $1', [id]);
  await assert401(`Bearer ${at}`);
});

test('NFR-07: alg none / garbage → 401', async () => {
  await insertUser(U1);
  await assert401('Bearer abc');
  await assert401(`Bearer ${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: '1' })}.`);
});

test('PP-09, BE-05: signupAndLogin returns Bearer AT usable by requireAuth and RT cookie', async (t) => {
  quiet(t);
  const { accessToken, auth, cookie } = await signupAndLogin(U1);
  assert.equal(auth, `Bearer ${accessToken}`);
  assert.ok(cookie.startsWith('refreshToken='));
  const res = await call(auth);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { userId: 1 });
});

test("US-17, NFR-07: each user's token resolves to its own id", async (t) => {
  quiet(t);
  const c1 = await signupAndLogin(U1);
  const c2 = await signupAndLogin(U2);
  assert.deepEqual((await call(c1.auth)).body, { userId: 1 });
  assert.deepEqual((await call(c2.auth)).body, { userId: 2 });
});

test('PP-09: helpers fail loudly', async (t) => {
  quiet(t);
  await signupAndLogin(U1);
  await assert.rejects(loginAs({ ...U1, password: 'wrongpass1' }), /login failed: 401/);
  await assert.rejects(signupAndLogin(U1), /signup failed: 409/);
});
