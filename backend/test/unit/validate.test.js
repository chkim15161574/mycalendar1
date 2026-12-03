import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LENGTH, isDate, isTime, isNow, isNonEmptyString } from '../../src/lib/validate.js';

const NON_STRINGS = [null, undefined, 123, ['2026-12-03']];

test('NFR-09, P-05: isDate rejects impossible or malformed dates', () => {
  for (const v of ['2026-02-30', '2026-13-01', '2027-02-29', '26-12-03', ...NON_STRINGS]) {
    assert.equal(isDate(v), false, String(v));
  }
});

test('NFR-09, P-05: isDate accepts a leap day', () => {
  assert.equal(isDate('2028-02-29'), true);
  assert.equal(isDate('2026-12-03'), true);
});

test('NFR-09, BR-22: isTime rejects malformed times', () => {
  for (const v of ['25:00', '9시', '09:00:00', '9:00', '24:00', ...NON_STRINGS]) {
    assert.equal(isTime(v), false, String(v));
  }
});

test('NFR-09, BR-22: isTime accepts 00:00 and 23:59', () => {
  assert.equal(isTime('00:00'), true);
  assert.equal(isTime('23:59'), true);
});

test('NFR-13, BR-19: isNow rejects malformed now values', () => {
  for (const v of [
    '2026-12-03 10:00',
    '2026-12-03T24:00',
    '2026-02-30T10:00',
    '2026-12-03T10:00T10:00',
    '2026-12-03',
    ...NON_STRINGS,
  ]) {
    assert.equal(isNow(v), false, String(v));
  }
});

test('NFR-13, BR-19: isNow accepts YYYY-MM-DDTHH:mm', () => {
  assert.equal(isNow('2026-12-03T10:00'), true);
});

test('NFR-09, PL-04: isNonEmptyString rejects empty, blank, too long and non-strings', () => {
  for (const v of ['', '   ', 'a'.repeat(101), 123, null, undefined]) {
    assert.equal(isNonEmptyString(v, 100), false, String(v));
  }
});

test('NFR-09, PL-04: isNonEmptyString accepts 1 char and exactly max length', () => {
  assert.equal(isNonEmptyString('a', 100), true);
  assert.equal(isNonEmptyString('a'.repeat(100), 100), true);
});

test('PL-04: MAX_LENGTH values are fixed and frozen', () => {
  assert.deepEqual(
    { ...MAX_LENGTH },
    { title: 100, description: 1000, userName: 50, categoryName: 30, email: 254 },
  );
  assert.equal(Object.isFrozen(MAX_LENGTH), true);
});
