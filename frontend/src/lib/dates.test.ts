import { describe, expect, it } from 'vitest';
import { addDays, formatLocalDate, formatPeriod, getLocalNow } from './dates';

describe('formatLocalDate (FE-13 SC-06 가입일)', () => {
  it('ISO 시각을 로컬 yyyy-MM-dd 로 표기한다', () => {
    expect(formatLocalDate('2026-12-02T12:00:00.000Z')).toBe('2026-12-02');
  });
});

describe('addDays (FE-12, P-05 날짜 문자열 연산)', () => {
  it('연말을 넘겨 다음 해로 이동한다', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('음수는 이전 날짜로 이동한다 (월 경계)', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('윤년 2월 29일을 지원한다', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
});

describe('getLocalNow (NFR-13: 브라우저 로컬 시각, 설계 원칙 2.2)', () => {
  it('로컬 시각을 yyyy-MM-ddTHH:mm 으로 반환한다', () => {
    expect(getLocalNow(new Date(2026, 11, 3, 9, 5))).toBe('2026-12-03T09:05');
  });

  it('자정은 00:00 으로 표기한다 (24시간제)', () => {
    expect(getLocalNow(new Date(2026, 11, 6, 0, 0))).toBe('2026-12-06T00:00');
  });

  it('인자가 없으면 현재 시각을 같은 형식으로 반환한다', () => {
    expect(getLocalNow()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });
});

describe('formatPeriod (와이어프레임 3.3 기간 표시, P-05 문자열 연결)', () => {
  it('종일 하루: 날짜 (종일)', () => {
    expect(
      formatPeriod({
        startDate: '2026-12-02',
        endDate: '2026-12-02',
        startTime: null,
        endTime: null,
      }),
    ).toBe('2026-12-02 (종일)');
  });

  it('종일 여러 날: 시작 ~ 종료 (종일)', () => {
    expect(
      formatPeriod({
        startDate: '2026-12-01',
        endDate: '2026-12-05',
        startTime: null,
        endTime: null,
      }),
    ).toBe('2026-12-01 ~ 2026-12-05 (종일)');
  });

  it('같은 날 시각: 날짜 시작 ~ 종료', () => {
    expect(
      formatPeriod({
        startDate: '2026-12-03',
        endDate: '2026-12-03',
        startTime: '09:00',
        endTime: '10:00',
      }),
    ).toBe('2026-12-03 09:00 ~ 10:00');
  });

  it('여러 날 시각: 시작일시 ~ 종료일시', () => {
    expect(
      formatPeriod({
        startDate: '2026-12-07',
        endDate: '2026-12-08',
        startTime: '13:00',
        endTime: '12:00',
      }),
    ).toBe('2026-12-07 13:00 ~ 2026-12-08 12:00');
  });
});
