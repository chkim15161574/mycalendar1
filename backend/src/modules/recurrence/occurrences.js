import { validationError } from '../../lib/errors.js';

export const MAX_OCCURRENCES = 366; // BR-25

const STEPS = { DAILY: [0, 0, 1], WEEKLY: [0, 0, 7], MONTHLY: [0, 1, 0], YEARLY: [1, 0, 0] };
const parse = (s) => new Date(`${s}T00:00:00Z`);
const fmt = (d) => d.toISOString().slice(0, 10);

// FR-18, BR-23: UTC 순수 날짜 연산, 문자열 입출력(P-05)
export function buildOccurrences({ startDate, endDate, frequency, untilDate }) {
  const [dy, dm, dd] = STEPS[frequency];
  const start = parse(startDate);
  const until = parse(untilDate);
  const lengthMs = parse(endDate) - start;
  const y = start.getUTCFullYear();
  const m = start.getUTCMonth();
  const d = start.getUTCDate();
  const result = [];
  for (let i = 0; ; i++) {
    const date = new Date(0);
    date.setUTCFullYear(y + i * dy, m + i * dm, d + i * dd); // PL-10: 원 시작일 기준 n번째(누적 이동 금지)
    if (date > until) return result;
    if (dd === 0 && date.getUTCDate() !== d) continue; // BR-24: 없는 날짜 건너뜀
    if (result.length === MAX_OCCURRENCES) {
      throw validationError({ 'recurrence.untilDate': '반복 회차는 최대 366개입니다.' });
    }
    result.push({ startDate: fmt(date), endDate: fmt(new Date(date.getTime() + lengthMs)) });
  }
}
