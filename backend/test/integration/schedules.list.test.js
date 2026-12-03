import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { api, pool, resetDb, seedSetS, insertSeries, loginAs, NOW, U1 } from '../helpers.js';

beforeEach(resetDb);
after(async () => {
  await resetDb();
  await pool.end();
});

const UNAUTHORIZED = { error: { code: 'UNAUTHORIZED', message: '로그인이 필요합니다.' } };
const invalid = (fields) => ({
  error: { code: 'VALIDATION_FAILED', message: '입력값을 확인하세요.', fields },
});

const quiet = (t) => t.mock.method(console, 'log', () => {});

// seedSetS id 고정(RESTART IDENTITY): 카테고리 기본 1·학교 2·업무 3·U2 기본 4, S1~S7 = 1~7, U2 일정 8
const setup = async () => {
  const seed = await seedSetS();
  return { ...seed, c1: (await loginAs(U1)).auth };
};

const list = (c, query = {}) => api().get('/api/schedules').query(query).set('Authorization', c);
const ids = (res) => res.body.map((s) => s.id);

const KEYS = [
  'categoryId',
  'categoryName',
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

// U1 시리즈(학교, 주 반복 3회차) → 시리즈 1, 회차 9~11
const insertLecture = (userId = 1, categoryId = 2) =>
  insertSeries({
    userId,
    categoryId,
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

test('US-14 기본 흐름 9단계, BR-20, A-12, PL-05: filters match expected results exactly', async (t) => {
  quiet(t);
  const { c1 } = await setup();

  const all = await list(c1, { now: NOW });
  assert.equal(all.status, 200);
  // 정렬: 시작일, 같은 날은 종일 먼저·시작 시각, id
  assert.deepEqual(ids(all), [6, 1, 3, 2, 4, 5, 7]);
  assert.deepEqual(Object.fromEntries(all.body.map((s) => [s.id, s.status])), {
    1: 'IN_PROGRESS',
    2: 'IN_PROGRESS',
    3: 'OVERDUE',
    4: 'NOT_STARTED',
    5: 'NOT_STARTED',
    6: 'DONE',
    7: 'NOT_STARTED',
  });

  for (const [step, query, expected] of [
    ['2', { status: 'NOT_STARTED' }, [4, 5, 7]],
    ['3', { status: 'IN_PROGRESS' }, [1, 2]],
    ['4', { status: 'DONE' }, [6]],
    ['5', { status: 'OVERDUE' }, [3]],
    ['6', { categoryId: '2' }, [6, 1]],
    ['7', { categoryId: '2', status: 'IN_PROGRESS' }, [1]],
    ['8', { categoryId: '3', status: 'OVERDUE' }, [3]],
    ['9', { categoryId: '2', status: 'OVERDUE' }, []],
  ]) {
    const res = await list(c1, { now: NOW, ...query });
    assert.equal(res.status, 200, `step ${step}`);
    assert.deepEqual(ids(res), expected, `step ${step}`);
    for (const s of res.body) if (query.status) assert.equal(s.status, query.status);
  }
});

test('US-14 경계 5행, BR-19, NFR-13: status computed from client now', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  for (const [now, id, expected] of [
    ['2026-12-03T10:01', 2, 'OVERDUE'],
    ['2026-12-03T08:59', 2, 'NOT_STARTED'],
    ['2026-12-05T23:59', 1, 'IN_PROGRESS'],
    ['2026-12-06T00:00', 1, 'OVERDUE'],
    ['2026-12-07T13:00', 7, 'IN_PROGRESS'],
  ]) {
    const res = await list(c1, { now });
    assert.equal(res.status, 200, now);
    assert.equal(res.body.find((s) => s.id === id).status, expected, `${now} S${id}`);
    const filtered = await list(c1, { now, status: expected });
    assert.ok(ids(filtered).includes(id), `${now} status=${expected}`);
  }
});

test('PP-01, NFR-09: invalid list query → 400; no query → all without status', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const DATE_FORMAT = '날짜 형식이 올바르지 않습니다.';
  for (const [query, fields] of [
    [{ status: 'DONE' }, { now: '상태 필터를 쓰려면 현재 시각이 필요합니다.' }],
    [{ now: 'abc' }, { now: '현재 시각 형식이 올바르지 않습니다.' }],
    [{ now: '2026-12-03T24:00' }, { now: '현재 시각 형식이 올바르지 않습니다.' }],
    [{ now: NOW, status: 'LATE' }, { status: '상태 값이 올바르지 않습니다.' }],
    [{ from: '2026-12-01' }, { to: '시작일과 종료일은 함께 지정하세요.' }],
    [{ to: '2026-12-01' }, { from: '시작일과 종료일은 함께 지정하세요.' }],
    [{ from: '2026-12-31', to: '2026-12-01' }, { to: '종료일은 시작일보다 같거나 늦어야 합니다.' }],
    [{ from: '2026-13-01', to: '2026-12-31' }, { from: DATE_FORMAT }],
    [{ categoryId: 'abc' }, { categoryId: '카테고리가 올바르지 않습니다.' }],
    [{ categoryId: '0' }, { categoryId: '카테고리가 올바르지 않습니다.' }],
  ]) {
    const res = await list(c1, query);
    assert.equal(res.status, 400, JSON.stringify(query));
    assert.deepEqual(res.body, invalid(fields), JSON.stringify(query));
  }

  const res = await list(c1);
  assert.equal(res.status, 200);
  assert.deepEqual(ids(res), [6, 1, 3, 2, 4, 5, 7]);
  for (const s of res.body) {
    assert.equal(Object.hasOwn(s, 'status'), false);
    assert.deepEqual(Object.keys(s).sort(), KEYS);
  }
});

test('NFR-03, US-15, BR-17: from/to returns schedules overlapping the period', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  for (const [from, to, expected] of [
    ['2026-12-01', '2026-12-01', [6, 1]],
    ['2026-12-07', '2026-12-07', [7]],
    ['2026-12-02', '2026-12-02', [1, 3]],
    ['2026-12-08', '2026-12-31', [7]],
    ['2026-11-01', '2026-11-29', []],
    ['2026-11-30', '2026-12-31', [6, 1, 3, 2, 4, 5, 7]],
  ]) {
    const res = await list(c1, { from, to });
    assert.equal(res.status, 200, `${from}~${to}`);
    assert.deepEqual(ids(res), expected, `${from}~${to}`);
  }
  const combined = await list(c1, {
    now: NOW,
    from: '2026-12-03',
    to: '2026-12-03',
    status: 'NOT_STARTED',
  });
  assert.deepEqual(ids(combined), [4]);
});

test('PP-13, PL-02: occurrence rows carry seriesId·frequency, single rows null', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const { seriesId, scheduleIds } = await insertLecture();
  assert.equal(seriesId, 1);
  assert.deepEqual(scheduleIds, [9, 10, 11]);

  const res = await list(c1, { now: NOW, from: '2026-12-03', to: '2026-12-03' });
  assert.equal(res.status, 200);
  assert.deepEqual(ids(res), [1, 2, 9, 4]);
  const occ = res.body.find((s) => s.id === 9);
  assert.equal(occ.seriesId, 1);
  assert.equal(occ.frequency, 'WEEKLY');
  assert.equal(occ.categoryName, '학교');
  assert.equal(occ.status, 'IN_PROGRESS');
  for (const s of res.body.filter((x) => x.id !== 9)) {
    assert.equal(s.seriesId, null, String(s.id));
    assert.equal(s.frequency, null, String(s.id));
  }

  const later = await list(c1, { now: NOW, from: '2026-12-10', to: '2026-12-17' });
  assert.deepEqual(
    later.body.map((s) => [s.id, s.seriesId, s.status]),
    [
      [10, 1, 'NOT_STARTED'],
      [11, 1, 'NOT_STARTED'],
    ],
  );
});

test("US-17 확인, BR-05, NFR-07: other user's schedules never listed", async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const { scheduleIds } = await insertLecture(2, 4); // U2 시리즈 회차 9~11
  const foreign = [8, ...scheduleIds];

  for (const query of [
    {},
    { now: NOW },
    { from: '2026-12-03', to: '2026-12-03' },
    { from: '2026-12-01', to: '2026-12-31', now: NOW },
    { now: NOW, status: 'NOT_STARTED' },
    { now: NOW, status: 'IN_PROGRESS' },
    { categoryId: '1' },
  ]) {
    const res = await list(c1, query);
    assert.equal(res.status, 200, JSON.stringify(query));
    for (const id of ids(res)) assert.ok(!foreign.includes(id), `${JSON.stringify(query)} ${id}`);
  }

  const cat4 = await list(c1, { categoryId: '4' });
  assert.equal(cat4.status, 200);
  assert.deepEqual(cat4.body, []);
});

test('PL-02: list item shape', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const res = await list(c1, { now: NOW, categoryId: '2' });
  const { createdAt, updatedAt, ...rest } = res.body.find((s) => s.id === 1);
  assert.match(createdAt, ISO);
  assert.match(updatedAt, ISO);
  assert.deepEqual(rest, {
    id: 1,
    categoryId: 2,
    categoryName: '학교',
    seriesId: null,
    frequency: null,
    title: '기말 프로젝트',
    description: '팀 프로젝트 최종 제출',
    startDate: '2026-12-01',
    endDate: '2026-12-05',
    startTime: null,
    endTime: null,
    isCompleted: false,
    status: 'IN_PROGRESS',
  });
  const s6 = res.body.find((s) => s.id === 6);
  assert.equal(s6.isCompleted, true);
});

test('NFR-07: list without token → 401', async (t) => {
  quiet(t);
  await setup();
  const res = await api().get('/api/schedules').query({ now: NOW });
  assert.equal(res.status, 401);
  assert.deepEqual(res.body, UNAUTHORIZED);
});

test('PP-01, P-08: list SQL has no status condition', () => {
  const src = readFileSync(
    new URL('../../src/modules/schedules/schedules.repository.js', import.meta.url),
    'utf8',
  ).replaceAll('updated_at = now()', '');
  assert.match(src, /export async function findSchedules\(/);
  assert.doesNotMatch(src, /now\(\)|CURRENT_|LOCALTIMESTAMP/i);
  assert.doesNotMatch(src, /NOT_STARTED|IN_PROGRESS|OVERDUE|'DONE'/);
  assert.doesNotMatch(src, /WHERE[^`]*is_completed/);
});

test('사용자 지시, P-09, NFR-16: only rejected list query is logged', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const { c1 } = await setup();
  assert.equal((await list(c1, { status: 'DONE' })).status, 400);
  assert.equal((await list(c1, { now: NOW, status: 'DONE' })).status, 200);

  const events = log.mock.calls
    .map((c) => JSON.parse(c.arguments.join(' ')))
    .filter((o) => o.msg?.startsWith('schedule_'));
  assert.deepEqual(events, [
    { level: 'warn', msg: 'schedule_list_rejected', userId: 1, reason: 'validation_failed' },
  ]);
});
