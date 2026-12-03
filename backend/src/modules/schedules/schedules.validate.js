import { notFoundError, validationError } from '../../lib/errors.js';
import { MAX_LENGTH, isDate, isTime, isNow, isNonEmptyString } from '../../lib/validate.js';

export const FREQUENCIES = Object.freeze(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']); // BR-23
export const STATUSES = Object.freeze(['NOT_STARTED', 'IN_PROGRESS', 'DONE', 'OVERDUE']); // PL-02
const MAX_INT = 2147483647; // PostgreSQL integer 상한(초과 시 22003 → 500 방지)

const DATE_FORMAT = '날짜 형식이 올바르지 않습니다.';
const TIME_FORMAT = '시각 형식이 올바르지 않습니다.';
const CATEGORY_INVALID = '카테고리가 올바르지 않습니다.';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isAbsent = (v) => v === undefined || v === null;

// 필수 날짜: 없음·'' → 필수 오류, 형식 오류 → DATE_FORMAT. 유효하면 true
function checkRequiredDate(fields, key, v, requiredMessage) {
  if (isAbsent(v) || v === '') fields[key] = requiredMessage;
  else if (!isDate(v)) fields[key] = DATE_FORMAT;
  else return true;
  return false;
}

// BR-06, BR-07, BR-08, BR-22, BR-23, BR-26, NFR-09, PL-04: 등록·수정 본문 검증과 정규화
export function validateScheduleBody(body, { allowRecurrence = false } = {}) {
  const b = isObject(body) ? body : {};
  const fields = {};

  const { title } = b;
  if (typeof title === 'string' && title.length > MAX_LENGTH.title) {
    fields.title = `제목은 ${MAX_LENGTH.title}자 이하여야 합니다.`;
  } else if (!isNonEmptyString(title, MAX_LENGTH.title)) {
    fields.title = '제목을 입력하세요.';
  }

  let description = null;
  if (!isAbsent(b.description) && b.description !== '') {
    if (typeof b.description !== 'string' || b.description.length > MAX_LENGTH.description) {
      fields.description = `설명은 ${MAX_LENGTH.description}자 이하의 문자열이어야 합니다.`;
    } else description = b.description;
  }

  const { startDate, endDate } = b;
  const startOk = checkRequiredDate(fields, 'startDate', startDate, '시작일을 입력하세요.');
  const endOk = checkRequiredDate(fields, 'endDate', endDate, '종료일을 입력하세요.');

  // BR-22: 시각은 둘 다 있거나 둘 다 없다
  const startTime = isAbsent(b.startTime) ? null : b.startTime;
  const endTime = isAbsent(b.endTime) ? null : b.endTime;
  if (startTime !== null && !isTime(startTime)) fields.startTime = TIME_FORMAT;
  if (endTime !== null && !isTime(endTime)) fields.endTime = TIME_FORMAT;
  const timesFormatOk = !fields.startTime && !fields.endTime;
  const timesPaired = (startTime === null) === (endTime === null);
  if (timesFormatOk && !timesPaired) {
    fields[startTime === null ? 'startTime' : 'endTime'] = '시작·종료 시각은 둘 다 입력하세요.';
  }

  // BR-07: DB schedules_period_chk와 같은 기준(startAt = endAt 허용)
  if (
    startOk &&
    endOk &&
    timesFormatOk &&
    timesPaired &&
    `${endDate}T${endTime ?? '00:00'}` < `${startDate}T${startTime ?? '00:00'}`
  ) {
    fields.endDate = '종료 시점은 시작 시점보다 같거나 늦어야 합니다.';
  }

  let categoryId = null;
  if (!isAbsent(b.categoryId)) {
    if (Number.isInteger(b.categoryId) && b.categoryId >= 1 && b.categoryId <= MAX_INT) {
      categoryId = b.categoryId;
    } else fields.categoryId = CATEGORY_INVALID;
  }

  let recurrence = null;
  if (!allowRecurrence) {
    // BR-26: 수정에서는 키 자체를 거부(null 포함)
    if (Object.hasOwn(b, 'recurrence')) fields.recurrence = '반복 설정은 변경할 수 없습니다.';
  } else if (!isAbsent(b.recurrence)) {
    const r = b.recurrence;
    if (!isObject(r)) {
      fields.recurrence = '반복 설정이 올바르지 않습니다.';
    } else {
      // BR-23
      if (!FREQUENCIES.includes(r.frequency)) {
        fields['recurrence.frequency'] = '반복 주기가 올바르지 않습니다.';
      }
      const untilOk = checkRequiredDate(
        fields,
        'recurrence.untilDate',
        r.untilDate,
        '반복 종료일을 입력하세요.',
      );
      if (untilOk && startOk && r.untilDate < startDate) {
        fields['recurrence.untilDate'] = '반복 종료일은 시작일보다 같거나 늦어야 합니다.';
      }
      recurrence = { frequency: r.frequency, untilDate: r.untilDate };
    }
  }

  if (Object.keys(fields).length > 0) throw validationError(fields);
  return { title, description, startDate, endDate, startTime, endTime, categoryId, recurrence };
}

// PP-01, NFR-03, NFR-13, BR-19, BR-20: 목록 조회 쿼리 검증(값은 문자열, 반복 키 배열은 형식 오류)
export function validateListQuery(query) {
  const q = isObject(query) ? query : {};
  const fields = {};

  const { now, status, from, to } = q;
  if (now !== undefined && !isNow(now)) fields.now = '현재 시각 형식이 올바르지 않습니다.';
  if (status !== undefined && !STATUSES.includes(status)) {
    fields.status = '상태 값이 올바르지 않습니다.';
  }
  if (status !== undefined && now === undefined) {
    fields.now = '상태 필터를 쓰려면 현재 시각이 필요합니다.';
  }

  if (from !== undefined && !isDate(from)) fields.from = DATE_FORMAT;
  if (to !== undefined && !isDate(to)) fields.to = DATE_FORMAT;
  if ((from === undefined) !== (to === undefined)) {
    fields[from === undefined ? 'from' : 'to'] = '시작일과 종료일은 함께 지정하세요.';
  } else if (from !== undefined && !fields.from && !fields.to && from > to) {
    fields.to = '종료일은 시작일보다 같거나 늦어야 합니다.';
  }

  let categoryId = null;
  if (q.categoryId !== undefined) {
    const v = q.categoryId;
    if (typeof v === 'string' && /^[1-9]\d*$/.test(v) && Number(v) <= MAX_INT) {
      categoryId = Number(v);
    } else fields.categoryId = CATEGORY_INVALID;
  }

  if (Object.keys(fields).length > 0) throw validationError(fields);
  return {
    now: now ?? null,
    from: from ?? null,
    to: to ?? null,
    categoryId,
    status: status ?? null,
  };
}

// swagger ScheduleId, NFR-07: 정수가 아니거나 integer 범위 밖이면 없는 일정과 같은 404(22P02·22003 → 500 방지)
export function parseId(raw) {
  if (typeof raw === 'string' && /^[1-9]\d*$/.test(raw) && Number(raw) <= MAX_INT)
    return Number(raw);
  throw notFoundError();
}

// FR-11, BR-14: 완료 여부는 boolean만
export function validateCompletionBody(body) {
  if (isObject(body) && typeof body.isCompleted === 'boolean') return body.isCompleted;
  throw validationError({ isCompleted: '완료 여부는 true 또는 false여야 합니다.' });
}
