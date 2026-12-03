// 도메인 정의서 4장, BR-14, BR-19: 'YYYY-MM-DDTHH:mm' 고정폭 문자열 비교만(P-05, P-06)
export function getStatus({ startDate, endDate, startTime, endTime, isCompleted }, now) {
  if (isCompleted) return 'DONE';
  const startAt = `${startDate}T${startTime ?? '00:00'}`;
  const endAt = `${endDate}T${endTime ?? '23:59'}`;
  if (now > endAt) return 'OVERDUE';
  if (now >= startAt) return 'IN_PROGRESS';
  return 'NOT_STARTED';
}
