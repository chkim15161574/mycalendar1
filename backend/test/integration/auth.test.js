import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import bcrypt from 'bcrypt';
import pg from 'pg';
import config from '../../src/config.js';
import { hashToken, verifyAccessToken, verifyRefreshToken } from '../../src/modules/auth/tokens.js';
import { api, pool, resetDb, U1, U2 } from '../helpers.js';

beforeEach(resetDb);
after(async () => {
  await resetDb();
  await pool.end();
});

const LOGIN_FAILED = {
  error: { code: 'UNAUTHORIZED', message: '이메일 또는 비밀번호가 올바르지 않습니다.' },
};
const EMAIL_TAKEN = { error: { code: 'EMAIL_TAKEN', message: '이미 가입된 이메일입니다.' } };
const INTERNAL = { error: { code: 'INTERNAL_ERROR', message: '서버 오류가 발생했습니다.' } };
const invalid = (fields) => ({
  error: { code: 'VALIDATION_FAILED', message: '입력값을 확인하세요.', fields },
});

const quiet = (t) => t.mock.method(console, 'log', () => {});
const countOf = async (table) =>
  (await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;
const parts = (c) => c.split('; ');
const cookieOf = (res, name) => res.headers['set-cookie'].find((c) => c.startsWith(`${name}=`));
const valueOf = (c) => c.split(';')[0].split('=')[1];
const rtOf = (res) => valueOf(cookieOf(res, 'refreshToken'));

const signup = (body) => api().post('/api/auth/signup').send(body);
const login = (body) => api().post('/api/auth/login').send(body);
const credentials = { email: U1.email, password: U1.password };

async function assertNothingCreated(res) {
  assert.equal(res.headers['set-cookie'], undefined);
  assert.equal(await countOf('users'), 0);
  assert.equal(await countOf('categories'), 0);
}

// 'finish'는 응답보다 늦을 수 있어 원하는 줄 수가 될 때까지 기다린다
async function waitForLog(log, n = 1) {
  for (let i = 0; i < 50 && log.mock.callCount() < n; i++) await tick();
}

// 가입

test('US-01, BR-03, BR-10, SA-01: signup creates user and default category', async (t) => {
  quiet(t);
  const res = await signup(U1);
  assert.equal(res.status, 201);
  assert.deepEqual(res.body, { id: 1, name: '김학생' });
  assert.equal(res.headers['set-cookie'], undefined);

  const users = (await pool.query('SELECT email, password_hash FROM users')).rows;
  assert.equal(users.length, 1);
  const { email, password_hash: hash } = users[0];
  assert.equal(email, 'student@example.com');
  assert.notEqual(hash, U1.password);
  assert.equal(await bcrypt.compare(U1.password, hash), true);
  assert.ok(hash.startsWith('$2b$' + String(config.bcryptCost).padStart(2, '0') + '$'));

  const categories = (await pool.query('SELECT user_id, name, is_default FROM categories')).rows;
  assert.deepEqual(categories, [{ user_id: 1, name: '기본', is_default: true }]);
});

test('PA-06: signup stores lowercase email', async (t) => {
  quiet(t);
  const res = await signup({ ...U1, email: 'Student@Example.com' });
  assert.equal(res.status, 201);
  const { rows } = await pool.query('SELECT email FROM users');
  assert.equal(rows[0].email, 'student@example.com');
});

test('US-01 E1, BR-02, PA-06: duplicate email (case-insensitive) → 409', async (t) => {
  quiet(t);
  assert.equal((await signup(U1)).status, 201);
  for (const email of [U1.email, 'Student@Example.com']) {
    const res = await signup({ ...U1, email });
    assert.equal(res.status, 409, email);
    assert.deepEqual(res.body, EMAIL_TAKEN);
  }
  assert.equal(await countOf('users'), 1);
  assert.equal(await countOf('categories'), 1);
});

test('US-01 E2, NFR-09, PA-07: missing fields and short password → 400', async (t) => {
  quiet(t);
  for (const key of ['email', 'password', 'name']) {
    const body = { ...U1 };
    delete body[key];
    const res = await signup(body);
    assert.equal(res.status, 400, key);
    assert.deepEqual(Object.keys(res.body.error.fields), [key]);
    await assertNothingCreated(res);
  }

  const short = await signup({ ...U1, password: 'pass123' });
  assert.equal(short.status, 400);
  assert.deepEqual(short.body, invalid({ password: '비밀번호는 8자 이상이어야 합니다.' }));
  await assertNothingCreated(short);

  const allMissing = invalid({
    email: '이메일을 입력하세요.',
    password: '비밀번호를 입력하세요.',
    name: '이름을 입력하세요.',
  });
  for (const res of [await signup({}), await api().post('/api/auth/signup')]) {
    assert.equal(res.status, 400);
    assert.deepEqual(res.body, allMissing);
    await assertNothingCreated(res);
  }
});

test('NFR-09, PL-04: format and length rules', async (t) => {
  quiet(t);
  const cases = [
    [{ email: 'not-an-email' }, { email: '이메일 형식이 올바르지 않습니다.' }],
    [{ email: 'a'.repeat(243) + '@example.com' }, { email: '이메일 형식이 올바르지 않습니다.' }],
    [{ name: 'a'.repeat(51) }, { name: '이름은 50자 이하여야 합니다.' }],
    [{ name: '   ' }, { name: '이름을 입력하세요.' }],
    [{ password: 12345678 }, { password: '비밀번호는 8자 이상이어야 합니다.' }],
  ];
  for (const [override, fields] of cases) {
    const res = await signup({ ...U1, ...override });
    assert.equal(res.status, 400, JSON.stringify(override));
    assert.deepEqual(res.body, invalid(fields));
  }
  assert.equal(await countOf('users'), 0);

  assert.equal((await signup({ ...U1, password: 'pass1234' })).status, 201);
  assert.equal((await signup({ ...U2, name: 'a'.repeat(50) })).status, 201);
});

test('NFR-12, BR-10: user is not created when default category insert fails', async (t) => {
  quiet(t);
  t.mock.method(console, 'error', () => {});
  const orig = pg.Client.prototype.query;
  t.mock.method(pg.Client.prototype, 'query', function (text, ...rest) {
    if (typeof text === 'string' && text.startsWith('INSERT INTO categories')) {
      return Promise.reject(Object.assign(new Error('boom'), { code: 'XX000' }));
    }
    return orig.call(this, text, ...rest);
  });

  const res = await signup(U1);
  assert.equal(res.status, 500);
  assert.deepEqual(res.body, INTERNAL);
  assert.equal(res.text.includes('boom'), false);
  assert.equal(await countOf('users'), 0);
  assert.equal(await countOf('categories'), 0);

  t.mock.restoreAll();
  quiet(t);
  assert.equal((await signup(U1)).status, 201);
});

// 로그인 (사전 준비: U1 가입)

test('US-01 3단계, NFR-08: login returns AT in body and sets only the RT HttpOnly cookie', async (t) => {
  quiet(t);
  await signup(U1);
  const res = await login(credentials);
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body).sort(), ['accessToken', 'user']);
  assert.deepEqual(res.body.user, { id: 1, name: '김학생' });
  assert.equal(typeof res.body.accessToken, 'string');
  assert.equal(res.headers['set-cookie'].length, 1);
  assert.equal(
    res.headers['set-cookie'].some((c) => c.startsWith('accessToken=')),
    false,
  );

  const rt = parts(cookieOf(res, 'refreshToken'));
  for (const p of [
    'Path=/api/auth/token',
    `Max-Age=${config.refreshTokenTtlSec}`,
    'HttpOnly',
    'SameSite=Lax',
  ]) {
    assert.ok(rt.includes(p), `RT ${p}`);
  }
  assert.equal(rt.includes('Secure'), config.cookieSecure);
  assert.equal(
    rt.some((p) => p.startsWith('Domain=')),
    false,
  );
});

test('PP-08, ERD-05, 설계 원칙 5.1: refresh_tokens stores SHA-256 of RT, not the raw token', async (t) => {
  quiet(t);
  await signup(U1);
  const res = await login(credentials);
  const rt = rtOf(res);
  const { rows } = await pool.query(
    'SELECT user_id, token_hash, extract(epoch FROM expires_at - now())::int AS ttl FROM refresh_tokens',
  );
  assert.equal(rows.length, 1);
  const [row] = rows;
  assert.equal(row.user_id, 1);
  assert.equal(row.token_hash, hashToken(rt));
  assert.notEqual(row.token_hash, rt);
  assert.match(row.token_hash, /^[0-9a-f]{64}$/);
  assert.ok(Math.abs(row.ttl - config.refreshTokenTtlSec) <= 5, String(row.ttl));
});

test('NFR-08: body AT and cookie RT are valid tokens for the user', async (t) => {
  quiet(t);
  await signup(U1);
  const res = await login(credentials);
  assert.equal(verifyAccessToken(res.body.accessToken), 1);
  assert.equal(verifyRefreshToken(rtOf(res)), 1);
});

test('PA-06: login email is case-insensitive', async (t) => {
  quiet(t);
  await signup(U1);
  const res = await login({ ...credentials, email: 'STUDENT@EXAMPLE.COM' });
  assert.equal(res.status, 200);
});

test('US-02, NFR-08: wrong password and unknown email give the same 401', async (t) => {
  quiet(t);
  await signup(U1);
  for (const body of [
    { email: U1.email, password: 'wrongpass1' },
    { email: 'nobody@example.com', password: 'password123' },
  ]) {
    const res = await login(body);
    assert.equal(res.status, 401, body.email);
    assert.deepEqual(res.body, LOGIN_FAILED);
    assert.equal(res.headers['set-cookie'], undefined);
  }
  assert.equal(await countOf('refresh_tokens'), 0);
});

test('NFR-09: login with missing fields → 400', async (t) => {
  quiet(t);
  await signup(U1);
  const cases = [
    [{}, { email: '이메일을 입력하세요.', password: '비밀번호를 입력하세요.' }],
    [{ email: U1.email }, { password: '비밀번호를 입력하세요.' }],
  ];
  for (const [body, fields] of cases) {
    const res = await login(body);
    assert.equal(res.status, 400);
    assert.deepEqual(res.body, invalid(fields));
    assert.equal(res.headers['set-cookie'], undefined);
  }
});

test('설계 원칙 4.3, NFR-05: signup/login bodies expose no password, hash or RT', async (t) => {
  quiet(t);
  const s = await signup(U1);
  const l = await login(credentials);
  const rt = rtOf(l);
  const { rows } = await pool.query('SELECT password_hash FROM users');
  assert.deepEqual(Object.keys(s.body).sort(), ['id', 'name']);
  assert.deepEqual(Object.keys(l.body.user).sort(), ['id', 'name']);
  assert.equal(s.text.includes(l.body.accessToken), false);
  for (const res of [s, l]) {
    for (const secret of [U1.password, rows[0].password_hash, rt, hashToken(rt)]) {
      assert.equal(res.text.includes(secret), false);
    }
  }
});

test('NFR-16, 설계 원칙 5.5: login log lines have no password or token', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  await signup(U1);
  await waitForLog(log, 2); // 이벤트 signup + 요청 줄
  log.mock.resetCalls();

  const res = await login(credentials);
  await waitForLog(log, 2); // 이벤트 login + 요청 줄
  const lines = log.mock.calls.map((c) => c.arguments.join(' '));
  assert.equal(res.status, 200);
  assert.equal(lines.length, 2);
  const at = res.body.accessToken;
  const rt = rtOf(res);
  for (const line of lines)
    for (const secret of [U1.password, U1.email, at, rt])
      assert.equal(line.includes(secret), false);
});

test('PP-08: two logins in the same second both succeed', async (t) => {
  quiet(t);
  await signup(U1);
  assert.equal((await login(credentials)).status, 200);
  assert.equal((await login(credentials)).status, 200);
  const n = await countOf('refresh_tokens');
  assert.ok(n >= 1 && n <= 2, String(n));
});
