import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { api, pool, resetDb, seedSetS, insertSeries, loginAs, U1 } from '../helpers.js';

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
const countOf = async (table) =>
  (await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;

// seedSetS id 고정(RESTART IDENTITY): 카테고리 기본 1·학교 2·업무 3·U2 기본 4, S1~S7 = 1~7, U2 일정 8
const setup = async () => {
  const seed = await seedSetS();
  return { ...seed, c1: (await loginAs(U1)).auth };
};

const post = (c, body) => api().post('/api/schedules').set('Authorization', c).send(body);
const get = (c, id) => api().get(`/api/schedules/${id}`).set('Authorization', c);
const put = (c, id, body) => api().put(`/api/schedules/${id}`).set('Authorization', c).send(body);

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

const BASE = Object.freeze({ title: '팀 회의', startDate: '2026-12-03', endDate: '2026-12-03' });
const BASE_DATES = Object.freeze({ startDate: '2026-12-10', endDate: '2026-12-10' });
// undefined 값은 키 삭제
const withOverride = (over) => {
  const body = { ...BASE, ...over };
  for (const k of Object.keys(body)) if (body[k] === undefined) delete body[k];
  return body;
};
const ORDER = '종료 시점은 시작 시점보다 같거나 늦어야 합니다.';
const PAIR = '시작·종료 시각은 둘 다 입력하세요.';
const TIME_FORMAT = '시각 형식이 올바르지 않습니다.';
const INVALID_CASES = [
  ['US-07 E1', { title: '' }, { title: '제목을 입력하세요.' }],
  ['US-07 E1', { title: undefined }, { title: '제목을 입력하세요.' }],
  ['US-07 E2', { startDate: undefined }, { startDate: '시작일을 입력하세요.' }],
  ['US-07 E2', { endDate: '' }, { endDate: '종료일을 입력하세요.' }],
  ['US-07 E3', { startDate: '2026-12-05', endDate: '2026-12-01' }, { endDate: ORDER }],
  ['US-08 E1', { startTime: '09:00' }, { endTime: PAIR }],
  ['US-08 E1 반대', { endTime: '10:00' }, { startTime: PAIR }],
  ['US-08 E2', { startTime: '15:00', endTime: '14:00' }, { endDate: ORDER }],
  ['US-08 E3', { endDate: '2026-12-02', startTime: '09:00', endTime: '18:00' }, { endDate: ORDER }],
  ['US-08 E4', { startTime: '25:00', endTime: '10:00' }, { startTime: TIME_FORMAT }],
  ['US-08 E4', { startTime: '9시', endTime: '10:00' }, { startTime: TIME_FORMAT }],
  [
    'NFR-09',
    { startDate: '2026-02-30', endDate: '2026-03-01' },
    { startDate: '날짜 형식이 올바르지 않습니다.' },
  ],
];

test('US-07, BR-09, BR-08, FR-08: all-day schedules, default category, past date', async (t) => {
  quiet(t);
  const { c1 } = await setup();

  const a = await post(c1, {
    title: '기말 프로젝트',
    description: '',
    categoryId: 2,
    startDate: '2026-12-01',
    endDate: '2026-12-05',
  });
  assert.equal(a.status, 201);
  const { createdAt, updatedAt, ...rest } = a.body;
  assert.match(createdAt, ISO);
  assert.match(updatedAt, ISO);
  assert.equal(createdAt, updatedAt);
  assert.deepEqual(rest, {
    id: 9,
    categoryId: 2,
    seriesId: null,
    frequency: null,
    title: '기말 프로젝트',
    description: null,
    startDate: '2026-12-01',
    endDate: '2026-12-05',
    startTime: null,
    endTime: null,
    isCompleted: false,
  });

  const b = await post(c1, { title: '독서 모임', startDate: '2026-12-04', endDate: '2026-12-04' });
  assert.equal(b.status, 201);
  assert.equal(b.body.categoryId, 1);

  const c = await post(c1, {
    title: '보고서 제출',
    categoryId: 3,
    startDate: '2026-12-02',
    endDate: '2026-12-02',
    startTime: null,
    endTime: null,
  });
  assert.equal(c.status, 201);

  for (const res of [a, b, c]) assert.deepEqual(Object.keys(res.body).sort(), KEYS);
});

test('US-08, BR-22, NFR-11, RK-03: timed schedules stored and returned as HH:mm, DATE as string', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const bodies = [
    {
      title: '팀 회의',
      categoryId: 3,
      startDate: '2026-12-03',
      endDate: '2026-12-03',
      startTime: '09:00',
      endTime: '10:00',
    },
    {
      title: '워크숍',
      startDate: '2026-12-07',
      endDate: '2026-12-08',
      startTime: '13:00',
      endTime: '12:00',
    },
    {
      title: '알람 확인',
      startDate: '2026-12-03',
      endDate: '2026-12-03',
      startTime: '10:00',
      endTime: '10:00',
    },
  ];
  const ids = [];
  for (const body of bodies) {
    const res = await post(c1, body);
    assert.equal(res.status, 201, body.title);
    for (const k of ['startDate', 'endDate', 'startTime', 'endTime'])
      assert.equal(res.body[k], body[k], `${body.title} ${k}`);
    const { rows } = await pool.query(
      `SELECT start_date::text AS sd, end_date::text AS ed,
              to_char(start_time, 'HH24:MI') AS st, to_char(end_time, 'HH24:MI') AS et
         FROM schedules WHERE id = $1`,
      [res.body.id],
    );
    assert.deepEqual(rows[0], {
      sd: body.startDate,
      ed: body.endDate,
      st: body.startTime,
      et: body.endTime,
    });
    ids.push(res.body.id);
  }

  // C3: NFR-11, RK-03
  const got = await get(c1, ids[1]);
  assert.equal(got.status, 200);
  assert.equal(got.body.startDate, '2026-12-07');
  assert.equal(got.body.endDate, '2026-12-08');
  assert.equal(typeof got.body.startDate, 'string');
});

test('US-07 E1~E3, US-08 E1~E4, NFR-09: invalid create → 400, nothing created', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  for (const [name, over, fields] of INVALID_CASES) {
    const res = await post(c1, withOverride(over));
    assert.equal(res.status, 400, name);
    assert.deepEqual(res.body, invalid(fields), name);
  }
  assert.equal(await countOf('schedules'), 8);
});

test('FR-09, PP-13: GET own schedule', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const s1 = await get(c1, 1);
  assert.equal(s1.status, 200);
  const { createdAt, updatedAt, ...rest } = s1.body;
  assert.match(createdAt, ISO);
  assert.match(updatedAt, ISO);
  assert.deepEqual(rest, {
    id: 1,
    categoryId: 2,
    seriesId: null,
    frequency: null,
    title: '기말 프로젝트',
    description: '팀 프로젝트 최종 제출',
    startDate: '2026-12-01',
    endDate: '2026-12-05',
    startTime: null,
    endTime: null,
    isCompleted: false,
  });

  const s2 = await get(c1, 2);
  assert.equal(s2.status, 200);
  assert.equal(s2.body.startTime, '09:00');
  assert.equal(s2.body.endTime, '10:00');

  const s6 = await get(c1, 6);
  assert.equal(s6.status, 200);
  assert.equal(s6.body.isCompleted, true);
});

test('US-10, BR-22, ERD-04: edit title·category·all-day↔timed, updatedAt changes', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  await pool.query(`UPDATE schedules SET updated_at = '2026-01-01T00:00:00Z'`);
  const before = await get(c1, 5);
  assert.equal(before.body.updatedAt, OLD);

  const toTimed = await put(c1, 5, {
    title: '독서 모임(2장)',
    categoryId: 2,
    startDate: '2026-12-04',
    endDate: '2026-12-04',
    startTime: '19:00',
    endTime: '21:00',
  });
  assert.equal(toTimed.status, 200);
  assert.equal(toTimed.body.title, '독서 모임(2장)');
  assert.equal(toTimed.body.categoryId, 2);
  assert.equal(toTimed.body.startTime, '19:00');
  assert.equal(toTimed.body.endTime, '21:00');
  assert.match(toTimed.body.updatedAt, ISO);
  assert.notEqual(toTimed.body.updatedAt, OLD);
  assert.equal(toTimed.body.createdAt, before.body.createdAt);
  assert.deepEqual((await get(c1, 5)).body, toTimed.body);

  const toAllDay = await put(c1, 2, {
    title: '팀 회의',
    categoryId: 3,
    startDate: '2026-12-03',
    endDate: '2026-12-03',
  });
  assert.equal(toAllDay.status, 200);
  assert.equal(toAllDay.body.startTime, null);
  assert.equal(toAllDay.body.endTime, null);
  assert.deepEqual((await get(c1, 2)).body, toAllDay.body);

  assert.equal((await get(c1, 1)).body.updatedAt, OLD);
});

test('swagger PUT, BR-09: categoryId omitted on edit → default category', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const res = await put(c1, 1, {
    title: '기말 프로젝트',
    startDate: '2026-12-01',
    endDate: '2026-12-05',
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.categoryId, 1);
});

test('US-10 E, BR-06·07·22: invalid edit → 400, row unchanged', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const before = (await get(c1, 5)).body;
  // title '', 종료<시작, 시각 하나
  for (const [name, over, fields] of [INVALID_CASES[0], INVALID_CASES[4], INVALID_CASES[5]]) {
    const res = await put(c1, 5, withOverride(over));
    assert.equal(res.status, 400, name);
    assert.deepEqual(res.body, invalid(fields), name);
  }
  assert.deepEqual((await get(c1, 5)).body, before);
});

test('BR-26: recurrence key on edit → 400', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const before = (await get(c1, 5)).body;
  for (const recurrence of [null, { frequency: 'DAILY', untilDate: '2026-12-31' }]) {
    const res = await put(c1, 5, { ...BASE, recurrence });
    assert.equal(res.status, 400, JSON.stringify(recurrence));
    assert.deepEqual(res.body, invalid({ recurrence: '반복 설정은 변경할 수 없습니다.' }));
  }
  assert.deepEqual((await get(c1, 5)).body, before);
});

test('US-10 A1·A2, BR-26, SA-05, PP-13: edit one occurrence keeps series', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const { seriesId, scheduleIds } = await insertSeries({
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
  assert.deepEqual(scheduleIds, [9, 10, 11]);

  const occ = await get(c1, 10);
  assert.equal(occ.status, 200);
  assert.equal(occ.body.seriesId, seriesId);
  assert.equal(occ.body.frequency, 'WEEKLY');

  const res = await put(c1, 10, {
    title: '자료구조 수업',
    categoryId: 2,
    startDate: '2026-12-11',
    endDate: '2026-12-11',
    startTime: '10:00',
    endTime: '11:30',
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.seriesId, seriesId);
  assert.equal(res.body.frequency, 'WEEKLY');
  assert.equal(res.body.startDate, '2026-12-11');
  assert.equal(res.body.endDate, '2026-12-11');
  assert.equal(res.body.startTime, '10:00');
  assert.equal(res.body.endTime, '11:30');

  for (const [id, date] of [
    [9, '2026-12-03'],
    [11, '2026-12-17'],
  ]) {
    const other = (await get(c1, id)).body;
    assert.equal(other.startDate, date, String(id));
    assert.equal(other.endDate, date, String(id));
    assert.equal(other.startTime, '09:00', String(id));
    assert.equal(other.endTime, '10:30', String(id));
    assert.equal(other.seriesId, seriesId, String(id));
  }
  assert.equal(await countOf('recurrence_series'), 1);
});

test("US-17 1·2·5, NFR-07: other user's or missing schedule → same 404", async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const row = async () =>
    (await pool.query('SELECT title, updated_at FROM schedules WHERE id = 8')).rows[0];
  const before = await row();
  assert.equal(before.title, '이직장 일정');

  const body = { ...BASE, title: '바뀜' };
  for (const [name, r] of [
    ['GET /8', get(c1, 8)],
    ['PUT /8', put(c1, 8, body)],
    ['GET /9999', get(c1, 9999)],
    ['GET /2147483647', get(c1, 2147483647)],
    ['PUT /9999', put(c1, 9999, body)],
  ]) {
    const res = await r;
    assert.equal(res.status, 404, name);
    assert.deepEqual(res.body, NOT_FOUND, name);
  }
  assert.deepEqual(await row(), before);
});

test("US-17 E1, BR-18, PP-06: other user's or missing category → 404", async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const before = (await get(c1, 5)).body;
  for (const [name, r] of [
    ['POST cat 4', post(c1, { ...BASE, categoryId: 4 })],
    ['POST cat 9999', post(c1, { ...BASE, categoryId: 9999 })],
    ['PUT /5 cat 4', put(c1, 5, { ...BASE, categoryId: 4 })],
  ]) {
    const res = await r;
    assert.equal(res.status, 404, name);
    assert.deepEqual(res.body, NOT_FOUND, name);
  }
  assert.equal(await countOf('schedules'), 8);
  const after5 = (await get(c1, 5)).body;
  assert.deepEqual(after5, before);
  assert.equal(after5.categoryId, 1);
});

test('swagger ScheduleId: non-integer id → 404, not 500', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  for (const id of ['abc', '1.5', '0', '-1', '01', '2147483648', '99999999999']) {
    for (const [name, r] of [
      [`GET /${id}`, get(c1, id)],
      [`PUT /${id}`, put(c1, id, BASE)],
    ]) {
      const res = await r;
      assert.equal(res.status, 404, name);
      assert.deepEqual(res.body, NOT_FOUND, name);
    }
  }
});

test('NFR-07: schedules without token → 401', async (t) => {
  quiet(t);
  await setup();
  const before = (await pool.query('SELECT * FROM schedules WHERE id = 1')).rows[0];
  for (const [name, r] of [
    ['POST /', api().post('/api/schedules').send(BASE)],
    ['GET /1', api().get('/api/schedules/1')],
    ['PUT /1', api().put('/api/schedules/1').send(BASE)],
    ['GET /abc', api().get('/api/schedules/abc')],
  ]) {
    const res = await r;
    assert.equal(res.status, 401, name);
    assert.deepEqual(res.body, UNAUTHORIZED, name);
  }
  assert.equal(await countOf('schedules'), 8);
  assert.deepEqual((await pool.query('SELECT * FROM schedules WHERE id = 1')).rows[0], before);
});

test('CATEGORY_INVALID, NFR-09: non-integer categoryId → 400 not 404', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  for (const categoryId of ['2', 0, 1.5]) {
    const res = await post(c1, { ...BASE, categoryId });
    assert.equal(res.status, 400, JSON.stringify(categoryId));
    assert.deepEqual(res.body, invalid({ categoryId: '카테고리가 올바르지 않습니다.' }));
  }
  assert.equal(await countOf('schedules'), 8);
});

test('설계 원칙 3.5, NFR-07: schedules SQL has user_id and no SELECT *', () => {
  const src = readFileSync(
    new URL('../../src/modules/schedules/schedules.repository.js', import.meta.url),
    'utf8',
  );
  const sqls = [...src.matchAll(/`((?:SELECT|UPDATE|DELETE)[^`]*)`/g)].map((m) => m[1]);
  assert.ok(sqls.length >= 2);
  for (const sql of sqls) assert.match(sql, /user_id = \$\d/);
  assert.equal(src.includes('SELECT *'), false);
  assert.match(src, /to_char\(s\.start_time, 'HH24:MI'\)/);
});

test('사용자 지시, P-09, NFR-16: schedule events logged without user input', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const { c1 } = await setup();
  const T1 = '비밀제목-로그금지';
  const T2 = '바뀐비밀제목-로그금지';
  const D = '비밀설명-로그금지';
  const created = { title: T1, description: D, categoryId: 2, ...BASE_DATES };
  const edited = { title: T2, description: D, ...BASE_DATES };

  assert.equal((await post(c1, created)).status, 201);
  assert.equal((await post(c1, { ...created, categoryId: 4 })).status, 404);
  assert.equal((await get(c1, 8)).status, 404);
  assert.equal((await put(c1, 9, edited)).status, 200);
  assert.equal((await put(c1, 8, edited)).status, 404);
  assert.equal((await put(c1, 9, { ...edited, categoryId: 4 })).status, 404);
  assert.equal((await post(c1, { title: '', description: D, ...BASE_DATES })).status, 400);
  assert.equal((await get(c1, 9)).status, 200);
  assert.equal((await get(c1, 'abc')).status, 404);

  const token = c1.slice('Bearer '.length);
  const lines = log.mock.calls.map((c) => c.arguments.join(' '));
  for (const line of lines) {
    JSON.parse(line);
    for (const secret of [T1, T2, D, token, 'accessToken', U1.password, U1.email])
      assert.ok(!line.includes(secret), `log leaked: ${line}`);
  }

  const ALLOWED = ['level', 'msg', 'userId', 'scheduleId', 'categoryId', 'reason'];
  const events = lines.map((l) => JSON.parse(l)).filter((o) => o.msg?.startsWith('schedule_'));
  for (const e of events)
    for (const k of Object.keys(e)) assert.ok(ALLOWED.includes(k), `unexpected key ${k}`);
  assert.deepEqual(events, [
    { level: 'info', msg: 'schedule_created', userId: 1, scheduleId: 9, categoryId: 2 },
    {
      level: 'warn',
      msg: 'schedule_create_rejected',
      userId: 1,
      categoryId: 4,
      reason: 'category_not_found',
    },
    {
      level: 'warn',
      msg: 'schedule_get_rejected',
      userId: 1,
      scheduleId: 8,
      reason: 'schedule_not_found',
    },
    { level: 'info', msg: 'schedule_updated', userId: 1, scheduleId: 9, categoryId: 1 },
    {
      level: 'warn',
      msg: 'schedule_update_rejected',
      userId: 1,
      scheduleId: 8,
      reason: 'schedule_not_found',
    },
    {
      level: 'warn',
      msg: 'schedule_update_rejected',
      userId: 1,
      scheduleId: 9,
      categoryId: 4,
      reason: 'category_not_found',
    },
  ]);
});
