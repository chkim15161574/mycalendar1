// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCategories } from '../../api/categories';
import { ApiError } from '../../api/client';
import { deleteSchedule, getSchedules, setScheduleCompletion } from '../../api/schedules';
import { deleteSeries } from '../../api/series';
import type { ScheduleListItem } from '../../api/types';
import { logEvent } from '../../lib/log';
import { ScheduleListPage } from '../../pages/ScheduleListPage';
import { useUiStore } from '../../stores/uiStore';
import { ScheduleItem } from './ScheduleItem';
import { useSchedules } from './hooks';

vi.mock('../../api/schedules', () => ({
  getSchedules: vi.fn(),
  deleteSchedule: vi.fn(),
  setScheduleCompletion: vi.fn(),
}));
vi.mock('../../api/categories', () => ({ getCategories: vi.fn() }));
vi.mock('../../api/series', () => ({ deleteSeries: vi.fn() }));
vi.mock('../../lib/log', () => ({ logEvent: vi.fn() }));

const getMock = vi.mocked(getSchedules);
const deleteMock = vi.mocked(deleteSchedule);
const completionMock = vi.mocked(setScheduleCompletion);
const deleteSeriesMock = vi.mocked(deleteSeries);
const logMock = vi.mocked(logEvent);
const categoriesMock = vi.mocked(getCategories);

// resetAllMocks 이후 카테고리 목록을 다시 지정하고 필터 상태를 초기화한다
function resetAll() {
  vi.resetAllMocks();
  categoriesMock.mockResolvedValue([
    { id: 1, name: '기본', isDefault: true },
    { id: 2, name: '학교', isDefault: false },
    { id: 3, name: '업무', isDefault: false },
  ] as never);
  useUiStore.setState(useUiStore.getInitialState(), true);
}

// jsdom 은 showModal 미구현인 버전이 있어 open 속성으로 대체한다
beforeAll(() => {
  if (typeof HTMLDialogElement.prototype.showModal !== 'function') {
    HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
  }
});

const base = {
  seriesId: null,
  frequency: null,
  isCompleted: false,
  description: null,
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-01T00:00:00Z',
} as const;

const PROJECT: ScheduleListItem = {
  ...base,
  id: 1,
  categoryId: 2,
  categoryName: '학교',
  title: '기말 프로젝트',
  startDate: '2026-12-01',
  endDate: '2026-12-05',
  startTime: null,
  endTime: null,
  status: 'IN_PROGRESS',
};
const WORK: ScheduleListItem = {
  ...base,
  id: 2,
  categoryId: 3,
  categoryName: '업무',
  title: '팀 회의',
  startDate: '2026-12-03',
  endDate: '2026-12-03',
  startTime: '09:00',
  endTime: '10:00',
  status: 'NOT_STARTED',
};
const DONE: ScheduleListItem = {
  ...base,
  id: 3,
  categoryId: 1,
  categoryName: '기본',
  title: '독서 모임',
  startDate: '2026-12-04',
  endDate: '2026-12-04',
  startTime: null,
  endTime: null,
  isCompleted: true,
  status: 'DONE',
};
const WEEKLY: ScheduleListItem = {
  ...base,
  id: 4,
  seriesId: 7,
  frequency: 'WEEKLY',
  categoryId: 1,
  categoryName: '기본',
  title: '주간 회의',
  startDate: '2026-12-02',
  endDate: '2026-12-02',
  startTime: null,
  endTime: null,
  status: 'OVERDUE',
};
const ALARM: ScheduleListItem = {
  ...base,
  id: 9,
  categoryId: 1,
  categoryName: '기본',
  title: '알람 확인',
  startDate: '2026-12-03',
  endDate: '2026-12-03',
  startTime: null,
  endTime: null,
  status: 'IN_PROGRESS',
};

function Probe() {
  const { pathname, state } = useLocation();
  return <p>{`이동:${pathname}:from=${(state as { from?: string } | null)?.from}`}</p>;
}

function setup(ui: React.ReactElement = <ScheduleListPage />) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: '/', element: ui },
      { path: '/schedules/new', element: <Probe /> },
      { path: '/schedules/:id/edit', element: <Probe /> },
    ],
    { initialEntries: ['/'] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return queryClient;
}

function FilteredList({ status }: { status: 'IN_PROGRESS' | 'DONE' }) {
  const { data } = useSchedules({ status });
  return (
    <ul>
      {data?.map((i) => (
        <ScheduleItem key={i.id} item={i} />
      ))}
    </ul>
  );
}

const row = (title: string) => screen.getByText(title).closest('li') as HTMLElement;
const dialog = () => screen.getByRole('dialog', { name: '일정 삭제' });
const openDelete = (title: string) =>
  fireEvent.click(within(row(title)).getByRole('button', { name: '삭제' }));
const confirm = () => fireEvent.click(within(dialog()).getByRole('button', { name: '삭제' }));

describe('ScheduleListPage (FE-08 SC-03)', () => {
  beforeEach(() => {
    resetAll();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it('US-07·US-08: 일정 행에 기간·카테고리·상태 배지·반복 배지·체크박스·편집 링크를 보인다', async () => {
    getMock.mockResolvedValue([PROJECT, WORK, DONE, WEEKLY]);
    setup();
    await screen.findByText('기말 프로젝트');

    const project = within(row('기말 프로젝트'));
    expect(project.getByText('2026-12-01 ~ 2026-12-05 (종일)')).toBeTruthy();
    expect(project.getByText('학교')).toBeTruthy();
    expect(project.getByText('진행중')).toBeTruthy();
    expect(project.queryByText(/반복/)).toBeNull();
    expect(project.getByRole('link', { name: '기말 프로젝트' }).getAttribute('href')).toBe(
      '/schedules/1/edit',
    );

    const work = within(row('팀 회의'));
    expect(work.getByText('2026-12-03 09:00 ~ 10:00')).toBeTruthy();
    expect(work.getByText('업무')).toBeTruthy();
    expect(work.getByText('시작 전')).toBeTruthy();

    const done = within(row('독서 모임'));
    expect(done.getByText('완료')).toBeTruthy();
    expect((done.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);

    const weekly = within(row('주간 회의'));
    expect(weekly.getByText('↻ 반복:주')).toBeTruthy();
    expect(weekly.getByText('지연')).toBeTruthy();

    expect(screen.getAllByText(/↻ 반복/)).toHaveLength(1);
    for (const cb of screen.getAllByRole('checkbox') as HTMLInputElement[]) {
      expect(cb.disabled).toBe(false);
    }
    expect((within(row('팀 회의')).getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
  });

  it('P-08: 날짜상 지난 항목이어도 서버 status(NOT_STARTED)를 그대로 표시한다', async () => {
    getMock.mockResolvedValue([
      { ...PROJECT, startDate: '2020-01-01', endDate: '2020-01-02', status: 'NOT_STARTED' },
    ]);
    setup();
    await screen.findByText('기말 프로젝트');

    const project = within(row('기말 프로젝트'));
    expect(project.getByText('시작 전').className).toContain('badge-NOT_STARTED');
    expect(project.queryByText('지연')).toBeNull();
  });

  it('US-07·WA-02: 0건이면 빈 안내와 [+ 일정 등록] 을 보이고 링크는 from "/" 를 전달한다', async () => {
    getMock.mockResolvedValue([]);
    setup();

    expect(await screen.findByText('등록된 일정이 없습니다')).toBeTruthy();
    const add = screen.getByRole('link', { name: '+ 일정 등록' });
    expect(add.getAttribute('href')).toBe('/schedules/new');
    fireEvent.click(add);
    expect(await screen.findByText('이동:/schedules/new:from=/')).toBeTruthy();
  });

  it('WA-02: 제목 링크는 편집 화면으로 from "/" 를 전달한다', async () => {
    getMock.mockResolvedValue([PROJECT]);
    setup();

    fireEvent.click(await screen.findByRole('link', { name: '기말 프로젝트' }));
    expect(await screen.findByText('이동:/schedules/1/edit:from=/')).toBeTruthy();
  });

  it('조회 중은 불러오는 중, 실패하면 role alert 를 보인다', async () => {
    getMock.mockReturnValue(new Promise(() => {}));
    setup();
    expect(screen.getByText('불러오는 중...')).toBeTruthy();
    cleanup();

    getMock.mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', '서버 내부 오류'));
    setup();
    expect((await screen.findByRole('alert')).textContent).toBe('일정을 불러오지 못했습니다.');
  });

  it('NFR-13: now 는 브라우저 로컬 시각으로 보내고 쿼리 키에는 넣지 않는다', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 3, 10, 0));
    getMock.mockResolvedValue([]);
    const queryClient = setup();

    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(1));
    expect(getMock.mock.calls[0][0]).toEqual({
      categoryId: null,
      status: null,
      now: '2026-12-03T10:00',
    });
    const keys = queryClient
      .getQueryCache()
      .getAll()
      .map((q) => q.queryKey);
    expect(keys).toContainEqual(['schedules', 'list', { categoryId: null, status: null }]);
    expect(JSON.stringify(keys)).not.toContain('now');
  });

  it('US-12: [삭제] → 확인 대화상자 → 삭제하면 DELETE 후 재조회로 행이 사라지고 이벤트를 남긴다', async () => {
    getMock.mockResolvedValueOnce([ALARM, WORK]).mockResolvedValueOnce([WORK]);
    deleteMock.mockResolvedValue(undefined);
    setup();
    await screen.findByText('알람 확인');

    openDelete('알람 확인');
    const dlg = dialog();
    expect(within(dlg).getByText("'알람 확인' 일정을 삭제할까요?")).toBeTruthy();
    expect(within(dlg).getByText('삭제하면 복구할 수 없습니다.')).toBeTruthy();
    confirm();

    await waitFor(() => expect(screen.queryByText('알람 확인')).toBeNull());
    expect(deleteMock.mock.calls[0][0]).toBe(9);
    expect(getMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('팀 회의')).toBeTruthy();
    expect(logMock).toHaveBeenCalledWith('schedule_deleted', { scheduleId: 9 });
  });

  it('US-12 A1: [취소] 하면 삭제하지 않고 대화상자를 닫으며 행이 남는다', async () => {
    getMock.mockResolvedValue([ALARM]);
    setup();
    await screen.findByText('알람 확인');

    openDelete('알람 확인');
    fireEvent.click(within(dialog()).getByRole('button', { name: '취소' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(deleteMock).not.toHaveBeenCalled();
    expect(screen.getByText('알람 확인')).toBeTruthy();
  });

  it.each([
    ['ApiError 500', new ApiError(500, 'INTERNAL_ERROR', '서버 내부 오류'), '서버 내부 오류'],
    ['일반 Error', new Error('network'), '서버 오류가 발생했습니다.'],
  ])(
    'US-12 E: 삭제 실패(%s)는 대화상자 안에 오류를 보이고 행·대화상자를 유지한다',
    async (_n, error, message) => {
      getMock.mockResolvedValue([ALARM]);
      deleteMock.mockRejectedValue(error);
      setup();
      await screen.findByText('알람 확인');

      openDelete('알람 확인');
      confirm();

      const alert = await within(dialog()).findByRole('alert');
      expect(alert.textContent).toBe(message);
      expect(screen.getByText('알람 확인')).toBeTruthy();
      const button = within(dialog()).getByRole('button', { name: '삭제' }) as HTMLButtonElement;
      await waitFor(() => expect(button.disabled).toBe(false));
    },
  );

  it('NFR-04: 삭제 성공은 ["schedules"] 계열만 무효화하고 ["categories"] 는 건드리지 않는다', async () => {
    getMock.mockResolvedValue([ALARM]);
    deleteMock.mockResolvedValue(undefined);
    const queryClient = setup();
    queryClient.setQueryData(['schedules', 'detail', 9], ALARM);
    queryClient.setQueryData(['categories'], []);
    await screen.findByText('알람 확인');

    openDelete('알람 확인');
    confirm();

    await waitFor(() => expect(deleteMock).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(queryClient.getQueryState(['schedules', 'detail', 9])?.isInvalidated).toBe(true),
    );
    expect(queryClient.getQueryState(['categories'])?.isInvalidated).toBe(false);
  });
});

describe('FE-10 반복 일정 (SC-03)', () => {
  beforeEach(() => {
    resetAll();
  });

  afterEach(cleanup);

  const seriesDialog = () => screen.getByRole('dialog', { name: '반복 일정 삭제' });

  it('US-13·BR-27: 반복 회차 [삭제] → "시리즈 전체" 확인 시 deleteSeries(seriesId) 후 재조회로 행이 사라진다', async () => {
    getMock.mockResolvedValueOnce([WEEKLY, WORK]).mockResolvedValueOnce([WORK]);
    deleteSeriesMock.mockResolvedValue(undefined);
    setup();
    await screen.findByText('주간 회의');

    openDelete('주간 회의');
    const dlg = seriesDialog();
    expect(within(dlg).getByText("'주간 회의' 2026-12-02 회차를 삭제합니다.")).toBeTruthy();
    expect((within(dlg).getByLabelText('이 회차만') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(within(dlg).getByLabelText('시리즈 전체 (모든 회차)'));
    fireEvent.click(within(dlg).getByRole('button', { name: '삭제' }));

    await waitFor(() => expect(screen.queryByText('주간 회의')).toBeNull());
    expect(deleteSeriesMock.mock.calls[0][0]).toBe(7);
    expect(deleteMock).not.toHaveBeenCalled();
    expect(getMock).toHaveBeenCalledTimes(2);
    expect(logMock).toHaveBeenCalledWith('series_deleted', { seriesId: 7 });
  });

  it.each([
    ['ApiError 500', new ApiError(500, 'INTERNAL_ERROR', '서버 내부 오류'), '서버 내부 오류'],
    ['일반 Error', new Error('network'), '서버 오류가 발생했습니다.'],
  ])(
    'US-13 E: 시리즈 삭제 실패(%s)는 대화상자 안에 오류를 보이고 버튼이 다시 활성화된다',
    async (_n, error, message) => {
      getMock.mockResolvedValue([WEEKLY]);
      deleteSeriesMock.mockRejectedValue(error);
      setup();
      await screen.findByText('주간 회의');

      openDelete('주간 회의');
      fireEvent.click(within(seriesDialog()).getByLabelText('시리즈 전체 (모든 회차)'));
      fireEvent.click(within(seriesDialog()).getByRole('button', { name: '삭제' }));

      const alert = await within(seriesDialog()).findByRole('alert');
      expect(alert.textContent).toBe(message);
      expect(screen.getByText('주간 회의')).toBeTruthy();
      const button = within(seriesDialog()).getByRole('button', { name: '삭제' });
      await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    },
  );

  it.each([
    ['DAILY', '일'],
    ['WEEKLY', '주'],
    ['MONTHLY', '월'],
    ['YEARLY', '년'],
  ] as const)('US-09·WA-05: %s 회차는 "↻ 반복:%s" 배지를 보인다', async (frequency, label) => {
    getMock.mockResolvedValue([{ ...WEEKLY, frequency }]);
    setup();
    await screen.findByText('주간 회의');

    expect(within(row('주간 회의')).getByText(`↻ 반복:${label}`)).toBeTruthy();
  });
});

describe('FE-09 완료 체크 (SC-03)', () => {
  beforeEach(() => {
    resetAll();
  });

  afterEach(cleanup);

  const box = (title: string) =>
    within(row(title)).getByRole('checkbox', { name: `${title} 완료` }) as HTMLInputElement;
  const REPORT: ScheduleListItem = { ...ALARM, id: 6, title: '보고서 제출', status: 'OVERDUE' };
  const REPORT_DONE: ScheduleListItem = { ...REPORT, isCompleted: true, status: 'DONE' };
  const BOOK_OPEN: ScheduleListItem = { ...DONE, isCompleted: false, status: 'NOT_STARTED' };

  it.each([
    ['지연', REPORT, REPORT_DONE, '지연'],
    ['시작 전', BOOK_OPEN, DONE, '시작 전'],
  ])(
    'US-11 1·2단계: %s 일정 체크 → PATCH {isCompleted:true} 후 재조회로 완료, 해제 → false 후 원래 상태',
    async (_n, open, done, openLabel) => {
      getMock
        .mockResolvedValueOnce([open])
        .mockResolvedValueOnce([done])
        .mockResolvedValueOnce([open]);
      completionMock.mockResolvedValue({ id: open.id } as never);
      setup();
      await screen.findByText(open.title);
      expect(box(open.title).checked).toBe(false);

      fireEvent.click(box(open.title));
      await waitFor(() => expect(within(row(open.title)).getByText('완료')).toBeTruthy());
      expect(completionMock.mock.calls[0]).toEqual([open.id, { isCompleted: true }]);
      await waitFor(() => expect(box(open.title).checked).toBe(true));
      expect(logMock).toHaveBeenCalledWith('schedule_completion_updated', { scheduleId: open.id });

      fireEvent.click(box(open.title));
      await waitFor(() => expect(within(row(open.title)).getByText(openLabel)).toBeTruthy());
      expect(completionMock.mock.calls[1]).toEqual([open.id, { isCompleted: false }]);
      expect(box(open.title).checked).toBe(false);
      expect(getMock).toHaveBeenCalledTimes(3);
    },
  );

  it('US-11 3단계·BR-26: 같은 시리즈의 한 회차만 완료되고 다른 회차는 유지된다', async () => {
    const o4: ScheduleListItem = { ...WEEKLY, status: 'NOT_STARTED' };
    const o5: ScheduleListItem = {
      ...WEEKLY,
      id: 5,
      startDate: '2026-12-09',
      endDate: '2026-12-09',
      status: 'NOT_STARTED',
    };
    getMock
      .mockResolvedValueOnce([o4, o5])
      .mockResolvedValueOnce([{ ...o4, isCompleted: true, status: 'DONE' }, o5]);
    completionMock.mockResolvedValue({ id: 4 } as never);
    setup();
    await screen.findAllByText('주간 회의');

    fireEvent.click(screen.getAllByRole('checkbox', { name: '주간 회의 완료' })[0]);

    await waitFor(() =>
      expect(within(screen.getAllByRole('listitem')[0]).getByText('완료')).toBeTruthy(),
    );
    expect(completionMock).toHaveBeenCalledTimes(1);
    expect(completionMock.mock.calls[0][0]).toBe(4);
    const items = screen.getAllByRole('listitem');
    expect(within(items[0]).getByText('완료')).toBeTruthy();
    expect(within(items[1]).getByText('시작 전')).toBeTruthy();
    expect((within(items[1]).getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
  });

  it('요청 중에는 그 행의 체크박스만 비활성화된다', async () => {
    getMock.mockResolvedValue([ALARM, WORK]);
    completionMock.mockReturnValue(new Promise(() => {}));
    setup();
    await screen.findByText('알람 확인');

    fireEvent.click(box('알람 확인'));

    await waitFor(() => expect(box('알람 확인').disabled).toBe(true));
    expect(box('팀 회의').disabled).toBe(false);
  });

  it.each([
    [
      'ApiError 404',
      new ApiError(404, 'NOT_FOUND', '일정을 찾을 수 없습니다'),
      '일정을 찾을 수 없습니다',
    ],
    ['일반 Error', new Error('network'), '서버 오류가 발생했습니다.'],
  ])(
    'US-11 E: 완료 변경 실패(%s)는 행 안에 오류를 보이고 체크 상태를 원복한다',
    async (_n, error, message) => {
      getMock.mockResolvedValue([ALARM]);
      completionMock.mockRejectedValue(error);
      setup();
      await screen.findByText('알람 확인');

      fireEvent.click(box('알람 확인'));

      const alert = await within(row('알람 확인')).findByRole('alert');
      expect(alert.textContent).toBe(message);
      await waitFor(() => expect(box('알람 확인').disabled).toBe(false));
      expect(box('알람 확인').checked).toBe(false);
      expect(getMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ['IN_PROGRESS', [ALARM], '알람 확인', true],
    ['DONE', [DONE], '독서 모임', false],
  ] as const)(
    'WA-11: 상태 필터 %s 에서 체크 변경 후 재조회로 조건에서 벗어난 행이 사라진다',
    async (status, list, title, isCompleted) => {
      getMock.mockResolvedValueOnce([...list]).mockResolvedValueOnce([]);
      completionMock.mockResolvedValue({ id: list[0].id } as never);
      setup(<FilteredList status={status} />);
      await screen.findByText(title);

      fireEvent.click(box(title));

      await waitFor(() => expect(screen.queryByText(title)).toBeNull());
      expect(completionMock.mock.calls[0]).toEqual([list[0].id, { isCompleted }]);
      expect(getMock).toHaveBeenCalledTimes(2);
      expect(getMock.mock.calls[1][0]).toMatchObject({ status });
    },
  );
});

describe('FE-11 필터 (SC-03)', () => {
  beforeEach(() => {
    resetAll();
  });

  afterEach(cleanup);

  // docs/3-user-scenario.md 세트 S (판정 상태 기준)
  const S = (
    id: number,
    title: string,
    categoryId: number,
    categoryName: string,
    status: ScheduleListItem['status'],
  ): ScheduleListItem => ({
    ...base,
    id,
    title,
    categoryId,
    categoryName,
    status,
    isCompleted: status === 'DONE',
    startDate: '2026-12-01',
    endDate: '2026-12-05',
    startTime: null,
    endTime: null,
  });
  const SET_S = [
    S(1, '기말 프로젝트', 2, '학교', 'IN_PROGRESS'),
    S(2, '팀 회의', 3, '업무', 'IN_PROGRESS'),
    S(3, '보고서 제출', 3, '업무', 'OVERDUE'),
    S(4, '치과 예약', 1, '기본', 'NOT_STARTED'),
    S(5, '독서 모임', 1, '기본', 'NOT_STARTED'),
    S(6, '과제 1', 2, '학교', 'DONE'),
    S(7, '워크숍', 3, '업무', 'NOT_STARTED'),
  ];
  const T: Record<string, string> = Object.fromEntries(SET_S.map((s) => [`S${s.id}`, s.title]));

  // BR-20: 서버가 카테고리·상태를 AND 로 필터한다고 가정한 목
  function mockServer() {
    getMock.mockImplementation(async (f) =>
      SET_S.filter(
        (s) =>
          ((f?.categoryId ?? null) === null || s.categoryId === f?.categoryId) &&
          ((f?.status ?? null) === null || s.status === f?.status),
      ),
    );
  }
  const lastArgs = () => getMock.mock.calls[getMock.mock.calls.length - 1][0];
  const select = (label: string) => screen.getByLabelText(label) as HTMLSelectElement;
  const titles = () =>
    screen.queryAllByRole('listitem').map((li) => within(li).getByRole('link').textContent);

  // US-14 표: [단계, 카테고리 id, 상태, 기대 결과]
  const STEPS: [number, number | null, ScheduleListItem['status'] | null, string[]][] = [
    [1, null, null, ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7']],
    [2, null, 'NOT_STARTED', ['S4', 'S5', 'S7']],
    [3, null, 'IN_PROGRESS', ['S1', 'S2']],
    [4, null, 'DONE', ['S6']],
    [5, null, 'OVERDUE', ['S3']],
    [6, 2, null, ['S1', 'S6']],
    [7, 2, 'IN_PROGRESS', ['S1']],
    [8, 3, 'OVERDUE', ['S3']],
    [9, 2, 'OVERDUE', []],
  ];

  const optionsLoaded = () => screen.findByRole('option', { name: '학교' });

  async function runSteps() {
    await optionsLoaded();
    for (const [step, categoryId, status, expected] of STEPS) {
      fireEvent.change(select('카테고리'), {
        target: { value: categoryId ? String(categoryId) : '' },
      });
      fireEvent.change(select('상태'), { target: { value: status ?? '' } });
      if (expected.length === 0) {
        await screen.findByText('조건에 맞는 일정이 없습니다');
      } else {
        await waitFor(() => expect(titles()).toEqual(expected.map((k) => T[k])));
      }
      expect(lastArgs(), `US-14 ${step}단계`).toMatchObject({ categoryId, status });
      expect(titles(), `US-14 ${step}단계`).toEqual(expected.map((k) => T[k]));
    }
  }

  it('US-14 1~9단계·BR-20: 카테고리·상태 필터를 차례로 바꾸면 표의 기대 결과와 정확히 일치한다', async () => {
    mockServer();
    setup();
    await screen.findByText(T.S1);

    await runSteps();
    expect(screen.queryByText('등록된 일정이 없습니다')).toBeNull();
  });

  it('US-14 9단계: [필터 초기화] 는 두 select 를 전체로 되돌리고 필터 없이 재조회해 7건을 보인다', async () => {
    mockServer();
    setup();
    await screen.findByText(T.S1);
    await runSteps();

    fireEvent.click(screen.getByRole('button', { name: '필터 초기화' }));

    await waitFor(() => expect(titles()).toHaveLength(7));
    expect(select('카테고리').value).toBe('');
    expect(select('상태').value).toBe('');
    expect(lastArgs()).toMatchObject({ categoryId: null, status: null });
  });

  it('NFR-13: 필터가 있어도 쿼리 키는 {categoryId,status} 만 갖고 now 는 요청에만 담긴다', async () => {
    mockServer();
    const queryClient = setup();
    await screen.findByText(T.S1);

    await optionsLoaded();
    fireEvent.change(select('카테고리'), { target: { value: '2' } });
    fireEvent.change(select('상태'), { target: { value: 'OVERDUE' } });
    await screen.findByText('조건에 맞는 일정이 없습니다');

    const keys = queryClient
      .getQueryCache()
      .getAll()
      .map((q) => q.queryKey);
    expect(keys).toContainEqual(['schedules', 'list', { categoryId: 2, status: 'OVERDUE' }]);
    expect(JSON.stringify(keys)).not.toContain('now');
    expect(lastArgs()?.now).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });

  it('US-14: 다른 화면(일정 등록)에 다녀와도 필터 선택이 유지되고 첫 조회부터 적용된다', async () => {
    mockServer();
    setup();
    await screen.findByText(T.S1);
    await optionsLoaded();
    fireEvent.change(select('카테고리'), { target: { value: '2' } });
    fireEvent.change(select('상태'), { target: { value: 'IN_PROGRESS' } });
    await waitFor(() => expect(titles()).toEqual([T.S1]));

    fireEvent.click(screen.getByRole('link', { name: '+ 일정 등록' }));
    await screen.findByText('이동:/schedules/new:from=/');
    cleanup();
    getMock.mockClear();

    setup();
    await screen.findByText(T.S1);
    await optionsLoaded();
    expect(select('카테고리').value).toBe('2');
    expect(select('상태').value).toBe('IN_PROGRESS');
    expect(getMock.mock.calls[0][0]).toMatchObject({ categoryId: 2, status: 'IN_PROGRESS' });
    expect(titles()).toEqual([T.S1]);
  });

  it('조회 중에도 필터 select 와 [필터 초기화] 가 보인다', () => {
    getMock.mockReturnValue(new Promise(() => {}));
    setup();

    expect(screen.getByText('불러오는 중...')).toBeTruthy();
    expect(select('카테고리')).toBeTruthy();
    expect(select('상태')).toBeTruthy();
    expect(screen.getByRole('button', { name: '필터 초기화' })).toBeTruthy();
  });
});
