import { addDays as addDaysFns, format, parseISO } from 'date-fns';

export function formatLocalDate(iso: string): string {
  return format(parseISO(iso), 'yyyy-MM-dd');
}

export function getLocalNow(now: Date = new Date()): string {
  return format(now, "yyyy-MM-dd'T'HH:mm");
}

type Period = {
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
};

// 문자열 연결만 사용한다(P-05: Date 변환 금지).
export function formatPeriod(s: Period): string {
  if (s.startTime === null || s.endTime === null) {
    return s.startDate === s.endDate
      ? `${s.startDate} (종일)`
      : `${s.startDate} ~ ${s.endDate} (종일)`;
  }
  return s.startDate === s.endDate
    ? `${s.startDate} ${s.startTime} ~ ${s.endTime}`
    : `${s.startDate} ${s.startTime} ~ ${s.endDate} ${s.endTime}`;
}

// parseISO는 날짜만 있는 값을 로컬 자정으로 읽어 P-05의 UTC 밀림이 없고, Date는 이 함수 안에서만 거친다.
export function addDays(date: string, n: number): string {
  return format(addDaysFns(parseISO(date), n), 'yyyy-MM-dd');
}
