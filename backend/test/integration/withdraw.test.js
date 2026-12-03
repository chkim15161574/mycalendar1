import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import config from '../../src/config.js';
import { getMe, withdraw as withdrawUser } from '../../src/modules/users/users.service.js';
import {
  api,
  pool,
  resetDb,
  seedSetS,
  insertSeries,
  loginAs,
  signupAndLogin,
  U1,
  U2,
} from '../helpers.js';

beforeEach(resetDb);
after(async () => {
  await resetDb();
  await pool.end();
});

const UNAUTHORIZED = { error: { code: 'UNAUTHORIZED', message: '로그인이 필요합니다.' } };
const LOGIN_FAILED = {
  error: { code: 'UNAUTHORIZED', message: '이메일 또는 비밀번호가 올바르지 않습니다.' },
};
const INVALID_PASSWORD = {
  error: { code: 'INVALID_PASSWORD', message: '현재 비밀번호가 올바르지 않습니다.' },
};
const invalid = (fields) => ({
  error: { code: 'VALIDATION_FAILED', message: '입력값을 확인하세요.', fields },
});

const quiet = (t) => t.mock.method(console, 'log', () => {});
const parts = (c) => c.split('; ');
const cookieOf = (res, name) => res.headers['set-cookie']?.find((c) => c.startsWith(`${name}=`));
const valueOf = (c) => c.split(';')[0].split('=')[1];
const countOf = async (table) =>
  (await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;

const withdraw = (auth, body) => {
  const r = api().delete('/api/users/me');
  if (auth) r.set('Authorization', auth);
  return body === undefined ? r : r.send(body);
};
const me = (auth) => api().get('/api/users/me').set('Authorization', auth);
const refresh = (cookie) => api().post('/api/auth/token/refresh').set('Cookie', cookie);

const TABLES = ['users', 'categories', 'schedules', 'recurrence_series', 'refresh_tokens'];
async function snap(userId) {
  const out = {};
  for (const table of TABLES) {
    const col = table === 'users' ? 'id' : 'user_id';
    const { rows } = await pool.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${col} = $1`, [
      userId,
    ]);
    out[table] = rows[0].n;
  }
  return out;
}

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

test('US-16 E1, PP-05, WA-07: wrong password → 400 INVALID_PASSWORD, data and cookies kept', async (t) => {
  quiet(t);
  const { auth } = await signupAndLogin(U1);
  const res = await withdraw(auth, { password: 'wrongpass1' });
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, INVALID_PASSWORD);
  assert.equal(res.headers['set-cookie'], undefined);
  assert.equal(await countOf('users'), 1);
  assert.equal(await countOf('categories'), 1);
  assert.equal(await countOf('refresh_tokens'), 1);
  assert.equal((await me(auth)).status, 200);
});

test('FR-20, NFR-09: missing password → 400 VALIDATION_FAILED', async (t) => {
  quiet(t);
  const { auth } = await signupAndLogin(U1);
  for (const body of [undefined, {}, { password: '' }, { password: 12345678 }]) {
    const res = await withdraw(auth, body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.deepEqual(res.body, invalid({ password: '비밀번호를 입력하세요.' }));
  }
  assert.equal(await countOf('users'), 1);
});

test('NFR-07: withdraw without token → 401', async (t) => {
  quiet(t);
  await signupAndLogin(U1);
  const res = await withdraw(undefined, { password: U1.password });
  assert.equal(res.status, 401);
  assert.deepEqual(res.body, UNAUTHORIZED);
  assert.equal(await countOf('users'), 1);
});

test("US-16 3단계, ERD-07, BR-28, NFR-10, NFR-12: withdraw cascades only the user's rows", async (t) => {
  quiet(t);
  const seed = await seedSetS();
  await insertSeries({
    userId: seed.u1.id,
    categoryId: seed.categories.schoolId,
    frequency: 'WEEKLY',
    untilDate: '2026-12-17',
    title: '스터디',
    occurrences: [
      { startDate: '2026-12-03', endDate: '2026-12-03' },
      { startDate: '2026-12-10', endDate: '2026-12-10' },
      { startDate: '2026-12-17', endDate: '2026-12-17' },
    ],
  });
  await insertSeries({
    userId: seed.u2.id,
    categoryId: seed.categories.u2DefaultId,
    frequency: 'WEEKLY',
    untilDate: '2026-12-03',
    title: '주간 회의',
    occurrences: [{ startDate: '2026-12-03', endDate: '2026-12-03' }],
  });
  const c1 = await loginAs(U1);
  await loginAs(U2);

  for (const [table, n] of Object.entries(await snap(1))) assert.ok(n > 0, table);
  const before2 = await snap(2);
  assert.deepEqual(before2, {
    users: 1,
    categories: 1,
    schedules: 2,
    recurrence_series: 1,
    refresh_tokens: 1,
  });

  const res = await withdraw(c1.auth, { password: U1.password });
  assert.equal(res.status, 204);
  assert.equal(res.text, '');
  assertCleared(res);
  assert.deepEqual(await snap(1), {
    users: 0,
    categories: 0,
    schedules: 0,
    recurrence_series: 0,
    refresh_tokens: 0,
  });
  assert.deepEqual(await snap(2), before2);
});

test('US-16 4단계, NFR-07, NFR-18, PA-08: tokens issued before withdraw → 401', async (t) => {
  quiet(t);
  const b1 = await signupAndLogin(U1);
  const b2 = await loginAs(U1); // 같은 초면 b1과 같은 토큰일 수 있음(상관없음)
  assert.equal((await withdraw(b1.auth, { password: U1.password })).status, 204);

  const r = await me(b2.auth);
  assert.equal(r.status, 401);
  assert.deepEqual(r.body, UNAUTHORIZED);
  for (const c of [b2, b1]) {
    const res = await refresh(c.cookie);
    assert.equal(res.status, 401);
    assert.deepEqual(res.body, UNAUTHORIZED);
  }
});

test('US-16 5·6단계, BR-28, BR-10: withdrawn email cannot log in but can sign up again', async (t) => {
  quiet(t);
  const { auth } = await signupAndLogin(U1);
  assert.equal((await withdraw(auth, { password: U1.password })).status, 204);

  const login = await api()
    .post('/api/auth/login')
    .send({ email: U1.email, password: U1.password });
  assert.equal(login.status, 401);
  assert.deepEqual(login.body, LOGIN_FAILED);

  const again = await signupAndLogin(U1); // 헬퍼가 201 확인
  const res = await api().get('/api/categories').set('Authorization', again.auth);
  assert.equal(res.status, 200);
  assert.equal(res.body.length, 1);
  assert.equal(res.body[0].name, '기본');
  assert.equal(res.body[0].isDefault, true);
  assert.equal(await countOf('users'), 1);
});

test('BR-28: withdraw/getMe for a user deleted mid-request → 401', async () => {
  const err = { status: 401, code: 'UNAUTHORIZED' };
  await assert.rejects(withdrawUser(999, { password: 'x' }), err);
  await assert.rejects(getMe(999), err);
});
