// PL-04: 길이 상한 임시값
export const MAX_LENGTH = Object.freeze({
  title: 100,
  description: 1000,
  userName: 50,
  categoryName: 30,
  email: 254,
});

// NFR-09: 실존 날짜만 (2026-02-30 거부)
export function isDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

// BR-22: HH:mm, 00:00~23:59
export const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

// BR-19: 'YYYY-MM-DDTHH:mm'
export function isNow(v) {
  if (typeof v !== 'string') return false;
  const parts = v.split('T');
  return parts.length === 2 && isDate(parts[0]) && isTime(parts[1]);
}

export const isNonEmptyString = (v, maxLength) =>
  typeof v === 'string' && v.trim() !== '' && v.length <= maxLength;
