import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getStatus } from '../../src/modules/schedules/status.js';

const NOW = '2026-12-03T10:00';

const allDay = (startDate, endDate = startDate, isCompleted = false) => ({
  startDate,
  endDate,
  startTime: null,
  endTime: null,
  isCompleted,
});
const timed = (startDate, startTime, endDate, endTime) => ({
  startDate,
  endDate,
  startTime,
  endTime,
  isCompleted: false,
});

// docs/3-user-scenario.md 1.4 세트 S
const SET_S = {
  S1: allDay('2026-12-01', '2026-12-05'),
  S2: timed('2026-12-03', '09:00', '2026-12-03', '10:00'),
  S3: allDay('2026-12-02'),
  S4: timed('2026-12-03', '14:00', '2026-12-03', '15:00'),
  S5: allDay('2026-12-04'),
  S6: allDay('2026-11-30', '2026-12-01', true),
  S7: timed('2026-12-07', '13:00', '2026-12-08', '12:00'),
};

const check = (schedule, cases) => {
  for (const [now, expected] of cases) assert.equal(getStatus(schedule, now), expected, now);
};

test('BR-14, 도메인 4장: isCompleted wins over every time position (DONE)', () => {
  assert.equal(getStatus(SET_S.S6, NOW), 'DONE');
  assert.equal(getStatus(allDay('2026-12-04', '2026-12-04', true), NOW), 'DONE');
  assert.equal(getStatus(allDay('2026-12-01', '2026-12-05', true), NOW), 'DONE');
});

test('BR-14, 도메인 4장: all-day schedules at default now', () => {
  assert.equal(getStatus(SET_S.S3, NOW), 'OVERDUE');
  assert.equal(getStatus(SET_S.S1, NOW), 'IN_PROGRESS');
  assert.equal(getStatus(SET_S.S5, NOW), 'NOT_STARTED');
});

test('BR-14, 도메인 4장: all-day in progress through end date, overdue from next day 00:00', () => {
  check(SET_S.S1, [
    ['2026-12-05T23:59', 'IN_PROGRESS'],
    ['2026-12-06T00:00', 'OVERDUE'],
  ]);
});

test('BR-14, 도메인 4장: all-day starts at start date 00:00', () => {
  check(SET_S.S1, [
    ['2026-11-30T23:59', 'NOT_STARTED'],
    ['2026-12-01T00:00', 'IN_PROGRESS'],
  ]);
});

test('BR-14, BR-22: undefined times are treated as all-day', () => {
  const s = { startDate: '2026-12-01', endDate: '2026-12-05', isCompleted: false };
  check(s, [
    ['2026-12-01T00:00', 'IN_PROGRESS'],
    ['2026-12-05T23:59', 'IN_PROGRESS'],
    ['2026-12-06T00:00', 'OVERDUE'],
  ]);
});

test('BR-14, 도메인 4장: timed schedule in progress from start minute through end minute', () => {
  check(SET_S.S2, [
    ['2026-12-03T08:59', 'NOT_STARTED'],
    ['2026-12-03T09:00', 'IN_PROGRESS'],
    ['2026-12-03T10:00', 'IN_PROGRESS'],
    ['2026-12-03T10:01', 'OVERDUE'],
    ['2026-12-04T00:00', 'OVERDUE'],
  ]);
});

test('US-08, 도메인 4장: startAt = endAt is in progress for that one minute only', () => {
  check(timed('2026-12-03', '10:00', '2026-12-03', '10:00'), [
    ['2026-12-03T09:59', 'NOT_STARTED'],
    ['2026-12-03T10:00', 'IN_PROGRESS'],
    ['2026-12-03T10:01', 'OVERDUE'],
  ]);
});

test('BR-14, 도메인 4장: multi-day timed schedule boundaries (S7)', () => {
  check(SET_S.S7, [
    ['2026-12-07T12:59', 'NOT_STARTED'],
    ['2026-12-07T13:00', 'IN_PROGRESS'],
    ['2026-12-08T12:00', 'IN_PROGRESS'],
    ['2026-12-08T12:01', 'OVERDUE'],
  ]);
});

test('US-14: set S1~S7 statuses at now 2026-12-03T10:00 match scenario 1.4', () => {
  assert.deepEqual(
    Object.values(SET_S).map((s) => getStatus(s, NOW)),
    ['IN_PROGRESS', 'IN_PROGRESS', 'OVERDUE', 'NOT_STARTED', 'NOT_STARTED', 'DONE', 'NOT_STARTED'],
  );
});

test('US-14, BR-19: boundary nows change status as expected', () => {
  assert.deepEqual(
    [
      getStatus(SET_S.S2, '2026-12-03T10:01'),
      getStatus(SET_S.S2, '2026-12-03T08:59'),
      getStatus(SET_S.S1, '2026-12-05T23:59'),
      getStatus(SET_S.S1, '2026-12-06T00:00'),
      getStatus(SET_S.S7, '2026-12-07T13:00'),
    ],
    ['OVERDUE', 'NOT_STARTED', 'IN_PROGRESS', 'OVERDUE', 'IN_PROGRESS'],
  );
});

test('P-06, P-05: status.js does not use Date (pure string comparison)', () => {
  const src = readFileSync(
    new URL('../../src/modules/schedules/status.js', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(src, /\bDate\b/);
});
