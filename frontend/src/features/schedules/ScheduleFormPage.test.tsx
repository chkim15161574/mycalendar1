// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCategories } from '../../api/categories';
import { ApiError } from '../../api/client';
import { createSchedule, deleteSchedule, getSchedule, updateSchedule } from '../../api/schedules';
import { deleteSeries } from '../../api/series';
import type { Category, Schedule } from '../../api/types';
import { logEvent } from '../../lib/log';
import { ScheduleFormPage } from '../../pages/ScheduleFormPage';

vi.mock('../../api/schedules', () => ({
  getSchedule: vi.fn(),
  createSchedule: vi.fn(),
  updateSchedule: vi.fn(),
  deleteSchedule: vi.fn(),
}));
vi.mock('../../api/series', () => ({ deleteSeries: vi.fn() }));
vi.mock('../../api/categories', () => ({ getCategories: vi.fn() }));
vi.mock('../../lib/log', () => ({ logEvent: vi.fn() }));

const getCategoriesMock = vi.mocked(getCategories);
const getMock = vi.mocked(getSchedule);
const createMock = vi.mocked(createSchedule);
const updateMock = vi.mocked(updateSchedule);
const deleteMock = vi.mocked(deleteSchedule);
const deleteSeriesMock = vi.mocked(deleteSeries);
const logMock = vi.mocked(logEvent);

// jsdom 은 showModal 미구현인 버전이 있어 open 속성으로 대체한다
beforeAll(() => {
  if (typeof HTMLDialogElement.prototype.showModal !== 'function') {
    HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
  }
});

const DEFAULT: Category = { id: 1, name: '기본', isDefault: true };
const SCHOOL: Category = { id: 2, name: '학교', isDefault: false };
const WORK: Category = { id: 3, name: '업무', isDefault: false };

const base = {
  seriesId: null,
  frequency: null,
  isCompleted: false,
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-01T00:00:00Z',
} as const;
// S5: 독서 모임 (종일, 기본 카테고리)
const S5: Schedule = {
  ...base,
  id: 5,
  categoryId: 1,
  title: '독서 모임',
  description: '매주 독서',
  startDate: '2026-12-04',
  endDate: '2026-12-04',
  startTime: null,
  endTime: null,
};
// 시각 일정: 팀 회의
const MEETING: Schedule = {
  ...base,
  id: 6,
  categoryId: 3,
  title: '팀 회의',
  description: null,
  startDate: '2026-12-03',
  endDate: '2026-12-03',
  startTime: '09:00',
  endTime: '10:00',
};

// US-13: 자료구조 수업 반복 회차(시리즈 7)
const OCC: Schedule = {
  ...base,
  id: 20,
  seriesId: 7,
  frequency: 'WEEKLY',
  categoryId: 2,
  title: '자료구조 수업',
  description: null,
  startDate: '2026-12-17',
  endDate: '2026-12-17',
  startTime: '09:00',
  endTime: '10:30',
};

const MSG = {
  until: '반복 종료일을 입력하세요.',
  untilBefore: '반복 종료일은 시작일보다 같거나 늦어야 합니다.',
  max: '반복 회차는 최대 366개입니다.',
  title: '제목을 입력하세요.',
  startDate: '시작일을 입력하세요.',
  endDate: '종료일을 입력하세요.',
  pair: '시작·종료 시각은 둘 다 입력하세요.',
  br07: '종료 시점은 시작 시점보다 같거나 늦어야 합니다.',
  form: '서버 오류가 발생했습니다.',
};

function setup(path = '/schedules/new', state?: { from: string }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: '/', element: <h1>일정 목록</h1> },
      { path: '/calendar', element: <h1>캘린더</h1> },
      { path: '/schedules/new', element: <ScheduleFormPage /> },
      { path: '/schedules/:id/edit', element: <ScheduleFormPage /> },
    ],
    { initialEntries: [{ pathname: path, state }] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return queryClient;
}

const el = (id: string) => document.getElementById(`schedule-${id}`) as HTMLInputElement;
const allDay = () => screen.getByLabelText('종일 일정') as HTMLInputElement;
const saveButton = () => screen.getByRole('button', { name: /저장/ }) as HTMLButtonElement;
const change = (id: string, value: string) => fireEvent.change(el(id), { target: { value } });
const save = () => fireEvent.click(saveButton());

async function ready() {
  await waitFor(() => expect(screen.getByRole('option', { name: '학교' })).toBeTruthy());
}

async function readyEdit(title: string) {
  await ready();
  await waitFor(() => expect(el('title')?.value).toBe(title));
}

type Values = {
  title?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
};

function fill(v: Values) {
  if (v.title !== undefined) change('title', v.title);
  if (v.category !== undefined) change('category', v.category);
  if (v.startDate !== undefined) change('startDate', v.startDate);
  if (v.endDate !== undefined) change('endDate', v.endDate);
  if (v.startTime !== undefined || v.endTime !== undefined) {
    if (allDay().checked) fireEvent.click(allDay());
    if (v.startTime !== undefined) change('startTime', v.startTime);
    if (v.endTime !== undefined) change('endTime', v.endTime);
  }
}

function chooseFrequency(value: string) {
  fireEvent.change(document.getElementById('schedule-frequency') as HTMLSelectElement, {
    target: { value },
  });
}

// id 에 점이 있어 getElementById 로 조회한다
const untilError = () => document.getElementById('schedule-recurrence.untilDate-error');

function errorOf(id: string) {
  const describedBy = el(id).getAttribute('aria-describedby') ?? '';
  return document.getElementById(describedBy)?.textContent;
}

describe('ScheduleFormPage (FE-07 SC-04)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getCategoriesMock.mockResolvedValue([DEFAULT, SCHOOL, WORK]);
  });

  afterEach(() => {
    cleanup();
  });

  it('US-07 1단계·WA-03: 등록 초기값은 비어 있고 종일이 켜져 있으며 반복 UI 가 없다', async () => {
    setup();
    await ready();

    expect(screen.getByRole('heading', { name: '일정 등록' })).toBeTruthy();
    expect(el('title').value).toBe('');
    expect(el('description').value).toBe('');
    expect(el('startDate').value).toBe('');
    expect(el('endDate').value).toBe('');
    expect(el('category').value).toBe('');
    expect(allDay().checked).toBe(true);
    expect(el('startTime')).toBeNull();
    expect(el('endTime')).toBeNull();
    expect((el('frequency') as unknown as HTMLSelectElement).value).toBe('');
    expect(el('untilDate')).toBeNull();
  });

  it.each([
    ['기말 프로젝트', '2', '2026-12-01', '2026-12-05', 2],
    ['독서 모임', '', '2026-12-04', '2026-12-04', null],
    ['보고서 제출', '3', '2026-12-02', '2026-12-02', 3],
  ])(
    'US-07 2~4단계·BR-09: 종일 "%s" 등록은 categoryId 와 시각 null 로 전송하고 목록으로 이동한다',
    async (title, category, startDate, endDate, categoryId) => {
      createMock.mockResolvedValue({ ...S5, id: 10 });
      setup();
      await ready();

      fill({ title, category, startDate, endDate });
      save();

      expect(await screen.findByRole('heading', { name: '일정 목록' })).toBeTruthy();
      expect(createMock.mock.calls[0][0]).toMatchObject({
        title,
        startDate,
        endDate,
        startTime: null,
        endTime: null,
        categoryId,
      });
      expect(logMock).toHaveBeenCalledWith('schedule_created', { scheduleId: 10 });
    },
  );

  it('US-08 1단계·FR-17: 종일을 해제하면 시작 시각·종료 시각 입력이 나타난다', async () => {
    setup();
    await ready();

    fireEvent.click(allDay());

    expect(allDay().checked).toBe(false);
    expect(screen.getByLabelText('시작 시각')).toBeTruthy();
    expect(screen.getByLabelText('종료 시각')).toBeTruthy();
  });

  it.each([
    ['팀 회의', '3', '2026-12-03', '09:00', '2026-12-03', '10:00', 3],
    ['워크숍', '', '2026-12-07', '13:00', '2026-12-08', '12:00', null],
    ['BR-07 같은 시점', '', '2026-12-03', '10:00', '2026-12-03', '10:00', null],
  ])(
    'US-08 2~4단계: 시각 일정 "%s" 는 입력한 시각 그대로 전송한다',
    async (title, category, startDate, startTime, endDate, endTime, categoryId) => {
      createMock.mockResolvedValue({ ...MEETING, id: 11 });
      setup();
      await ready();

      fill({ title, category, startDate, endDate, startTime, endTime });
      save();

      expect(await screen.findByRole('heading', { name: '일정 목록' })).toBeTruthy();
      expect(createMock.mock.calls[0][0]).toMatchObject({
        title,
        startDate,
        endDate,
        startTime,
        endTime,
        categoryId,
      });
    },
  );

  it('US-08 종일 토글: 켜면 시각 입력이 사라지고 다시 해제하면 값이 비어 있으며 종일 저장은 시각 null 이다', async () => {
    createMock.mockResolvedValue(S5);
    setup();
    await ready();

    fireEvent.click(allDay());
    change('startTime', '09:00');
    expect(el('startTime').value).toBe('09:00');
    fireEvent.click(allDay());
    expect(el('startTime')).toBeNull();
    expect(el('endTime')).toBeNull();
    fireEvent.click(allDay());
    expect(el('startTime').value).toBe('');
    expect(el('endTime').value).toBe('');

    fireEvent.click(allDay());
    fill({ title: '종일', startDate: '2026-12-01', endDate: '2026-12-01' });
    save();

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect(createMock.mock.calls[0][0]).toMatchObject({ startTime: null, endTime: null });
  });

  it.each<[string, Values, string, string]>([
    [
      '제목 비움',
      { title: '', startDate: '2026-12-01', endDate: '2026-12-01' },
      'title',
      MSG.title,
    ],
    [
      '시작일 비움',
      { title: 'a', startDate: '', endDate: '2026-12-01' },
      'startDate',
      MSG.startDate,
    ],
    ['종료일 비움', { title: 'a', startDate: '2026-12-01', endDate: '' }, 'endDate', MSG.endDate],
    [
      '시작 > 종료',
      { title: 'a', startDate: '2026-12-05', endDate: '2026-12-01' },
      'endDate',
      MSG.br07,
    ],
  ])(
    'US-07 E1~E3·BR-07: %s 이면 문구를 입력 아래에 보이고 createSchedule 을 호출하지 않는다',
    async (_n, values, field, message) => {
      setup();
      await ready();

      fill(values);
      save();

      await waitFor(() => expect(errorOf(field)).toBe(message));
      expect(el(field).getAttribute('aria-invalid')).toBe('true');
      expect(el(field).getAttribute('aria-describedby')).toBe(`schedule-${field}-error`);
      expect(createMock).not.toHaveBeenCalled();
    },
  );

  it.each<[string, Values, string, string]>([
    ['시작 시각만', { startTime: '09:00' }, 'endTime', MSG.pair],
    ['종료 시각만', { endTime: '10:00' }, 'startTime', MSG.pair],
    ['같은 날 15:00~14:00', { startTime: '15:00', endTime: '14:00' }, 'endDate', MSG.br07],
    [
      '종료일이 앞서는 09:00~전날 18:00',
      { endDate: '2026-12-02', startTime: '09:00', endTime: '18:00' },
      'endDate',
      MSG.br07,
    ],
  ])(
    'US-08 E1~E3·BR-07: %s 은 해당 필드에 문구를 보이고 createSchedule 을 호출하지 않는다',
    async (_n, times, field, message) => {
      setup();
      await ready();

      fill({ title: '회의', startDate: '2026-12-03', endDate: '2026-12-03', ...times });
      save();

      await waitFor(() => expect(errorOf(field)).toBe(message));
      expect(el(field).getAttribute('aria-invalid')).toBe('true');
      expect(createMock).not.toHaveBeenCalled();
    },
  );

  it('WA-04: 서버 400 fields 는 해당 입력 아래에 보인다', async () => {
    createMock.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', '입력값이 올바르지 않습니다.', {
        startTime: '시각 형식이 올바르지 않습니다.',
      }),
    );
    setup();
    await ready();

    fill({
      title: '회의',
      startDate: '2026-12-03',
      endDate: '2026-12-03',
      startTime: '09:00',
      endTime: '10:00',
    });
    save();

    await waitFor(() => expect(errorOf('startTime')).toBe('시각 형식이 올바르지 않습니다.'));
    expect(el('startTime').getAttribute('aria-invalid')).toBe('true');
    expect(el('title').value).toBe('회의');
  });

  it.each([
    [
      '404 ApiError',
      new ApiError(404, 'NOT_FOUND', '요청한 항목을 찾을 수 없습니다.'),
      '요청한 항목을 찾을 수 없습니다.',
    ],
    ['일반 Error', new Error('network'), MSG.form],
  ])('WA-04: %s 는 form 오류 alert 를 보이고 화면을 유지한다', async (_n, error, message) => {
    createMock.mockRejectedValue(error);
    setup();
    await ready();

    fill({ title: '회의', startDate: '2026-12-03', endDate: '2026-12-03' });
    save();

    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(screen.getByRole('heading', { name: '일정 등록' })).toBeTruthy();
    expect(el('title').value).toBe('회의');
  });

  it('US-10 1~2단계·WA-05: 편집은 기존 값을 채우고 수정 후 PUT 본문에 recurrence 가 없다', async () => {
    getMock.mockResolvedValue(S5);
    updateMock.mockResolvedValue({ ...S5, title: '독서 모임(2장)' });
    setup('/schedules/5/edit');
    await readyEdit('독서 모임');

    expect(screen.getByRole('heading', { name: '일정 편집' })).toBeTruthy();
    expect(el('description').value).toBe('매주 독서');
    expect(el('category').value).toBe('1');
    expect(el('startDate').value).toBe('2026-12-04');
    expect(el('endDate').value).toBe('2026-12-04');
    expect(allDay().checked).toBe(true);
    expect(screen.queryByText(/반복/)).toBeNull();

    fill({ title: '독서 모임(2장)', category: '2', startTime: '19:00', endTime: '21:00' });
    save();

    expect(await screen.findByRole('heading', { name: '일정 목록' })).toBeTruthy();
    const [id, body] = updateMock.mock.calls[0];
    expect(id).toBe(5);
    expect(body).toMatchObject({
      title: '독서 모임(2장)',
      categoryId: 2,
      startDate: '2026-12-04',
      endDate: '2026-12-04',
      startTime: '19:00',
      endTime: '21:00',
    });
    expect('recurrence' in body).toBe(false);
    expect(logMock).toHaveBeenCalledWith('schedule_updated', { scheduleId: 5 });
  });

  it('US-10 3단계·BR-22: 시각 일정 편집은 시각 값을 채우고 종일로 바꿔 저장하면 시각이 null 이다', async () => {
    getMock.mockResolvedValue(MEETING);
    updateMock.mockResolvedValue({ ...MEETING, startTime: null, endTime: null });
    setup('/schedules/6/edit');
    await readyEdit('팀 회의');

    expect(allDay().checked).toBe(false);
    expect(el('startTime').value).toBe('09:00');
    expect(el('endTime').value).toBe('10:00');

    fireEvent.click(allDay());
    save();

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1));
    expect(updateMock.mock.calls[0][0]).toBe(6);
    expect(updateMock.mock.calls[0][1]).toMatchObject({ startTime: null, endTime: null });
  });

  it('US-10 E1: 편집에서 제목을 비우면 문구를 보이고 updateSchedule 을 호출하지 않는다', async () => {
    getMock.mockResolvedValue(S5);
    setup('/schedules/5/edit');
    await readyEdit('독서 모임');

    change('title', '');
    save();

    await waitFor(() => expect(errorOf('title')).toBe(MSG.title));
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('WA-02: 취소·저장 후 from state 로 돌아가고 없으면 일정 목록이며 취소는 mutation 을 호출하지 않는다', async () => {
    setup('/schedules/new', { from: '/calendar' });
    await ready();
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(await screen.findByRole('heading', { name: '캘린더' })).toBeTruthy();
    cleanup();

    setup('/schedules/new');
    await ready();
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(await screen.findByRole('heading', { name: '일정 목록' })).toBeTruthy();
    cleanup();

    getMock.mockResolvedValue(S5);
    updateMock.mockResolvedValue(S5);
    setup('/schedules/5/edit', { from: '/calendar' });
    await readyEdit('독서 모임');
    save();
    expect(await screen.findByRole('heading', { name: '캘린더' })).toBeTruthy();

    expect(createMock).not.toHaveBeenCalled();
    expect(updateMock).toHaveBeenCalledTimes(1);
  });

  it('US-10 E: 조회 404 는 안내와 목록 링크, 500 은 불러오기 실패, 조회 중은 불러오는 중', async () => {
    getMock.mockRejectedValue(new ApiError(404, 'NOT_FOUND', '요청한 항목을 찾을 수 없습니다.'));
    setup('/schedules/99/edit');
    expect((await screen.findByRole('alert')).textContent).toBe('일정을 찾을 수 없습니다');
    fireEvent.click(screen.getByRole('link', { name: '목록으로' }));
    expect(await screen.findByRole('heading', { name: '일정 목록' })).toBeTruthy();
    expect(getMock).toHaveBeenCalledTimes(1);
    cleanup();

    getMock.mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', '서버 내부 오류'));
    setup('/schedules/99/edit');
    expect((await screen.findByRole('alert')).textContent).toBe('일정을 불러오지 못했습니다.');
    cleanup();

    getMock.mockReturnValue(new Promise(() => {}));
    setup('/schedules/99/edit');
    expect(screen.getByText('불러오는 중...')).toBeTruthy();
  });

  it('NFR-04: 등록 성공은 ["schedules"] 만 무효화하고 ["categories"] 는 건드리지 않는다', async () => {
    createMock.mockResolvedValue(S5);
    const queryClient = setup();
    queryClient.setQueryData(['schedules', 'list', {}], []);
    await ready();

    fill({ title: '회의', startDate: '2026-12-03', endDate: '2026-12-03' });
    save();

    await screen.findByRole('heading', { name: '일정 목록' });
    expect(queryClient.getQueryState(['schedules', 'list', {}])?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(['categories'])?.isInvalidated).toBe(false);
  });

  it('NFR-08: 저장 요청 중에는 [저장] 이 disabled 이다', async () => {
    createMock.mockReturnValue(new Promise(() => {}));
    setup();
    await ready();

    fill({ title: '회의', startDate: '2026-12-03', endDate: '2026-12-03' });
    save();

    await waitFor(() => expect(saveButton().disabled).toBe(true));
  });

  it('US-09: 반복 등록 응답(seriesId)이면 schedule_created 에 seriesId 를 남긴다', async () => {
    createMock.mockResolvedValue({
      seriesId: 7,
      frequency: 'DAILY',
      untilDate: '2026-12-10',
      occurrenceCount: 3,
      scheduleIds: [1, 2, 3],
    });
    setup();
    await ready();

    fill({ title: '회의', startDate: '2026-12-03', endDate: '2026-12-03' });
    save();

    await waitFor(() => expect(logMock).toHaveBeenCalledWith('schedule_created', { seriesId: 7 }));
  });

  it('US-12: 등록 화면에는 [삭제] 가 없다', async () => {
    setup();
    await ready();

    expect(screen.queryByRole('button', { name: '삭제' })).toBeNull();
  });

  it.each<[string, { from: string } | undefined, string]>([
    ['from 이 /calendar 면 캘린더', { from: '/calendar' }, '캘린더'],
    ['from 이 없으면 일정 목록', undefined, '일정 목록'],
  ])('US-12·WA-02: 편집에서 삭제하면 %s 로 돌아간다', async (_n, state, heading) => {
    getMock.mockResolvedValue(S5);
    deleteMock.mockResolvedValue(undefined);
    setup('/schedules/5/edit', state);
    await readyEdit('독서 모임');

    fireEvent.click(screen.getByRole('button', { name: '삭제' }));
    const dialog = screen.getByRole('dialog', { name: '일정 삭제' });
    fireEvent.click(within(dialog).getByRole('button', { name: '삭제' }));

    expect(await screen.findByRole('heading', { name: heading })).toBeTruthy();
    expect(deleteMock.mock.calls[0][0]).toBe(5);
    expect(logMock).toHaveBeenCalledWith('schedule_deleted', { scheduleId: 5 });
  });

  it('US-12 A1: 편집 삭제 대화상자에서 [취소] 하면 삭제하지 않고 편집 화면을 유지한다', async () => {
    getMock.mockResolvedValue(S5);
    setup('/schedules/5/edit', { from: '/calendar' });
    await readyEdit('독서 모임');

    fireEvent.click(screen.getByRole('button', { name: '삭제' }));
    const dialog = screen.getByRole('dialog', { name: '일정 삭제' });
    fireEvent.click(within(dialog).getByRole('button', { name: '취소' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(deleteMock).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: '일정 편집' })).toBeTruthy();
  });

  it('US-09: 반복을 선택하면 반복 종료일이 나타나고 반복 안 함으로 되돌리면 사라진다', async () => {
    setup();
    await ready();

    expect(screen.getByLabelText('반복')).toBeTruthy();
    expect(el('untilDate')).toBeNull();
    chooseFrequency('WEEKLY');
    expect(screen.getByLabelText('반복 종료일')).toBeTruthy();
    chooseFrequency('');
    expect(el('untilDate')).toBeNull();
  });

  it.each<[string, string, Values, string]>([
    [
      '기본(WEEKLY 시각)',
      'WEEKLY',
      { startDate: '2026-12-03', endDate: '2026-12-03', startTime: '09:00', endTime: '10:30' },
      '2026-12-31',
    ],
    [
      'A1(MONTHLY 31일 종일)',
      'MONTHLY',
      { startDate: '2027-01-31', endDate: '2027-01-31' },
      '2027-06-30',
    ],
    [
      'A2(YEARLY 윤일 종일)',
      'YEARLY',
      { startDate: '2028-02-29', endDate: '2028-02-29' },
      '2032-12-31',
    ],
    [
      'A3(WEEKLY 다일 일정)',
      'WEEKLY',
      { startDate: '2026-12-05', endDate: '2026-12-06' },
      '2026-12-19',
    ],
    ['A4(DAILY 1년)', 'DAILY', { startDate: '2026-12-03', endDate: '2026-12-03' }, '2027-12-03'],
  ])(
    'US-09 %s·BR-23: recurrence {frequency, untilDate} 와 날짜 필드를 입력 그대로 전송하고 복귀한다',
    async (_n, frequency, values, untilDate) => {
      createMock.mockResolvedValue({
        seriesId: 7,
        frequency: frequency as 'DAILY',
        untilDate,
        occurrenceCount: 2,
        scheduleIds: [1, 2],
      });
      setup();
      await ready();

      fill({ title: '자료구조 수업', ...values });
      chooseFrequency(frequency);
      change('untilDate', untilDate);
      save();

      expect(await screen.findByRole('heading', { name: '일정 목록' })).toBeTruthy();
      expect(createMock.mock.calls[0][0]).toMatchObject({
        title: '자료구조 수업',
        startDate: values.startDate,
        endDate: values.endDate,
        startTime: values.startTime ?? null,
        endTime: values.endTime ?? null,
        recurrence: { frequency, untilDate },
      });
    },
  );

  it('US-09·BR-26: 반복 안 함으로 등록하면 본문에 recurrence 키가 없다', async () => {
    createMock.mockResolvedValue(S5);
    setup();
    await ready();

    fill({ title: '회의', startDate: '2026-12-03', endDate: '2026-12-03' });
    chooseFrequency('WEEKLY');
    chooseFrequency('');
    save();

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect('recurrence' in createMock.mock.calls[0][0]).toBe(false);
  });

  it.each([
    ['E1 종료일 비움', '', MSG.until],
    ['E2 종료일이 시작일보다 이름', '2026-12-02', MSG.untilBefore],
  ])(
    'US-09 %s·BR-23: 문구를 종료일 아래 보이고 createSchedule 을 호출하지 않는다',
    async (_n, untilDate, message) => {
      setup();
      await ready();

      fill({ title: '수업', startDate: '2026-12-03', endDate: '2026-12-03' });
      chooseFrequency('WEEKLY');
      change('untilDate', untilDate);
      save();

      await waitFor(() => expect(untilError()?.textContent).toBe(message));
      expect(el('untilDate').getAttribute('aria-invalid')).toBe('true');
      expect(el('untilDate').getAttribute('aria-describedby')).toBe(
        'schedule-recurrence.untilDate-error',
      );
      expect(createMock).not.toHaveBeenCalled();
    },
  );

  it('US-09 E3·BR-25: 서버 400(회차 366개 초과)은 종료일 아래 보이고 화면·입력을 유지한다', async () => {
    createMock.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', '입력값이 올바르지 않습니다.', {
        'recurrence.untilDate': MSG.max,
      }),
    );
    setup();
    await ready();

    fill({ title: '수업', startDate: '2026-12-03', endDate: '2026-12-03' });
    chooseFrequency('DAILY');
    change('untilDate', '2028-12-03');
    save();

    await waitFor(() => expect(untilError()?.textContent).toBe(MSG.max));
    expect(el('untilDate').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('heading', { name: '일정 등록' })).toBeTruthy();
    expect(el('title').value).toBe('수업');
    expect(el('untilDate').value).toBe('2028-12-03');
  });

  it('US-10 A1·WA-05·BR-26: 반복 회차 편집은 안내문을 보이고 반복 입력이 없으며 PUT 본문에 recurrence 가 없다', async () => {
    getMock.mockResolvedValue(OCC);
    updateMock.mockResolvedValue(OCC);
    setup('/schedules/20/edit');
    await readyEdit('자료구조 수업');

    expect(
      screen.getByText(
        '반복 일정의 회차입니다. 수정은 이 회차에만 적용되며, 반복 주기와 반복 종료일은 변경할 수 없습니다.',
      ),
    ).toBeTruthy();
    expect(el('frequency')).toBeNull();
    expect(el('untilDate')).toBeNull();

    fill({ startTime: '10:00', endTime: '11:30' });
    save();

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1));
    const [id, body] = updateMock.mock.calls[0];
    expect(id).toBe(20);
    expect(body).toMatchObject({ startTime: '10:00', endTime: '11:30' });
    expect('recurrence' in body).toBe(false);
  });

  it('WA-05: 단일 일정 편집에는 반복 안내와 반복 입력이 모두 없다', async () => {
    getMock.mockResolvedValue(S5);
    setup('/schedules/5/edit');
    await readyEdit('독서 모임');

    expect(screen.queryByText(/반복/)).toBeNull();
    expect(el('frequency')).toBeNull();
  });

  async function openOccurrenceDelete(state?: { from: string }) {
    getMock.mockResolvedValue(OCC);
    setup('/schedules/20/edit', state);
    await readyEdit('자료구조 수업');
    fireEvent.click(screen.getByRole('button', { name: '삭제' }));
    return screen.getByRole('dialog', { name: '반복 일정 삭제' });
  }

  it('US-13·WA-06: 반복 회차 편집의 [삭제] 는 범위 대화상자를 열고 "이 회차만" 이 기본 선택이다', async () => {
    const dlg = await openOccurrenceDelete();

    expect(within(dlg).getByText("'자료구조 수업' 2026-12-17 회차를 삭제합니다.")).toBeTruthy();
    expect((within(dlg).getByLabelText('이 회차만') as HTMLInputElement).checked).toBe(true);
    expect(
      (within(dlg).getByLabelText('시리즈 전체 (모든 회차)') as HTMLInputElement).checked,
    ).toBe(false);
  });

  it('US-13·BR-27: 기본 범위로 확인하면 deleteSchedule(id) 만 호출하고 from 으로 복귀한다', async () => {
    deleteMock.mockResolvedValue(undefined);
    const dlg = await openOccurrenceDelete({ from: '/calendar' });

    fireEvent.click(within(dlg).getByRole('button', { name: '삭제' }));

    expect(await screen.findByRole('heading', { name: '캘린더' })).toBeTruthy();
    expect(deleteMock.mock.calls[0][0]).toBe(20);
    expect(deleteSeriesMock).not.toHaveBeenCalled();
  });

  it('US-13·BR-27: "시리즈 전체" 를 선택해 확인하면 deleteSeries(seriesId) 를 호출하고 복귀한다', async () => {
    deleteSeriesMock.mockResolvedValue(undefined);
    const dlg = await openOccurrenceDelete();

    fireEvent.click(within(dlg).getByLabelText('시리즈 전체 (모든 회차)'));
    fireEvent.click(within(dlg).getByRole('button', { name: '삭제' }));

    expect(await screen.findByRole('heading', { name: '일정 목록' })).toBeTruthy();
    expect(deleteSeriesMock.mock.calls[0][0]).toBe(7);
    expect(deleteMock).not.toHaveBeenCalled();
    expect(logMock).toHaveBeenCalledWith('series_deleted', { seriesId: 7 });
  });

  it('US-13 A2: 범위 대화상자에서 [취소] 하면 아무것도 삭제하지 않고 편집 화면을 유지한다', async () => {
    const dlg = await openOccurrenceDelete();

    fireEvent.click(within(dlg).getByRole('button', { name: '취소' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(deleteMock).not.toHaveBeenCalled();
    expect(deleteSeriesMock).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: '일정 편집' })).toBeTruthy();
  });
});
