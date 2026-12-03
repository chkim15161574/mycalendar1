import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  api,
  pool,
  resetDb,
  seedSetS,
  insertSeries,
  insertCategory,
  loginAs,
  U1,
} from '../helpers.js';

beforeEach(resetDb);
after(async () => {
  await resetDb();
  await pool.end();
});

const UNAUTHORIZED = { error: { code: 'UNAUTHORIZED', message: '로그인이 필요합니다.' } };
const NOT_FOUND = { error: { code: 'NOT_FOUND', message: '요청한 항목을 찾을 수 없습니다.' } };
const NAME_TAKEN = {
  error: { code: 'CATEGORY_NAME_TAKEN', message: '이미 있는 카테고리 이름입니다.' },
};
const invalid = (fields) => ({
  error: { code: 'VALIDATION_FAILED', message: '입력값을 확인하세요.', fields },
});

const quiet = (t) => t.mock.method(console, 'log', () => {});
const countOf = async (table) =>
  (await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;

// seedSetS id 고정(RESTART IDENTITY): 카테고리 기본 1·학교 2·업무 3·U2 기본 4, S1~S7 = 1~7, U2 일정 8
// 소속: 기본 1 = S4·S5(4·5), 학교 2 = S1·S6(1·6), 업무 3 = S2·S3·S7(2·3·7)
const setup = async () => {
  const seed = await seedSetS();
  return { ...seed, c1: (await loginAs(U1)).auth };
};

const list = (c) => api().get('/api/categories').set('Authorization', c);
const rename = (c, id, body) => {
  const r = api().patch(`/api/categories/${id}`).set('Authorization', c);
  return body === undefined ? r : r.send(body);
};
const del = (c, id) => api().delete(`/api/categories/${id}`).set('Authorization', c);

const nameOf = async (id) =>
  (await pool.query('SELECT name FROM categories WHERE id = $1', [id])).rows[0]?.name;
const scheduleIdsIn = async (categoryId) =>
  (
    await pool.query('SELECT id FROM schedules WHERE category_id = $1 ORDER BY id', [categoryId])
  ).rows.map((r) => r.id);
const u2Snapshot = async () => ({
  categories: (await pool.query('SELECT * FROM categories WHERE user_id = 2 ORDER BY id')).rows,
  schedules: (await pool.query('SELECT * FROM schedules WHERE user_id = 2 ORDER BY id')).rows,
});

test('FR-07, UC-05, BR-12: rename 학교 → 대학교 (trimmed) → 200, list updated, same name again → 200', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const res = await rename(c1, 2, { name: ' 대학교 ' });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { id: 2, name: '대학교', isDefault: false });

  const listed = await list(c1);
  assert.deepEqual(
    listed.body.map((x) => x.name),
    ['기본', '대학교', '업무'],
  );

  const same = await rename(c1, 2, { name: '대학교' });
  assert.equal(same.status, 200);
  assert.deepEqual(same.body, { id: 2, name: '대학교', isDefault: false });
  assert.deepEqual(await scheduleIdsIn(2), [1, 6]); // 이름 변경은 소속 일정에 영향 없음
});

test('FR-07, BR-12: rename to existing 업무·기본 → 409, name unchanged', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  for (const name of ['업무', '기본', ' 업무 ']) {
    const res = await rename(c1, 2, { name });
    assert.equal(res.status, 409, name);
    assert.deepEqual(res.body, NAME_TAKEN, name);
  }
  assert.equal(await nameOf(2), '학교');
});

test("BR-12: uniqueness is per user (U2's 영업 does not block U1)", async (t) => {
  quiet(t);
  const { c1 } = await setup();
  assert.equal(await insertCategory(2, '영업'), 5);
  const res = await rename(c1, 2, { name: '영업' });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { id: 2, name: '영업', isDefault: false });
  assert.equal(await nameOf(5), '영업');
});

test('FR-07, BR-11: renaming default category → 400, name kept', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const res = await rename(c1, 1, { name: '일상' });
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, invalid({ name: '기본 카테고리는 이름을 바꿀 수 없습니다.' }));
  assert.equal(await nameOf(1), '기본');
});

test('FR-07, SA-04, PL-04: invalid rename body → 400, name kept', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const EMPTY = invalid({ name: '카테고리 이름을 입력하세요.' });
  for (const [body, expected] of [
    [{ name: '' }, EMPTY],
    [{ name: '   ' }, EMPTY],
    [{}, EMPTY],
    [undefined, EMPTY],
    [{ name: 123 }, EMPTY],
    [{ name: 'a'.repeat(31) }, invalid({ name: '카테고리 이름은 30자 이하여야 합니다.' })],
  ]) {
    const res = await rename(c1, 2, body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.deepEqual(res.body, expected, JSON.stringify(body));
  }
  assert.equal(await nameOf(2), '학교');
});

test('FR-07, BR-13, NFR-12: delete 학교 → 204, schedules incl. series occurrences move to 기본, count kept', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const series = await insertSeries({
    userId: 1,
    categoryId: 2,
    frequency: 'WEEKLY',
    untilDate: '2026-12-17',
    title: '자료구조 수업',
    startTime: '09:00',
    endTime: '10:30',
    occurrences: ['2026-12-03', '2026-12-10', '2026-12-17'].map((d) => ({
      startDate: d,
      endDate: d,
    })),
  });
  assert.deepEqual(series, { seriesId: 1, scheduleIds: [9, 10, 11] });
  await pool.query('UPDATE schedules SET is_completed = true WHERE id = 10');
  assert.deepEqual(await scheduleIdsIn(1), [4, 5]);
  assert.deepEqual(await scheduleIdsIn(2), [1, 6, 9, 10, 11]);
  assert.equal(await countOf('schedules'), 11);

  const res = await del(c1, 2);
  assert.equal(res.status, 204);
  assert.equal(res.text, '');

  assert.deepEqual(await scheduleIdsIn(1), [1, 4, 5, 6, 9, 10, 11]);
  assert.deepEqual(await scheduleIdsIn(2), []);
  assert.deepEqual(await scheduleIdsIn(3), [2, 3, 7]);
  assert.deepEqual(await scheduleIdsIn(4), [8]);
  assert.equal(await countOf('schedules'), 11);

  const { rows } = await pool.query(
    'SELECT id, series_id AS "seriesId", is_completed AS "isCompleted" FROM schedules WHERE id IN (6, 9, 10, 11) ORDER BY id',
  );
  assert.deepEqual(rows, [
    { id: 6, seriesId: null, isCompleted: true },
    { id: 9, seriesId: 1, isCompleted: false },
    { id: 10, seriesId: 1, isCompleted: true },
    { id: 11, seriesId: 1, isCompleted: false },
  ]);
  assert.equal(await countOf('recurrence_series'), 1);

  const listed = await list(c1);
  assert.deepEqual(listed.body, [
    { id: 1, name: '기본', isDefault: true },
    { id: 3, name: '업무', isDefault: false },
  ]);
});

test('FR-07, BR-13: delete empty category → 204, schedules untouched', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  assert.equal(await insertCategory(1, '여행'), 5);
  const res = await del(c1, 5);
  assert.equal(res.status, 204);
  assert.equal(await nameOf(5), undefined);
  assert.deepEqual(await scheduleIdsIn(1), [4, 5]);
  assert.equal(await countOf('schedules'), 8);
});

test('FR-07, BR-11: deleting default category → 400, category and schedules kept', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const res = await del(c1, 1);
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, invalid({ id: '기본 카테고리는 삭제할 수 없습니다.' }));
  assert.equal(await nameOf(1), '기본');
  assert.deepEqual(await scheduleIdsIn(1), [4, 5]);
  assert.equal(await countOf('categories'), 4);
});

test("US-17, BR-05, NFR-07: other user's or missing category rename/delete → 404, data kept", async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const before = await u2Snapshot();
  for (const [name, r] of [
    ['PATCH 4', () => rename(c1, 4, { name: '해킹' })],
    ['DELETE 4', () => del(c1, 4)],
    ['PATCH 9999', () => rename(c1, 9999, { name: '해킹' })],
    ['DELETE 9999', () => del(c1, 9999)],
  ]) {
    const res = await r();
    assert.equal(res.status, 404, name);
    assert.deepEqual(res.body, NOT_FOUND, name);
  }
  assert.deepEqual(await u2Snapshot(), before);
  assert.equal(await countOf('categories'), 4);
});

test('FR-07, NFR-07: invalid category id → 404 before body validation', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  for (const id of ['abc', '0', '-1', '2147483648']) {
    for (const [name, r] of [
      [`PATCH ${id}`, () => rename(c1, id, { name: '' })],
      [`DELETE ${id}`, () => del(c1, id)],
    ]) {
      const res = await r();
      assert.equal(res.status, 404, name);
      assert.deepEqual(res.body, NOT_FOUND, name);
    }
  }
  assert.equal(await countOf('categories'), 4);
});

test('NFR-07: rename/delete without token → 401, nothing changed', async (t) => {
  quiet(t);
  await setup();
  for (const r of [
    api().patch('/api/categories/2').send({ name: '대학교' }),
    api().delete('/api/categories/2'),
  ]) {
    const res = await r;
    assert.equal(res.status, 401);
    assert.deepEqual(res.body, UNAUTHORIZED);
  }
  assert.equal(await nameOf(2), '학교');
  assert.deepEqual(await scheduleIdsIn(2), [1, 6]);
});

test('사용자 지시, P-09, NFR-16: category rename/delete events logged without name', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const { c1 } = await setup();

  assert.equal((await rename(c1, 2, { name: '비밀이름' })).status, 200);
  assert.equal((await rename(c1, 1, { name: '일상' })).status, 400);
  assert.equal((await rename(c1, 4, { name: '해킹' })).status, 404);
  assert.equal((await del(c1, 1)).status, 400);
  assert.equal((await del(c1, 4)).status, 404);
  assert.equal((await del(c1, 3)).status, 204);
  assert.equal((await del(c1, 'abc')).status, 404); // parseId 단계 거부: 이벤트 없음

  const lines = log.mock.calls.map((c) => c.arguments.join(' '));
  for (const line of lines) {
    for (const secret of ['비밀이름', '일상', '해킹']) assert.ok(!line.includes(secret), line);
  }
  const ALLOWED = ['level', 'msg', 'userId', 'scheduleId', 'categoryId', 'seriesId', 'reason'];
  const events = lines.map((l) => JSON.parse(l)).filter((o) => o.msg?.startsWith('category_'));
  for (const e of events)
    for (const k of Object.keys(e)) assert.ok(ALLOWED.includes(k), `unexpected key ${k}`);
  const reject = (msg, categoryId, reason) => ({
    level: 'warn',
    msg,
    userId: 1,
    categoryId,
    reason,
  });
  assert.deepEqual(events, [
    { level: 'info', msg: 'category_renamed', userId: 1, categoryId: 2 },
    reject('category_rename_rejected', 1, 'default_category'),
    reject('category_rename_rejected', 4, 'category_not_found'),
    reject('category_delete_rejected', 1, 'default_category'),
    reject('category_delete_rejected', 4, 'category_not_found'),
    { level: 'info', msg: 'category_deleted', userId: 1, categoryId: 3 },
  ]);
});
