import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, pool, resetDb, seedSetS, insertSeries, loginAs, U1 } from '../helpers.js';

beforeEach(resetDb);
after(async () => {
  await resetDb();
  await pool.end();
});

const UNAUTHORIZED = { error: { code: 'UNAUTHORIZED', message: '로그인이 필요합니다.' } };
const NOT_FOUND = { error: { code: 'NOT_FOUND', message: '요청한 항목을 찾을 수 없습니다.' } };

const quiet = (t) => t.mock.method(console, 'log', () => {});
const countOf = async (table) =>
  (await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;

// seedSetS id 고정(RESTART IDENTITY): 카테고리 기본 1·학교 2·업무 3·U2 기본 4, S1~S7 = 1~7, U2 일정 8
const setup = async () => {
  const seed = await seedSetS();
  return { ...seed, c1: (await loginAs(U1)).auth };
};

const post = (c, body) => api().post('/api/schedules').set('Authorization', c).send(body);
const get = (c, id) => api().get(`/api/schedules/${id}`).set('Authorization', c);
const del = (c, id) => api().delete(`/api/schedules/${id}`).set('Authorization', c);

const scheduleIdsOf = async (seriesId) =>
  (
    await pool.query('SELECT id FROM schedules WHERE series_id = $1 ORDER BY id', [seriesId])
  ).rows.map((r) => r.id);
const seriesIds = async () =>
  (await pool.query('SELECT id FROM recurrence_series ORDER BY id')).rows.map((r) => r.id);

// 주 반복 시리즈 직접 INSERT(회차 계산 안 함). 날짜 n개 → 회차 n개
const insertWeekly = (dates, userId = 1, categoryId = 2) =>
  insertSeries({
    userId,
    categoryId,
    frequency: 'WEEKLY',
    untilDate: dates.at(-1),
    title: '자료구조 수업',
    startTime: '09:00',
    endTime: '10:30',
    occurrences: dates.map((d) => ({ startDate: d, endDate: d })),
  });
const LECTURE_DATES = ['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31'];

test('US-12, BR-16, FR-10: delete single schedule → 204, then 404', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const created = await post(c1, {
    title: '알람 확인',
    startDate: '2026-12-03',
    endDate: '2026-12-03',
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.id, 9);

  const res = await del(c1, 9);
  assert.equal(res.status, 204);
  assert.equal(res.text, '');

  for (const [name, r] of [
    ['GET /9', get(c1, 9)],
    ['DELETE /9 again', del(c1, 9)],
  ]) {
    const again = await r;
    assert.equal(again.status, 404, name);
    assert.deepEqual(again.body, NOT_FOUND, name);
  }
  assert.equal(await countOf('schedules'), 8);
});

test('US-13 2단계, FR-19: delete one occurrence keeps the other 4 and the series', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const { seriesId, scheduleIds } = await insertWeekly(LECTURE_DATES);
  assert.equal(seriesId, 1);
  assert.deepEqual(scheduleIds, [9, 10, 11, 12, 13]);

  const res = await del(c1, 11); // 12-17 회차
  assert.equal(res.status, 204);
  assert.deepEqual(await scheduleIdsOf(1), [9, 10, 12, 13]);
  assert.deepEqual(await seriesIds(), [1]);
  assert.equal((await get(c1, 10)).body.seriesId, 1);
});

test('US-13 A1, BR-27, AD-03, NFR-12: deleting last occurrence deletes the series too', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const a = await insertWeekly(['2026-12-03', '2026-12-10']); // 시리즈 1, 회차 9·10
  const b = await insertWeekly(['2026-12-04']); // 시리즈 2, 회차 11
  assert.deepEqual([a.seriesId, b.seriesId], [1, 2]);
  assert.deepEqual([...a.scheduleIds, ...b.scheduleIds], [9, 10, 11]);

  assert.equal((await del(c1, 9)).status, 204);
  assert.deepEqual(await seriesIds(), [1, 2]);
  assert.deepEqual(await scheduleIdsOf(1), [10]);

  assert.equal((await del(c1, 10)).status, 204);
  assert.deepEqual(await seriesIds(), [2]);
  assert.deepEqual(await scheduleIdsOf(2), [11]);

  // 단일 일정 삭제는 시리즈에 영향 없음
  assert.equal((await del(c1, 5)).status, 204);
  assert.deepEqual(await seriesIds(), [2]);

  assert.equal((await del(c1, 11)).status, 204);
  assert.deepEqual(await seriesIds(), []);
  assert.equal(await countOf('schedules'), 7); // S1~S4, S6, S7, U2 일정
});

test("US-17 4단계, NFR-07: other user's or missing schedule delete → 404, data kept", async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const u2 = await insertWeekly(['2026-12-03'], 2, 4); // U2 시리즈 1, 회차 9
  assert.deepEqual(u2, { seriesId: 1, scheduleIds: [9] });
  const snapshot = async () =>
    (await pool.query('SELECT * FROM schedules WHERE user_id = 2 ORDER BY id')).rows;
  const before = await snapshot();
  assert.equal(before.length, 2);

  for (const id of [8, 9, 9999, 'abc', '0', '-1', '2147483648']) {
    const res = await del(c1, id);
    assert.equal(res.status, 404, String(id));
    assert.deepEqual(res.body, NOT_FOUND, String(id));
  }
  assert.deepEqual(await snapshot(), before);
  assert.deepEqual(await seriesIds(), [1]);
  assert.equal(await countOf('schedules'), 9);
});

test('NFR-07: delete without token → 401', async (t) => {
  quiet(t);
  await setup();
  for (const id of [1, 'abc']) {
    const res = await api().delete(`/api/schedules/${id}`);
    assert.equal(res.status, 401, String(id));
    assert.deepEqual(res.body, UNAUTHORIZED, String(id));
  }
  assert.equal(await countOf('schedules'), 8);
});

test('사용자 지시, P-09, NFR-16: delete events logged', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const { c1 } = await setup();
  await insertWeekly(['2026-12-03', '2026-12-10']); // 시리즈 1, 회차 9·10

  assert.equal((await del(c1, 9)).status, 204);
  assert.equal((await del(c1, 10)).status, 204);
  assert.equal((await del(c1, 8)).status, 404);
  assert.equal((await del(c1, 'abc')).status, 404); // parseId 단계 거부: 이벤트 없음

  const ALLOWED = ['level', 'msg', 'userId', 'scheduleId', 'categoryId', 'seriesId', 'reason'];
  const events = log.mock.calls
    .map((c) => JSON.parse(c.arguments.join(' ')))
    .filter((o) => o.msg?.startsWith('schedule_'));
  for (const e of events)
    for (const k of Object.keys(e)) assert.ok(ALLOWED.includes(k), `unexpected key ${k}`);
  assert.deepEqual(events, [
    { level: 'info', msg: 'schedule_deleted', userId: 1, scheduleId: 9 },
    { level: 'info', msg: 'schedule_deleted', userId: 1, scheduleId: 10 },
    { level: 'info', msg: 'schedule_series_deleted', userId: 1, seriesId: 1 },
    {
      level: 'warn',
      msg: 'schedule_delete_rejected',
      userId: 1,
      scheduleId: 8,
      reason: 'schedule_not_found',
    },
  ]);
});
