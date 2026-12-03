import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildOccurrences, MAX_OCCURRENCES } from '../../src/modules/recurrence/occurrences.js';

const build = (startDate, endDate, frequency, untilDate) =>
  buildOccurrences({ startDate, endDate, frequency, untilDate });
const starts = (list) => list.map((o) => o.startDate);
const same = (...dates) => dates.map((d) => ({ startDate: d, endDate: d }));

const isTooMany = (err) => {
  assert.equal(err.status, 400);
  assert.equal(err.code, 'VALIDATION_FAILED');
  assert.equal(typeof err.fields['recurrence.untilDate'], 'string');
  return true;
};

test('BR-23, BR-24, US-09: weekly from Thursday until 12-31 gives 5 Thursdays', () => {
  const list = build('2026-12-03', '2026-12-03', 'WEEKLY', '2026-12-31');
  assert.deepEqual(
    list,
    same('2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31'),
  );
  for (const o of list) assert.equal(new Date(`${o.startDate}T00:00:00Z`).getUTCDay(), 4);
});

test('BR-24, PL-10: monthly on the 31st skips months without day 31', () => {
  assert.deepEqual(
    build('2027-01-31', '2027-01-31', 'MONTHLY', '2027-06-30'),
    same('2027-01-31', '2027-03-31', '2027-05-31'),
  );
});

test('BR-24: yearly on Feb 29 occurs only in leap years', () => {
  assert.deepEqual(
    build('2028-02-29', '2028-02-29', 'YEARLY', '2032-12-31'),
    same('2028-02-29', '2032-02-29'),
  );
});

test('BR-23: multi-day occurrences keep the original period length', () => {
  assert.deepEqual(build('2026-12-05', '2026-12-06', 'WEEKLY', '2026-12-19'), [
    { startDate: '2026-12-05', endDate: '2026-12-06' },
    { startDate: '2026-12-12', endDate: '2026-12-13' },
    { startDate: '2026-12-19', endDate: '2026-12-20' },
  ]);
});

test('BR-25: exactly 366 daily occurrences are allowed', () => {
  const list = build('2026-12-03', '2026-12-03', 'DAILY', '2027-12-03');
  assert.equal(list.length, 366);
  assert.equal(list[0].startDate, '2026-12-03');
  assert.equal(list.at(-1).startDate, '2027-12-03');
});

test('BR-25, NFR-09: 367 occurrences throw VALIDATION_FAILED on recurrence.untilDate', () => {
  assert.throws(() => build('2026-12-03', '2026-12-03', 'DAILY', '2027-12-04'), isTooMany);
});

test('BR-25, NFR-02: far untilDate throws the same error without running away', () => {
  assert.throws(() => build('2026-12-03', '2026-12-03', 'DAILY', '9999-12-31'), isTooMany);
});

test('BR-23: untilDate equal to startDate gives a single occurrence', () => {
  assert.deepEqual(build('2026-12-03', '2026-12-03', 'DAILY', '2026-12-03'), same('2026-12-03'));
});

test('BR-24, PL-10: monthly from 12-31 crosses the year and skips February', () => {
  assert.deepEqual(starts(build('2026-12-31', '2026-12-31', 'MONTHLY', '2027-03-31')), [
    '2026-12-31',
    '2027-01-31',
    '2027-03-31',
  ]);
});

test('BR-24: monthly on the 29th includes Feb 29 in a leap year', () => {
  assert.deepEqual(starts(build('2028-01-29', '2028-01-29', 'MONTHLY', '2028-03-29')), [
    '2028-01-29',
    '2028-02-29',
    '2028-03-29',
  ]);
});

test('BR-24: monthly on the 29th skips February in a common year', () => {
  assert.deepEqual(starts(build('2027-01-29', '2027-01-29', 'MONTHLY', '2027-03-29')), [
    '2027-01-29',
    '2027-03-29',
  ]);
});

test('BR-24, PL-10: skipped Feb overflow (03-03) is not emitted before untilDate 03-02', () => {
  assert.deepEqual(starts(build('2027-01-31', '2027-01-31', 'MONTHLY', '2027-03-02')), [
    '2027-01-31',
  ]);
});

test('BR-23, BR-24: multi-day monthly occurrences keep length across month ends', () => {
  assert.deepEqual(build('2027-01-31', '2027-02-01', 'MONTHLY', '2027-05-31'), [
    { startDate: '2027-01-31', endDate: '2027-02-01' },
    { startDate: '2027-03-31', endDate: '2027-04-01' },
    { startDate: '2027-05-31', endDate: '2027-06-01' },
  ]);
});

test('BR-23: yearly on a normal date includes untilDate', () => {
  assert.deepEqual(starts(build('2026-03-01', '2026-03-01', 'YEARLY', '2028-03-01')), [
    '2026-03-01',
    '2027-03-01',
    '2028-03-01',
  ]);
});

test('BR-25: MAX_OCCURRENCES is 366', () => {
  assert.equal(MAX_OCCURRENCES, 366);
});
