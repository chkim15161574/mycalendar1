import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateScheduleBody,
  validateListQuery,
  FREQUENCIES,
  STATUSES,
} from '../../src/modules/schedules/schedules.validate.js';

// AppError 400 VALIDATION_FAILED를 확인하고 fields를 돌려준다
function fieldsOf(fn) {
  try {
    fn();
  } catch (err) {
    assert.equal(err.status, 400);
    assert.equal(err.code, 'VALIDATION_FAILED');
    return err.fields;
  }
  assert.fail('expected validationError');
}
const keys = (f) => Object.keys(f).sort();
const ALL_DAY = { title: '기말 프로젝트', startDate: '2026-12-01', endDate: '2026-12-05' };
const TIMED = {
  title: '팀 회의',
  startDate: '2026-12-03',
  endDate: '2026-12-03',
  startTime: '09:00',
  endTime: '10:00',
};
const REC = { frequency: 'WEEKLY', untilDate: '2026-12-31' };
const create = (b) => validateScheduleBody(b, { allowRecurrence: true });
const update = (b) => validateScheduleBody(b, { allowRecurrence: false });

const ALL_DAY_RESULT = {
  title: '기말 프로젝트',
  description: null,
  startDate: '2026-12-01',
  endDate: '2026-12-05',
  startTime: null,
  endTime: null,
  categoryId: null,
  recurrence: null,
};
const PERIOD = { endDate: '종료 시점은 시작 시점보다 같거나 늦어야 합니다.' };
const TIME_FORMAT = '시각 형식이 올바르지 않습니다.';
const DATE_FORMAT = '날짜 형식이 올바르지 않습니다.';
const TIME_PAIR = '시작·종료 시각은 둘 다 입력하세요.';
const CATEGORY = { categoryId: '카테고리가 올바르지 않습니다.' };
const NOW_FORMAT = { now: '현재 시각 형식이 올바르지 않습니다.' };
const NOW_REQUIRED = '상태 필터를 쓰려면 현재 시각이 필요합니다.';
const STATUS_INVALID = '상태 값이 올바르지 않습니다.';
const RANGE_PAIR = '시작일과 종료일은 함께 지정하세요.';

// 각 입력이 같은 fields로 거부되는지
function rejectsAll(inputs, fn, expected) {
  for (const input of inputs) {
    assert.deepEqual(
      fieldsOf(() => fn(input)),
      expected,
      JSON.stringify(input) ?? 'undefined',
    );
  }
}

// ---- validateScheduleBody: 통과 ----

test('US-07 1단계: all-day schedule is normalized', () => {
  assert.deepEqual(create(ALL_DAY), ALL_DAY_RESULT);
});

test('US-08 2단계: timed schedule with description and categoryId', () => {
  assert.deepEqual(create({ ...TIMED, description: '주간 회의', categoryId: 2 }), {
    title: '팀 회의',
    description: '주간 회의',
    startDate: '2026-12-03',
    endDate: '2026-12-03',
    startTime: '09:00',
    endTime: '10:00',
    categoryId: 2,
    recurrence: null,
  });
});

test('US-08 4단계, BR-07: startAt equal to endAt is allowed', () => {
  const r = create({ ...TIMED, startTime: '10:00', endTime: '10:00' });
  assert.equal(r.startTime, '10:00');
  assert.equal(r.endTime, '10:00');
});

test('US-08 3단계: multi-day timed schedule', () => {
  const r = create({
    title: '워크숍',
    startDate: '2026-12-07',
    endDate: '2026-12-08',
    startTime: '13:00',
    endTime: '12:00',
  });
  assert.equal(r.startTime, '13:00');
  assert.equal(r.endDate, '2026-12-08');
});

test('BR-08, US-07 4단계: past dates are allowed', () => {
  assert.equal(
    create({ title: '보고서 제출', startDate: '2026-12-02', endDate: '2026-12-02' }).startDate,
    '2026-12-02',
  );
  assert.equal(
    create({ title: '옛 일정', startDate: '2020-01-01', endDate: '2020-01-01' }).startDate,
    '2020-01-01',
  );
});

test('BR-07: all-day on the same day is allowed', () => {
  const r = create({ title: '독서 모임', startDate: '2026-12-04', endDate: '2026-12-04' });
  assert.equal(r.endDate, '2026-12-04');
});

test('BR-22: time bounds 00:00 and 23:59 are allowed', () => {
  const r = create({ ...TIMED, startTime: '00:00', endTime: '23:59' });
  assert.equal(r.startTime, '00:00');
  assert.equal(r.endTime, '23:59');
});

test('BR-06: description is optional, empty becomes null, 1000 chars kept', () => {
  assert.equal(create(ALL_DAY).description, null);
  assert.equal(create({ ...ALL_DAY, description: null }).description, null);
  assert.equal(create({ ...ALL_DAY, description: '' }).description, null);
  const long = 'a'.repeat(1000);
  assert.equal(create({ ...ALL_DAY, description: long }).description, long);
});

test('PL-04: title of 100 chars is allowed', () => {
  const title = 'a'.repeat(100);
  assert.equal(create({ ...ALL_DAY, title }).title, title);
});

test('BR-09: categoryId null and integer max are allowed', () => {
  assert.equal(create({ ...ALL_DAY, categoryId: null }).categoryId, null);
  assert.equal(create({ ...ALL_DAY, categoryId: 2147483647 }).categoryId, 2147483647);
});

test('NFR-07: unknown keys (userId, id, isCompleted) are dropped', () => {
  assert.deepEqual(create({ ...ALL_DAY, userId: 99, id: 5, isCompleted: true }), ALL_DAY_RESULT);
});

test('US-09 기본: recurrence is normalized to frequency and untilDate', () => {
  const r = create({
    ...TIMED,
    endTime: '10:30',
    title: '자료구조 수업',
    categoryId: 2,
    recurrence: { ...REC, extra: 1 },
  });
  assert.deepEqual(r.recurrence, { frequency: 'WEEKLY', untilDate: '2026-12-31' });
});

test('BR-23: untilDate equal to startDate is allowed', () => {
  const r = create({ ...TIMED, recurrence: { frequency: 'DAILY', untilDate: '2026-12-03' } });
  assert.deepEqual(r.recurrence, { frequency: 'DAILY', untilDate: '2026-12-03' });
});

test('BR-23: all four frequencies are allowed', () => {
  assert.deepEqual(FREQUENCIES, ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']);
  for (const frequency of FREQUENCIES) {
    assert.equal(
      create({ ...TIMED, recurrence: { ...REC, frequency } }).recurrence.frequency,
      frequency,
    );
  }
});

test('US-09: recurrence null on create means a single schedule', () => {
  assert.equal(create({ ...ALL_DAY, recurrence: null }).recurrence, null);
});

test('BR-26: update without recurrence key passes', () => {
  assert.deepEqual(update(ALL_DAY), ALL_DAY_RESULT);
});

// ---- validateScheduleBody: 거부 ----

test('US-07 E1, BR-06: empty title is rejected', () => {
  rejectsAll(
    [
      { startDate: ALL_DAY.startDate, endDate: ALL_DAY.endDate },
      { ...ALL_DAY, title: '' },
      { ...ALL_DAY, title: '   ' },
      { ...ALL_DAY, title: 123 },
    ],
    create,
    { title: '제목을 입력하세요.' },
  );
});

test('PL-04: title of 101 chars is rejected', () => {
  rejectsAll([{ ...ALL_DAY, title: 'a'.repeat(101) }], create, {
    title: '제목은 100자 이하여야 합니다.',
  });
});

test('US-07 E2, BR-06: missing startDate is rejected', () => {
  rejectsAll(
    [
      { title: 't', endDate: '2026-12-05' },
      { ...ALL_DAY, startDate: '' },
      { ...ALL_DAY, startDate: null },
    ],
    create,
    { startDate: '시작일을 입력하세요.' },
  );
});

test('US-07 E2: missing endDate is rejected', () => {
  rejectsAll([{ title: 't', startDate: '2026-12-01' }], create, {
    endDate: '종료일을 입력하세요.',
  });
});

test('US-07 E2: both dates missing (BR-07 not checked)', () => {
  assert.deepEqual(
    fieldsOf(() => create({ title: 't' })),
    {
      startDate: '시작일을 입력하세요.',
      endDate: '종료일을 입력하세요.',
    },
  );
});

test('US-07 E3, BR-07: all-day end before start is rejected', () => {
  rejectsAll([{ ...ALL_DAY, startDate: '2026-12-05', endDate: '2026-12-01' }], create, PERIOD);
});

test('US-08 E2, BR-07: same day 15:00 to 14:00 is rejected', () => {
  rejectsAll([{ ...TIMED, startTime: '15:00', endTime: '14:00' }], create, PERIOD);
});

test('US-08 E3, BR-07: end on previous day is rejected', () => {
  rejectsAll(
    [
      {
        ...TIMED,
        startDate: '2026-12-03',
        endDate: '2026-12-02',
        startTime: '09:00',
        endTime: '18:00',
      },
    ],
    create,
    PERIOD,
  );
});

test('BR-07 경계: 10:00 to 09:59 is rejected', () => {
  rejectsAll([{ ...TIMED, startTime: '10:00', endTime: '09:59' }], create, PERIOD);
});

test('US-08 E1, BR-22: only start time is rejected on endTime', () => {
  rejectsAll(
    [
      { ...TIMED, endTime: undefined },
      { ...TIMED, endTime: null },
    ],
    create,
    {
      endTime: TIME_PAIR,
    },
  );
});

test('US-08 E1, BR-22: only end time is rejected on startTime', () => {
  rejectsAll([{ ...TIMED, startTime: undefined }], create, { startTime: TIME_PAIR });
});

test('US-08 E4, NFR-09: startTime 25:00 is a format error only', () => {
  rejectsAll([{ ...TIMED, startTime: '25:00' }], create, { startTime: TIME_FORMAT });
});

test('US-08 E4, NFR-09: endTime 9시 is a format error', () => {
  rejectsAll([{ ...TIMED, endTime: '9시' }], create, { endTime: TIME_FORMAT });
});

test('NFR-09: time format variants are rejected', () => {
  rejectsAll(
    ['09:00:00', '9:00', ''].map((startTime) => ({ ...TIMED, startTime })),
    create,
    { startTime: TIME_FORMAT },
  );
});

test('NFR-09: date format variants are rejected', () => {
  rejectsAll(
    ['2026-02-30', '2026-12-3', '2026/12/01'].map((startDate) => ({ ...ALL_DAY, startDate })),
    create,
    { startDate: DATE_FORMAT },
  );
});

test('PL-04: description over 1000 chars or non-string is rejected', () => {
  rejectsAll(
    ['a'.repeat(1001), 123].map((description) => ({ ...ALL_DAY, description })),
    create,
    { description: '설명은 1000자 이하의 문자열이어야 합니다.' },
  );
});

test('NFR-09: invalid categoryId is rejected', () => {
  rejectsAll(
    [0, -1, 1.5, '2', 2147483648, true].map((categoryId) => ({ ...ALL_DAY, categoryId })),
    create,
    CATEGORY,
  );
});

test('NFR-09: missing or non-object body is treated as empty', () => {
  for (const body of [undefined, null, [], 'x']) {
    assert.deepEqual(keys(fieldsOf(() => create(body))), ['endDate', 'startDate', 'title']);
  }
});

test('NFR-09: all errors are collected', () => {
  const f = fieldsOf(() =>
    create({ title: '', startDate: 'x', endDate: '2026-12-01', startTime: '09:00' }),
  );
  assert.deepEqual(keys(f), ['endTime', 'startDate', 'title']);
});

test('US-09 E1, BR-23: missing untilDate is rejected', () => {
  rejectsAll(
    [
      { frequency: 'WEEKLY' },
      { frequency: 'WEEKLY', untilDate: null },
      { frequency: 'WEEKLY', untilDate: '' },
    ].map((recurrence) => ({ ...TIMED, recurrence })),
    create,
    { 'recurrence.untilDate': '반복 종료일을 입력하세요.' },
  );
});

test('US-09 E2, BR-23: untilDate before startDate is rejected', () => {
  rejectsAll([{ ...TIMED, recurrence: { ...REC, untilDate: '2026-12-02' } }], create, {
    'recurrence.untilDate': '반복 종료일은 시작일보다 같거나 늦어야 합니다.',
  });
});

test('NFR-09: untilDate format is checked', () => {
  rejectsAll([{ ...TIMED, recurrence: { ...REC, untilDate: '2026-13-01' } }], create, {
    'recurrence.untilDate': DATE_FORMAT,
  });
});

test('US-09 E4, BR-23: unsupported frequency is rejected', () => {
  rejectsAll(
    [
      { ...REC, frequency: 'HOURLY' },
      { ...REC, frequency: 'weekly' },
      { untilDate: REC.untilDate },
    ].map((recurrence) => ({ ...TIMED, recurrence })),
    create,
    { 'recurrence.frequency': '반복 주기가 올바르지 않습니다.' },
  );
});

test('BR-23: recurrence that is not an object is rejected', () => {
  rejectsAll(
    ['WEEKLY', [], 1].map((recurrence) => ({ ...TIMED, recurrence })),
    create,
    { recurrence: '반복 설정이 올바르지 않습니다.' },
  );
});

test('BR-23: untilDate is not compared when startDate is invalid', () => {
  const f = fieldsOf(() =>
    create({ ...TIMED, startDate: 'bad', recurrence: { ...REC, untilDate: '2026-12-01' } }),
  );
  assert.deepEqual(keys(f), ['startDate']);
});

test('BR-26: recurrence key on update is rejected even when null', () => {
  rejectsAll(
    [
      { ...ALL_DAY, recurrence: REC },
      { ...ALL_DAY, recurrence: null },
    ],
    update,
    { recurrence: '반복 설정은 변경할 수 없습니다.' },
  );
});

test('BR-26: omitted options behave like update', () => {
  rejectsAll([{ ...ALL_DAY, recurrence: REC }], (b) => validateScheduleBody(b), {
    recurrence: '반복 설정은 변경할 수 없습니다.',
  });
});

// ---- validateListQuery ----

const EMPTY_QUERY = { now: null, from: null, to: null, categoryId: null, status: null };
const VALID_NOW = '2026-12-03T10:00';

test('BR-20: no filters returns all nulls', () => {
  assert.deepEqual(validateListQuery({}), EMPTY_QUERY);
  assert.deepEqual(validateListQuery(undefined), EMPTY_QUERY);
});

test('BR-20, NFR-13: all filters are normalized', () => {
  const q = {
    now: VALID_NOW,
    from: '2026-12-01',
    to: '2026-12-07',
    categoryId: '3',
    status: 'IN_PROGRESS',
  };
  assert.deepEqual(validateListQuery(q), { ...q, categoryId: 3 });
});

test('PP-01: status without now is rejected', () => {
  assert.deepEqual(
    fieldsOf(() => validateListQuery({ status: 'IN_PROGRESS' })),
    { now: NOW_REQUIRED },
  );
});

test('PP-01: invalid status without now reports both', () => {
  assert.deepEqual(
    fieldsOf(() => validateListQuery({ status: 'DELAYED' })),
    {
      now: NOW_REQUIRED,
      status: STATUS_INVALID,
    },
  );
});

test('BR-19, NFR-09: now format is checked', () => {
  rejectsAll(
    [
      '2026-12-03 10:00',
      '2026-12-03T25:00',
      '2026-12-03',
      '2026-12-03T10:00:00',
      '2026-12-03T10:00Z',
      '',
    ].map((now) => ({ now })),
    validateListQuery,
    NOW_FORMAT,
  );
});

test('PP-01: status with malformed now reports only the format error', () => {
  rejectsAll([{ status: 'DONE', now: '2026-12-03 10:00' }], validateListQuery, NOW_FORMAT);
});

test('PL-02: status values are case-sensitive and limited to four', () => {
  assert.deepEqual(STATUSES, ['NOT_STARTED', 'IN_PROGRESS', 'DONE', 'OVERDUE']);
  rejectsAll(
    ['in_progress', 'DELAYED'].map((status) => ({ now: VALID_NOW, status })),
    validateListQuery,
    { status: STATUS_INVALID },
  );
  for (const status of STATUSES) {
    assert.equal(validateListQuery({ now: VALID_NOW, status }).status, status);
  }
});

test('BR-19: now alone passes', () => {
  assert.deepEqual(validateListQuery({ now: VALID_NOW }), { ...EMPTY_QUERY, now: VALID_NOW });
});

test('NFR-03: from without to is rejected on to', () => {
  rejectsAll([{ from: '2026-12-01' }], validateListQuery, { to: RANGE_PAIR });
});

test('NFR-03: to without from is rejected on from', () => {
  rejectsAll([{ to: '2026-12-07' }], validateListQuery, { from: RANGE_PAIR });
});

test('US-15: from equal to to is allowed', () => {
  const r = validateListQuery({ from: '2026-12-01', to: '2026-12-01' });
  assert.equal(r.from, '2026-12-01');
  assert.equal(r.to, '2026-12-01');
});

test('NFR-03: from after to is rejected on to', () => {
  rejectsAll([{ from: '2026-12-07', to: '2026-12-01' }], validateListQuery, {
    to: '종료일은 시작일보다 같거나 늦어야 합니다.',
  });
});

test('NFR-09: from date format is checked', () => {
  rejectsAll([{ from: '2026-02-30', to: '2026-12-07' }], validateListQuery, {
    from: DATE_FORMAT,
  });
});

test('NFR-09: repeated query key (array) is a format error', () => {
  rejectsAll([{ from: ['2026-12-01', '2026-12-02'], to: '2026-12-07' }], validateListQuery, {
    from: DATE_FORMAT,
  });
});

test('NFR-09: categoryId query must be a positive integer string within int range', () => {
  rejectsAll(
    ['abc', '0', '-1', '1.5', '01', '', '2147483648'].map((categoryId) => ({ categoryId })),
    validateListQuery,
    CATEGORY,
  );
  assert.equal(validateListQuery({ categoryId: '2147483647' }).categoryId, 2147483647);
});

test('NFR-09: list query errors are all collected', () => {
  const f = fieldsOf(() => validateListQuery({ now: 'x', from: '2026-12-01', categoryId: 'a' }));
  assert.deepEqual(keys(f), ['categoryId', 'now', 'to']);
});
