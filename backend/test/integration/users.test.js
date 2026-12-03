import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { changePassword, updateMe } from '../../src/modules/users/users.service.js';
import { api, pool, resetDb, loginAs, signupAndLogin, U1 } from '../helpers.js';

beforeEach(resetDb);
after(async () => {
  await resetDb();
  await pool.end();
});

const UNAUTHORIZED = { error: { code: 'UNAUTHORIZED', message: '로그인이 필요합니다.' } };
const INVALID_PASSWORD = {
  error: { code: 'INVALID_PASSWORD', message: '현재 비밀번호가 올바르지 않습니다.' },
};
const invalid = (fields) => ({
  error: { code: 'VALIDATION_FAILED', message: '입력값을 확인하세요.', fields },
});

const quiet = (t) => t.mock.method(console, 'log', () => {});
const send = (r, auth, body) => {
  if (auth) r.set('Authorization', auth);
  return body === undefined ? r : r.send(body);
};
const patchMe = (auth, body) => send(api().patch('/api/users/me'), auth, body);
const putPassword = (auth, body) => send(api().put('/api/users/me/password'), auth, body);
const userRow = async () =>
  (await pool.query('SELECT email, name, password_hash AS "hash" FROM users')).rows[0];
const login = (password) => api().post('/api/auth/login').send({ email: U1.email, password });

test('US-05 E3, SA-03, PL-08: PATCH /me changes name only, email ignored', async (t) => {
  quiet(t);
  const { auth } = await signupAndLogin(U1);
  const res = await patchMe(auth, { name: '김대학', email: 'hack@example.com' });
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body).sort(), ['createdAt', 'email', 'id', 'name']);
  assert.equal(res.body.email, U1.email);
  assert.equal(res.body.name, '김대학');
  const me = await api().get('/api/users/me').set('Authorization', auth);
  assert.deepEqual(me.body, res.body);
  assert.deepEqual(await userRow().then(({ email, name }) => ({ email, name })), {
    email: U1.email,
    name: '김대학',
  });
});

test('FR-05, NFR-09, PL-04: invalid name → 400 VALIDATION_FAILED, name kept', async (t) => {
  quiet(t);
  const { auth } = await signupAndLogin(U1);
  for (const body of [undefined, {}, { name: '' }, { name: '   ' }, { name: 123 }]) {
    const res = await patchMe(auth, body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.deepEqual(res.body, invalid({ name: '이름을 입력하세요.' }));
  }
  const res = await patchMe(auth, { name: 'a'.repeat(51) });
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, invalid({ name: '이름은 50자 이하여야 합니다.' }));
  assert.equal((await patchMe(auth, { name: 'a'.repeat(50) })).status, 200);
  assert.equal((await userRow()).name, 'a'.repeat(50));
});

test('US-05 E1, PP-05: wrong current password → 400 INVALID_PASSWORD, password kept', async (t) => {
  quiet(t);
  const { auth } = await signupAndLogin(U1);
  const res = await putPassword(auth, { currentPassword: 'wrongpass1', newPassword: 'newpass123' });
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, INVALID_PASSWORD);
  assert.equal((await login(U1.password)).status, 200);
});

test('US-05 E2, PA-07, NFR-09: invalid password body → 400 VALIDATION_FAILED', async (t) => {
  quiet(t);
  const { auth } = await signupAndLogin(U1);
  const cases = [
    [
      undefined,
      { currentPassword: '현재 비밀번호를 입력하세요.', newPassword: '새 비밀번호를 입력하세요.' },
    ],
    [
      { currentPassword: '', newPassword: '' },
      { currentPassword: '현재 비밀번호를 입력하세요.', newPassword: '새 비밀번호를 입력하세요.' },
    ],
    [
      { currentPassword: U1.password, newPassword: 'short12' },
      { newPassword: '비밀번호는 8자 이상이어야 합니다.' },
    ],
    [
      { currentPassword: 12345678, newPassword: 12345678 },
      {
        currentPassword: '현재 비밀번호를 입력하세요.',
        newPassword: '비밀번호는 8자 이상이어야 합니다.',
      },
    ],
  ];
  for (const [body, fields] of cases) {
    const res = await putPassword(auth, body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.deepEqual(res.body, invalid(fields));
  }
  assert.equal((await login(U1.password)).status, 200);
});

test('US-05 3·4단계, BR-03: password changed → 204, only new password logs in', async (t) => {
  quiet(t);
  const { auth } = await signupAndLogin(U1);
  const res = await putPassword(auth, { currentPassword: U1.password, newPassword: 'newpass123' });
  assert.equal(res.status, 204);
  assert.equal(res.text, '');
  assert.equal((await login(U1.password)).status, 401);
  await loginAs({ email: U1.email, password: 'newpass123' }); // 200이 아니면 throw
  const { hash } = await userRow();
  assert.notEqual(hash, 'newpass123');
  assert.ok(hash.startsWith('$2'));
});

test('NFR-07: PATCH /me and PUT /me/password without token → 401', async (t) => {
  quiet(t);
  await signupAndLogin(U1);
  for (const res of [
    await patchMe(undefined, { name: '김대학' }),
    await putPassword(undefined, { currentPassword: U1.password, newPassword: 'newpass123' }),
  ]) {
    assert.equal(res.status, 401);
    assert.deepEqual(res.body, UNAUTHORIZED);
  }
  assert.equal((await userRow()).name, U1.name);
});

test('BR-28: updateMe/changePassword for a user deleted mid-request → 401', async () => {
  const err = { status: 401, code: 'UNAUTHORIZED' };
  await assert.rejects(updateMe(999, { name: 'x' }), err);
  await assert.rejects(
    changePassword(999, { currentPassword: 'x', newPassword: 'newpass123' }),
    err,
  );
});
