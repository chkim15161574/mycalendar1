import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { signAccessToken } from '../../src/modules/auth/tokens.js';
import { findCategoryById } from '../../src/modules/categories/categories.repository.js';
import {
  api,
  pool,
  resetDb,
  insertUser,
  insertCategory,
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
const NAME_TAKEN = {
  error: { code: 'CATEGORY_NAME_TAKEN', message: '이미 있는 카테고리 이름입니다.' },
};
const invalid = (fields) => ({
  error: { code: 'VALIDATION_FAILED', message: '입력값을 확인하세요.', fields },
});

const quiet = (t) => t.mock.method(console, 'log', () => {});
const countOf = async (table) =>
  (await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;

const list = (c) => api().get('/api/categories').set('Authorization', c);
const add = (c, body) => {
  const r = api().post('/api/categories').set('Authorization', c);
  return body === undefined ? r : r.send(body);
};
const login = async (user = U1) => (await signupAndLogin(user)).auth;

test('US-06, FR-06, BR-10: default only after signup, 3 after adding 학교·업무', async (t) => {
  quiet(t);
  const c = await login();
  const first = await list(c);
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, [{ id: 1, name: '기본', isDefault: true }]);

  const school = await add(c, { name: '학교' });
  assert.equal(school.status, 201);
  assert.deepEqual(school.body, { id: 2, name: '학교', isDefault: false });
  const work = await add(c, { name: '업무' });
  assert.equal(work.status, 201);
  assert.deepEqual(work.body, { id: 3, name: '업무', isDefault: false });

  const last = await list(c);
  assert.deepEqual(
    last.body.map((x) => x.name),
    ['기본', '학교', '업무'],
  );
});

test('PL-05: default first, then id order', async (t) => {
  quiet(t);
  const u = await insertUser(U1);
  await insertCategory(u, '가');
  await insertCategory(u, '기본', true);
  await insertCategory(u, '나');
  const res = await list(`Bearer ${signAccessToken(u)}`);
  assert.equal(res.status, 200);
  assert.deepEqual(
    res.body.map((x) => x.id),
    [2, 1, 3],
  );
});

test('US-06 E1·E2, BR-12: duplicate 학교 and 기본 → 409, count unchanged', async (t) => {
  quiet(t);
  const c = await login();
  assert.equal((await add(c, { name: '학교' })).status, 201);
  for (const name of ['학교', '기본', ' 학교 ']) {
    const res = await add(c, { name });
    assert.equal(res.status, 409, name);
    assert.deepEqual(res.body, NAME_TAKEN);
  }
  assert.equal(await countOf('categories'), 2);
});

test('BR-12, PL-04: uniqueness is per user and case-sensitive', async (t) => {
  quiet(t);
  const c1 = await login(U1);
  const c2 = await login(U2);
  for (const [c, name] of [
    [c1, '학교'],
    [c2, '학교'],
    [c1, 'School'],
    [c1, 'school'],
  ]) {
    assert.equal((await add(c, { name })).status, 201, name);
  }
});

test('US-06 E3, SA-04, NFR-09: empty or blank name → 400', async (t) => {
  quiet(t);
  const c = await login();
  for (const body of [
    { name: '' },
    { name: '   ' },
    {},
    undefined,
    { name: 123 },
    { name: null },
  ]) {
    const res = await add(c, body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.deepEqual(res.body, invalid({ name: '카테고리 이름을 입력하세요.' }));
  }
  assert.equal(await countOf('categories'), 1);
});

test('PL-04: name length limit 30 after trim, stored trimmed', async (t) => {
  quiet(t);
  const c = await login();
  const long = await add(c, { name: 'a'.repeat(31) });
  assert.equal(long.status, 400);
  assert.deepEqual(long.body, invalid({ name: '카테고리 이름은 30자 이하여야 합니다.' }));

  const cases = [
    ['b'.repeat(30), 'b'.repeat(30)],
    ['  ' + 'c'.repeat(30) + '  ', 'c'.repeat(30)],
    [' 동아리 ', '동아리'],
  ];
  for (const [input, stored] of cases) {
    const res = await add(c, { name: input });
    assert.equal(res.status, 201, input);
    assert.equal(res.body.name, stored);
  }
  const { rows } = await pool.query('SELECT name FROM categories WHERE NOT is_default ORDER BY id');
  assert.deepEqual(
    rows.map((r) => r.name),
    cases.map(([, stored]) => stored),
  );
});

test('BR-10: isDefault in body is ignored', async (t) => {
  quiet(t);
  const c = await login();
  const res = await add(c, { name: '여행', isDefault: true });
  assert.equal(res.status, 201);
  assert.equal(res.body.isDefault, false);
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM categories WHERE is_default');
  assert.equal(rows[0].n, 1);
});

test('US-17, BR-05, NFR-07: list shows only own categories', async (t) => {
  quiet(t);
  const c1 = await login(U1);
  const c2 = await login(U2);
  assert.equal((await add(c2, { name: '영업' })).status, 201);
  const res = await list(c1);
  assert.deepEqual(res.body, [{ id: 1, name: '기본', isDefault: true }]);
});

test('NFR-07: categories without token → 401, nothing created', async (t) => {
  quiet(t);
  for (const r of [
    api().get('/api/categories'),
    api().post('/api/categories').send({ name: '학교' }),
  ]) {
    const res = await r;
    assert.equal(res.status, 401);
    assert.deepEqual(res.body, UNAUTHORIZED);
  }
  assert.equal(await countOf('categories'), 0);
});

test('BR-18, PP-06: findCategoryById returns only own category', async () => {
  const u1 = await insertUser(U1);
  const u2 = await insertUser(U2);
  const u1Cat = await insertCategory(u1, '학교');
  const u2Cat = await insertCategory(u2, '영업');
  assert.deepEqual(await findCategoryById(pool, u1, u1Cat), {
    id: u1Cat,
    name: '학교',
    isDefault: false,
  });
  assert.equal(await findCategoryById(pool, u1, u2Cat), undefined);
  assert.equal(await findCategoryById(pool, u1, 9999), undefined);
});

test('설계 원칙 3.5, NFR-07: every non-INSERT categories SQL has user_id = $n', () => {
  const src = readFileSync(
    new URL('../../src/modules/categories/categories.repository.js', import.meta.url),
    'utf8',
  );
  const sqls = [...src.matchAll(/'((?:SELECT|UPDATE|DELETE)[^']*)'/g)].map((m) => m[1]);
  assert.ok(sqls.length >= 1);
  for (const sql of sqls) assert.match(sql, /user_id = \$\d/);
});

test('FR-06: response has only id, name, isDefault', async (t) => {
  quiet(t);
  const c = await login();
  const created = await add(c, { name: '학교' });
  const listed = await list(c);
  for (const x of [created.body, ...listed.body])
    assert.deepEqual(Object.keys(x).sort(), ['id', 'isDefault', 'name']);
});
