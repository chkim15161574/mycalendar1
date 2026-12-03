import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, pool, resetDb, seedSetS, insertSeries, loginAs, NOW, U1 } from '../helpers.js';

beforeEach(resetDb);
after(async () => {
  await resetDb();
  await pool.end();
});

const UNAUTHORIZED = { error: { code: 'UNAUTHORIZED', message: '로그인이 필요합니다.' } };
const NOT_FOUND = { error: { code: 'NOT_FOUND', message: '요청한 항목을 찾을 수 없습니다.' } };
const invalid = (fields) => ({
  error: { code: 'VALIDATION_FAILED', message: '입력값을 확인하세요.', fields },
});

const quiet = (t) => t.mock.method(console, 'log', () => {});

// seedSetS id 고정(RESTART IDENTITY): 카테고리 기본 1·학교 2·업무 3·U2 기본 4, S1~S7 = 1~7, U2 일정 8
const setup = async () => {
  const seed = await seedSetS();
  return { ...seed, c1: (await loginAs(U1)).auth };
};

const get = (c, id) => api().get(`/api/schedules/${id}`).set('Authorization', c);
const patch = (c, id, body) =>
  api().patch(`/api/schedules/${id}/completion`).set('Authorization', c).send(body);
const list = (c, query) => api().get('/api/schedules').query(query).set('Authorization', c);
const statusOf = async (c, id) =>
  (await list(c, { now: NOW })).body.find((s) => s.id === id).status;
const ids = (res) => res.body.map((s) => s.id);

const KEYS = [
  'categoryId',
  'createdAt',
  'description',
  'endDate',
  'endTime',
  'frequency',
  'id',
  'isCompleted',
  'seriesId',
  'startDate',
  'startTime',
  'title',
  'updatedAt',
];
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const OLD = '2026-01-01T00:00:00.000Z';
const rowOf = async (id) =>
  (await pool.query('SELECT is_completed, updated_at FROM schedules WHERE id = $1', [id])).rows[0];

test('US-11 1·2단계, BR-14, BR-15, ERD-04: complete overdue schedule → DONE, undo → OVERDUE', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  await pool.query(`UPDATE schedules SET updated_at = '2026-01-01T00:00:00Z'`);
  const before = (await get(c1, 3)).body;

  const done = await patch(c1, 3, { isCompleted: true });
  assert.equal(done.status, 200);
  assert.deepEqual(Object.keys(done.body).sort(), KEYS);
  assert.equal(done.body.isCompleted, true);
  assert.match(done.body.updatedAt, ISO);
  assert.notEqual(done.body.updatedAt, OLD);
  const mask = (o) => ({ ...o, isCompleted: null, updatedAt: null });
  assert.deepEqual(mask(done.body), mask(before));
  assert.deepEqual((await get(c1, 3)).body, done.body);

  assert.equal(await statusOf(c1, 3), 'DONE');
  assert.deepEqual(ids(await list(c1, { now: NOW, status: 'DONE' })), [6, 3]);

  const undone = await patch(c1, 3, { isCompleted: false });
  assert.equal(undone.status, 200);
  assert.equal(undone.body.isCompleted, false);
  assert.equal(await statusOf(c1, 3), 'OVERDUE');
  assert.deepEqual(ids(await list(c1, { now: NOW, status: 'OVERDUE' })), [3]);

  assert.equal((await rowOf(1)).updated_at.toISOString(), OLD); // 다른 일정 그대로
});

test('US-11 3단계, BR-26: completing one occurrence leaves the rest of the series', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const { scheduleIds } = await insertSeries({
    userId: 1,
    categoryId: 2,
    frequency: 'WEEKLY',
    untilDate: '2026-12-31',
    title: '자료구조 수업',
    startTime: '09:00',
    endTime: '10:30',
    occurrences: ['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31'].map(
      (d) => ({ startDate: d, endDate: d }),
    ),
  });
  assert.deepEqual(scheduleIds, [9, 10, 11, 12, 13]);

  const res = await patch(c1, 9, { isCompleted: true });
  assert.equal(res.status, 200);
  assert.equal(res.body.seriesId, 1);
  assert.equal(res.body.frequency, 'WEEKLY');
  assert.equal(res.body.isCompleted, true);

  const l = await list(c1, { now: NOW, from: '2026-12-03', to: '2026-12-31', categoryId: '2' });
  assert.deepEqual(
    l.body.filter((s) => s.seriesId === 1).map((s) => [s.id, s.isCompleted, s.status]),
    [
      [9, true, 'DONE'],
      [10, false, 'NOT_STARTED'],
      [11, false, 'NOT_STARTED'],
      [12, false, 'NOT_STARTED'],
      [13, false, 'NOT_STARTED'],
    ],
  );
});

test('US-11 4단계, BR-14: future schedule can be completed and undone; idempotent', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  for (const [value, expected] of [
    [true, 'DONE'],
    [true, 'DONE'],
    [false, 'NOT_STARTED'],
  ]) {
    const res = await patch(c1, 5, { isCompleted: value });
    assert.equal(res.status, 200, String(value));
    assert.equal(res.body.isCompleted, value);
    assert.equal(Object.hasOwn(res.body, 'status'), false);
    assert.equal(await statusOf(c1, 5), expected, String(value));
  }
});

test("US-17 3단계, NFR-07: other user's or missing schedule completion → 404", async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const before = await rowOf(8);
  for (const id of [8, 9999, 'abc', '0', '2147483648']) {
    const res = await patch(c1, id, { isCompleted: true });
    assert.equal(res.status, 404, String(id));
    assert.deepEqual(res.body, NOT_FOUND, String(id));
  }
  assert.deepEqual(await rowOf(8), before);
  assert.equal(before.is_completed, false);
});

test('FR-11, BR-14, NFR-09: non-boolean isCompleted → 400, row unchanged', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const before = await rowOf(3);
  const fields = { isCompleted: '완료 여부는 true 또는 false여야 합니다.' };
  for (const [name, body] of [
    ["'true'", { isCompleted: 'true' }],
    ['1', { isCompleted: 1 }],
    ['null', { isCompleted: null }],
    ['{}', {}],
    ['array', [true]],
    ['no body', undefined],
  ]) {
    const res = await patch(c1, 3, body);
    assert.equal(res.status, 400, name);
    assert.deepEqual(res.body, invalid(fields), name);
  }
  assert.deepEqual(await rowOf(3), before);
});

test('NFR-07: completion without token → 401', async (t) => {
  quiet(t);
  await setup();
  const before = await rowOf(3);
  const res = await api().patch('/api/schedules/3/completion').send({ isCompleted: true });
  assert.equal(res.status, 401);
  assert.deepEqual(res.body, UNAUTHORIZED);
  assert.deepEqual(await rowOf(3), before);
});

test('사용자 지시, P-09, NFR-16: completion events logged', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const { c1 } = await setup();
  assert.equal((await patch(c1, 3, { isCompleted: true })).status, 200);
  assert.equal((await patch(c1, 8, { isCompleted: true })).status, 404);

  const events = log.mock.calls
    .map((c) => JSON.parse(c.arguments.join(' ')))
    .filter((o) => o.msg?.startsWith('schedule_'));
  assert.deepEqual(events, [
    { level: 'info', msg: 'schedule_completion_updated', userId: 1, scheduleId: 3 },
    {
      level: 'warn',
      msg: 'schedule_completion_rejected',
      userId: 1,
      scheduleId: 8,
      reason: 'schedule_not_found',
    },
  ]);
});
