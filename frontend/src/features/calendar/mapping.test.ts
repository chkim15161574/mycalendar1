import { describe, expect, it } from 'vitest';
import type { ScheduleListItem } from '../../api/types';
import { toEvents, toRange } from './mapping';

const base = {
  seriesId: null,
  frequency: null,
  description: null,
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-01T00:00:00Z',
} as const;

// docs/3-user-scenario.md 1.4 세트 S
const S1: ScheduleListItem = {
  ...base,
  id: 1,
  categoryId: 2,
  categoryName: '학교',
  title: '기말 프로젝트',
  startDate: '2026-12-01',
  endDate: '2026-12-05',
  startTime: null,
  endTime: null,
  isCompleted: false,
  status: 'IN_PROGRESS',
};
const S6: ScheduleListItem = {
  ...base,
  id: 6,
  categoryId: 2,
  categoryName: '학교',
  title: '과제 1',
  startDate: '2026-11-30',
  endDate: '2026-12-01',
  startTime: null,
  endTime: null,
  isCompleted: true,
  status: 'DONE',
};
const S7: ScheduleListItem = {
  ...base,
  id: 7,
  categoryId: 3,
  categoryName: '업무',
  title: '워크숍',
  startDate: '2026-12-07',
  endDate: '2026-12-08',
  startTime: '13:00',
  endTime: '12:00',
  isCompleted: false,
  status: 'NOT_STARTED',
};

describe('toEvents (FE-12 SC-05 이벤트 매핑)', () => {
  it('US-15 1단계·BR-17: 종일 일정은 end 를 종료일 다음 날(배타적)로 두어 12-01~12-05 모든 칸에 표시한다', () => {
    expect(toEvents([S1])).toEqual([
      { id: '1', title: '기말 프로젝트', start: '2026-12-01', end: '2026-12-06', allDay: true },
    ]);
  });

  it('BR-21·WA-09: 완료된 S6 도 포함하며 상태·완료 필드 없이 동일 형식이다', () => {
    const [ev] = toEvents([S6]);
    expect(ev).toEqual({
      id: '6',
      title: '과제 1',
      start: '2026-11-30',
      end: '2026-12-02',
      allDay: true,
    });
    expect(Object.keys(ev).sort()).toEqual(Object.keys(toEvents([S1])[0]).sort());
    expect(ev).not.toHaveProperty('status');
    expect(ev).not.toHaveProperty('isCompleted');
  });

  it('US-15·BR-17: 시각 일정 S7 은 날짜T시각 형식이고 allDay 가 false 이다', () => {
    expect(toEvents([S7])).toEqual([
      {
        id: '7',
        title: '워크숍',
        start: '2026-12-07T13:00',
        end: '2026-12-08T12:00',
        allDay: false,
      },
    ]);
  });

  it('월말 종일 일정의 end 는 다음 달 1일이다', () => {
    expect(toEvents([{ ...S1, startDate: '2026-12-30', endDate: '2026-12-31' }])[0].end).toBe(
      '2027-01-01',
    );
  });

  it('빈 목록은 빈 배열이다', () => {
    expect(toEvents([])).toEqual([]);
  });
});

describe('toRange (NFR-03 화면 기간 → from/to)', () => {
  it('월 뷰: 배타적 end 에서 하루를 빼 포함 종료일로 변환한다', () => {
    expect(
      toRange({ startStr: '2026-11-30T00:00:00+09:00', endStr: '2027-01-11T00:00:00+09:00' }),
    ).toEqual({ from: '2026-11-30', to: '2027-01-10' });
  });

  it('일 뷰: from 과 to 가 같다', () => {
    const r = toRange({
      startStr: '2026-12-03T00:00:00+09:00',
      endStr: '2026-12-04T00:00:00+09:00',
    });
    expect(r).toEqual({ from: '2026-12-03', to: '2026-12-03' });
  });
});
