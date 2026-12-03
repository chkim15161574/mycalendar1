import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { api, pool, resetDb, seedSetS, loginAs, NOW, U1 } from '../helpers.js';

beforeEach(resetDb);
after(async () => {
  await resetDb();
  await pool.end();
});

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
const list = (c, query) => api().get('/api/schedules').query(query).set('Authorization', c);

// 시리즈 회차 행(날짜순). unnest INSERT의 RETURNING 순서는 보장되지 않으므로 id-날짜 대응을 가정하지 않는다
const occurrencesOf = async (seriesId) =>
  (
    await pool.query(
      `SELECT id, user_id AS "userId", category_id AS "categoryId", title, description,
              start_date::text AS "startDate", end_date::text AS "endDate",
              to_char(start_time, 'HH24:MI') AS "startTime", to_char(end_time, 'HH24:MI') AS "endTime",
              is_completed AS "isCompleted"
         FROM schedules WHERE series_id = $1 ORDER BY start_date`,
      [seriesId],
    )
  ).rows;
const sorted = (ids) => [...ids].sort((a, b) => a - b);

// US-09 기본 흐름
const LECTURE = Object.freeze({
  title: '자료구조 수업',
  categoryId: 2,
  startDate: '2026-12-03',
  endDate: '2026-12-03',
  startTime: '09:00',
  endTime: '10:30',
  recurrence: { frequency: 'WEEKLY', untilDate: '2026-12-31' },
});
const LECTURE_DATES = ['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31'];
const withRec = (recurrence, over = {}) => ({ ...LECTURE, ...over, recurrence });
const TOO_MANY = withRec(
  { frequency: 'DAILY', untilDate: '2027-12-04' },
  { startTime: null, endTime: null },
);

test('US-09, BR-23, BR-24, FR-18, NFR-12: weekly series creates 5 occurrences in one series', async (t) => {
  quiet(t);
  const { c1 } = await setup();

  const res = await post(c1, LECTURE);
  assert.equal(res.status, 201);
  const { scheduleIds, ...rest } = res.body;
  assert.deepEqual(rest, {
    seriesId: 1,
    frequency: 'WEEKLY',
    untilDate: '2026-12-31',
    occurrenceCount: 5,
  });
  assert.deepEqual(sorted(scheduleIds), [9, 10, 11, 12, 13]);

  assert.deepEqual(
    (
      await pool.query(
        'SELECT id, user_id, frequency, until_date::text AS u FROM recurrence_series',
      )
    ).rows,
    [{ id: 1, user_id: 1, frequency: 'WEEKLY', u: '2026-12-31' }],
  );
  const occ = await occurrencesOf(1);
  assert.deepEqual(sorted(occ.map((o) => o.id)), [9, 10, 11, 12, 13]);
  assert.deepEqual(
    occ,
    LECTURE_DATES.map((d, i) => ({
      id: occ[i].id,
      userId: 1,
      categoryId: 2,
      title: '자료구조 수업',
      description: null,
      startDate: d,
      endDate: d,
      startTime: '09:00',
      endTime: '10:30',
      isCompleted: false,
    })),
  );
  assert.equal(await countOf('schedules'), 13);

  const first = await get(c1, occ[0].id);
  assert.equal(first.status, 200);
  assert.equal(first.body.seriesId, 1);
  assert.equal(first.body.frequency, 'WEEKLY');

  // US-09 2단계: 12-03 회차는 진행중, 나머지는 시작 전
  const l = await list(c1, { now: NOW, from: '2026-12-03', to: '2026-12-31', categoryId: '2' });
  assert.equal(l.status, 200);
  const series = l.body.filter((s) => s.seriesId === 1);
  assert.deepEqual(
    series.map((s) => [s.startDate, s.status, s.frequency]),
    LECTURE_DATES.map((d, i) => [d, i === 0 ? 'IN_PROGRESS' : 'NOT_STARTED', 'WEEKLY']),
  );
});

test('US-09 A1~A4, BR-24, BR-25: occurrence counts stored in DB', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const allDay = { startTime: undefined, endTime: undefined, categoryId: undefined };
  const cases = [
    [
      'A1',
      withRec(
        { frequency: 'MONTHLY', untilDate: '2027-06-30' },
        { ...allDay, title: '카드 대금 확인', startDate: '2027-01-31', endDate: '2027-01-31' },
      ),
      [
        ['2027-01-31', '2027-01-31'],
        ['2027-03-31', '2027-03-31'],
        ['2027-05-31', '2027-05-31'],
      ],
    ],
    [
      'A2',
      withRec(
        { frequency: 'YEARLY', untilDate: '2032-12-31' },
        { ...allDay, startDate: '2028-02-29', endDate: '2028-02-29' },
      ),
      [
        ['2028-02-29', '2028-02-29'],
        ['2032-02-29', '2032-02-29'],
      ],
    ],
    [
      'A3',
      withRec(
        { frequency: 'WEEKLY', untilDate: '2026-12-19' },
        { ...allDay, startDate: '2026-12-05', endDate: '2026-12-06' },
      ),
      [
        ['2026-12-05', '2026-12-06'],
        ['2026-12-12', '2026-12-13'],
        ['2026-12-19', '2026-12-20'],
      ],
    ],
  ];
  let total = 8;
  for (const [name, body, dates] of cases) {
    const res = await post(c1, body);
    assert.equal(res.status, 201, name);
    assert.equal(res.body.occurrenceCount, dates.length, name);
    assert.equal(res.body.scheduleIds.length, dates.length, name);
    const occ = await occurrencesOf(res.body.seriesId);
    assert.deepEqual(
      occ.map((o) => [o.startDate, o.endDate]),
      dates,
      name,
    );
    assert.ok(
      occ.every((o) => o.categoryId === 1 && o.startTime === null),
      `${name} default category, all-day`,
    );
    total += dates.length;
  }

  // A4: 366개 허용(경계)
  const a4 = await post(
    c1,
    withRec({ frequency: 'DAILY', untilDate: '2027-12-03' }, { startTime: null, endTime: null }),
  );
  assert.equal(a4.status, 201);
  assert.equal(a4.body.occurrenceCount, 366);
  assert.equal(new Set(a4.body.scheduleIds).size, 366);
  const occ = await occurrencesOf(a4.body.seriesId);
  assert.equal(occ.length, 366);
  assert.equal(occ[0].startDate, '2026-12-03');
  assert.equal(occ[365].startDate, '2027-12-03');
  total += 366;

  assert.equal(await countOf('recurrence_series'), 4);
  assert.equal(await countOf('schedules'), total);
});

test('US-09 E1~E4, BR-23, BR-25, NFR-09: invalid recurrence → 400, no series or schedules', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const UNTIL_REQUIRED = '반복 종료일을 입력하세요.';
  for (const [name, body, fields] of [
    ['E1', withRec({ frequency: 'WEEKLY' }), { 'recurrence.untilDate': UNTIL_REQUIRED }],
    [
      'E1 빈 값',
      withRec({ frequency: 'WEEKLY', untilDate: '' }),
      { 'recurrence.untilDate': UNTIL_REQUIRED },
    ],
    [
      'E2',
      withRec({ frequency: 'WEEKLY', untilDate: '2026-12-02' }),
      { 'recurrence.untilDate': '반복 종료일은 시작일보다 같거나 늦어야 합니다.' },
    ],
    ['E3', TOO_MANY, { 'recurrence.untilDate': '반복 회차는 최대 366개입니다.' }],
    [
      'E4',
      withRec({ frequency: 'HOURLY', untilDate: '2026-12-31' }),
      { 'recurrence.frequency': '반복 주기가 올바르지 않습니다.' },
    ],
  ]) {
    const res = await post(c1, body);
    assert.equal(res.status, 400, name);
    assert.deepEqual(res.body, invalid(fields), name);
  }
  assert.equal(await countOf('recurrence_series'), 0);
  assert.equal(await countOf('schedules'), 8);
});

test('PL-02, BR-23: recurrence null → single schedule, non-object → 400', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  const single = await post(c1, withRec(null));
  assert.equal(single.status, 201);
  assert.equal(single.body.id, 9);
  assert.equal(single.body.seriesId, null);
  assert.equal(single.body.frequency, null);

  for (const recurrence of ['x', ['WEEKLY']]) {
    const res = await post(c1, withRec(recurrence));
    assert.equal(res.status, 400, JSON.stringify(recurrence));
    assert.deepEqual(res.body, invalid({ recurrence: '반복 설정이 올바르지 않습니다.' }));
  }
  assert.equal(await countOf('recurrence_series'), 0);
  assert.equal(await countOf('schedules'), 9);
});

test("US-17 E1, BR-18: recurring create with other user's or missing category → 404", async (t) => {
  quiet(t);
  const { c1 } = await setup();
  for (const [name, body] of [
    ['cat 4', { ...LECTURE, categoryId: 4 }],
    ['cat 9999', { ...LECTURE, categoryId: 9999 }],
    ['cat 4 + 367회', { ...TOO_MANY, categoryId: 4 }], // 카테고리 확인이 회차 계산보다 먼저
  ]) {
    const res = await post(c1, body);
    assert.equal(res.status, 404, name);
    assert.deepEqual(res.body, NOT_FOUND, name);
  }
  assert.equal(await countOf('recurrence_series'), 0);
  assert.equal(await countOf('schedules'), 8);
});

test('US-10 A1·A2, BR-26, SA-05: edit one created occurrence keeps series', async (t) => {
  quiet(t);
  const { c1 } = await setup();
  assert.equal((await post(c1, LECTURE)).status, 201);
  const before = await occurrencesOf(1);
  const target = before[1].id; // 12-10 회차
  const edit = { ...LECTURE, startDate: '2026-12-10', endDate: '2026-12-10' };
  delete edit.recurrence;

  const a1 = await put(c1, target, { ...edit, startTime: '10:00', endTime: '11:30' });
  assert.equal(a1.status, 200);
  assert.equal(a1.body.seriesId, 1);
  assert.equal(a1.body.frequency, 'WEEKLY');
  assert.equal(a1.body.startTime, '10:00');
  assert.equal(a1.body.endTime, '11:30');

  const a2 = await put(c1, target, {
    ...edit,
    startDate: '2026-12-11',
    endDate: '2026-12-11',
    startTime: '10:00',
    endTime: '11:30',
  });
  assert.equal(a2.status, 200);
  assert.equal(a2.body.seriesId, 1);
  assert.equal(a2.body.startDate, '2026-12-11');

  const after = await occurrencesOf(1);
  assert.equal(after.length, 5);
  const others = (rows) => rows.filter((o) => o.id !== target);
  assert.deepEqual(others(after), others(before));
  for (const o of others(after)) {
    assert.equal(o.startTime, '09:00');
    assert.equal(o.endTime, '10:30');
  }
  assert.equal(await countOf('recurrence_series'), 1);
});

test('NFR-06, NFR-12, 설계 원칙 3.5: occurrence INSERT is one statement, series SQL scoped by user', () => {
  const read = (p) => readFileSync(new URL(`../../src/modules/${p}`, import.meta.url), 'utf8');
  assert.match(
    read('schedules/schedules.repository.js'),
    /FROM unnest\(\$8::date\[\], \$9::date\[\]\)/,
  );

  const src = read('recurrence/series.repository.js');
  const sqls = [...src.matchAll(/`((?:SELECT|UPDATE|DELETE)[^`]*)`/g)].map((m) => m[1]);
  assert.ok(sqls.length >= 2);
  for (const sql of sqls) assert.match(sql, /user_id = \$\d/);
  assert.equal(src.includes('SELECT *'), false);
});

test('사용자 지시, P-09, NFR-16: recurrence events logged without user input', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const { c1 } = await setup();
  const T = '비밀반복제목-로그금지';

  assert.equal((await post(c1, { ...LECTURE, title: T })).status, 201);
  assert.equal((await post(c1, { ...TOO_MANY, title: T })).status, 400);
  assert.equal((await post(c1, { ...LECTURE, title: T, categoryId: 4 })).status, 404);

  const lines = log.mock.calls.map((c) => c.arguments.join(' '));
  for (const line of lines) assert.ok(!line.includes(T), `log leaked: ${line}`);

  const ALLOWED = ['level', 'msg', 'userId', 'scheduleId', 'categoryId', 'seriesId', 'reason'];
  const events = lines.map((l) => JSON.parse(l)).filter((o) => o.msg?.startsWith('schedule_'));
  for (const e of events)
    for (const k of Object.keys(e)) assert.ok(ALLOWED.includes(k), `unexpected key ${k}`);
  assert.deepEqual(events, [
    { level: 'info', msg: 'schedule_series_created', userId: 1, seriesId: 1, categoryId: 2 },
    {
      level: 'warn',
      msg: 'schedule_create_rejected',
      userId: 1,
      categoryId: 2,
      reason: 'too_many_occurrences',
    },
    {
      level: 'warn',
      msg: 'schedule_create_rejected',
      userId: 1,
      categoryId: 4,
      reason: 'category_not_found',
    },
  ]);
});
