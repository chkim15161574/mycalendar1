// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import FullCalendar from '@fullcalendar/react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getSchedules } from '../../api/schedules';
import type { ScheduleListItem } from '../../api/types';
import { CalendarPage } from '../../pages/CalendarPage';
import { useUiStore } from '../../stores/uiStore';

vi.mock('@fullcalendar/react', () => ({ default: vi.fn(() => null) }));
vi.mock('../../api/schedules', () => ({ getSchedules: vi.fn() }));
vi.mock('../../lib/log', () => ({ logEvent: vi.fn() }));

const getMock = vi.mocked(getSchedules);
const fcMock = vi.mocked(FullCalendar);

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

function Probe() {
  const { pathname, state } = useLocation();
  return <p>{`이동:${pathname}:from=${(state as { from?: string } | null)?.from}`}</p>;
}

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: '/calendar', element: <CalendarPage /> },
      { path: '/schedules/new', element: <Probe /> },
    ],
    { initialEntries: ['/calendar'] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return queryClient;
}

type DatesSetArg = { startStr: string; endStr: string; view: { type: string; currentStart: Date } };
const props = () => fcMock.mock.lastCall![0] as unknown as Record<string, unknown>;
const fireDatesSet = (arg: DatesSetArg) =>
  act(() => {
    (props().datesSet as (a: DatesSetArg) => void)(arg);
  });

const MONTH: DatesSetArg = {
  startStr: '2026-11-30T00:00:00+09:00',
  endStr: '2027-01-11T00:00:00+09:00',
  view: { type: 'dayGridMonth', currentStart: new Date(2026, 11, 1) },
};

describe('CalendarPage (FE-12 SC-05)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    fcMock.mockImplementation(() => null);
    getMock.mockResolvedValue([]);
    useUiStore.setState(useUiStore.getInitialState(), true);
  });

  afterEach(cleanup);

  it('US-15 1단계: datesSet 전에는 요청하지 않고 로딩 문구를 보인다', () => {
    setup();
    expect(getMock).not.toHaveBeenCalled();
    expect(screen.getByText('불러오는 중...')).toBeTruthy();
  });

  it('US-15 2단계·NFR-03: 필터가 있어도 화면 기간 from/to 만 요청한다 (now·status·categoryId 없음)', async () => {
    useUiStore.setState({ status: 'OVERDUE', categoryId: 2 });
    setup();
    fireDatesSet(MONTH);
    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(1));
    expect(getMock.mock.calls[0][0]).toEqual({ from: '2026-11-30', to: '2027-01-10' });
  });

  it('NFR-03: 조회 결과를 화면 기간 키로 캐시한다', async () => {
    const qc = setup();
    fireDatesSet(MONTH);
    await waitFor(() =>
      expect(qc.getQueryData(['schedules', 'range', '2026-11-30', '2027-01-10'])).toBeDefined(),
    );
  });

  it('US-15 1단계·BR-17·BR-21·WA-09: S1·S6(완료)·S7 이 이벤트로 전달되고 로딩 문구가 사라진다', async () => {
    getMock.mockResolvedValue([S1, S6, S7]);
    setup();
    fireDatesSet(MONTH);
    await waitFor(() => expect((props().events as unknown[]).length).toBe(3));
    expect(props().events).toEqual([
      { id: '1', title: '기말 프로젝트', start: '2026-12-01', end: '2026-12-06', allDay: true },
      { id: '6', title: '과제 1', start: '2026-11-30', end: '2026-12-02', allDay: true },
      {
        id: '7',
        title: '워크숍',
        start: '2026-12-07T13:00',
        end: '2026-12-08T12:00',
        allDay: false,
      },
    ]);
    expect(screen.queryByText('불러오는 중...')).toBeNull();
  });

  it('조회 실패 시 오류 문구를 alert 로 보인다', async () => {
    getMock.mockRejectedValue(new Error('fail'));
    setup();
    fireDatesSet(MONTH);
    expect((await screen.findByRole('alert')).textContent).toBe('일정을 불러오지 못했습니다.');
  });

  it('NFR-03: 기간이 바뀌면 새 from/to 로 다시 요청한다', async () => {
    setup();
    fireDatesSet(MONTH);
    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(1));
    fireDatesSet({
      startStr: '2026-12-28T00:00:00+09:00',
      endStr: '2027-02-08T00:00:00+09:00',
      view: { type: 'dayGridMonth', currentStart: new Date(2027, 0, 1) },
    });
    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(2));
    expect(getMock.mock.calls[1][0]).toEqual({ from: '2026-12-28', to: '2027-02-07' });
  });

  it('US-15·WA-01: 뷰·날짜를 uiStore 에 보존하고 FullCalendar 에 초기값·월요일 시작·ko 를 전달하며 클릭 편집은 없다', () => {
    useUiStore.setState({ view: 'timeGridWeek', date: '2026-12-10' });
    setup();
    expect(props().initialView).toBe('timeGridWeek');
    expect(props().initialDate).toBe('2026-12-10');
    expect(props().firstDay).toBe(1);
    expect(props().locale).toBeDefined();
    expect(props().eventClick).toBeUndefined();

    fireDatesSet({
      startStr: '2026-11-30T00:00:00+09:00',
      endStr: '2026-12-07T00:00:00+09:00',
      view: { type: 'timeGridWeek', currentStart: new Date(2026, 11, 1) },
    });
    expect(useUiStore.getState().view).toBe('timeGridWeek');
    expect(useUiStore.getState().date).toBe('2026-12-01');
  });

  it('WA-02: [+ 일정 등록] 은 /schedules/new 로 이동하며 from=/calendar 를 전달한다', () => {
    setup();
    fireEvent.click(screen.getByRole('link', { name: '+ 일정 등록' }));
    expect(screen.getByText('이동:/schedules/new:from=/calendar')).toBeTruthy();
  });
});
