// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCategory, getCategories } from '../../api/categories';
import { ApiError } from '../../api/client';
import type { Category } from '../../api/types';
import { logEvent } from '../../lib/log';
import { CategoryPage } from '../../pages/CategoryPage';

vi.mock('../../api/categories', () => ({ getCategories: vi.fn(), createCategory: vi.fn() }));
vi.mock('../../lib/log', () => ({ logEvent: vi.fn() }));

const getMock = vi.mocked(getCategories);
const createMock = vi.mocked(createCategory);
const logMock = vi.mocked(logEvent);

const DEFAULT: Category = { id: 1, name: '기본', isDefault: true };
const SCHOOL: Category = { id: 2, name: '학교', isDefault: false };
const WORK: Category = { id: 3, name: '업무', isDefault: false };
const TAKEN = '이미 있는 카테고리 이름입니다.';
const EMPTY = '카테고리 이름을 입력하세요.';

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <CategoryPage />
    </QueryClientProvider>,
  );
  return queryClient;
}

const input = () => screen.getByLabelText('새 카테고리') as HTMLInputElement;
const addButton = () => screen.getByRole('button', { name: '추가' }) as HTMLButtonElement;
const items = () => screen.getAllByRole('listitem');

async function waitList() {
  await screen.findByRole('list', { name: '카테고리 목록' });
}

function add(name: string) {
  fireEvent.change(input(), { target: { value: name } });
  fireEvent.click(addButton());
}

describe('CategoryPage (FE-06 SC-07)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('US-01 4단계·US-06: 기본 카테고리를 보이고, 추가하면 목록이 갱신되고 입력이 비워지며 이벤트를 남긴다', async () => {
    getMock.mockResolvedValueOnce([DEFAULT]).mockResolvedValue([DEFAULT, SCHOOL, WORK]);
    createMock.mockResolvedValue(SCHOOL);
    setup();
    await waitList();

    expect(items()).toHaveLength(1);
    expect(items()[0].textContent).toContain('기본');
    expect(screen.getByText('(기본 카테고리)')).toBeTruthy();

    add('학교');

    await waitFor(() => expect(items()).toHaveLength(3));
    expect(createMock.mock.calls[0][0]).toEqual({ name: '학교' });
    expect(input().value).toBe('');
    expect(items().map((li) => li.textContent)).toEqual(['기본(기본 카테고리)', '학교', '업무']);
    expect(logMock).toHaveBeenCalledWith('category_created', { categoryId: 2 });
  });

  it.each([
    ['중복', '학교'],
    ['BR-12 / SA-04 기본', '기본'],
  ])(
    'US-06 E1·E2: %s 이름은 409 문구를 입력 아래에 보이고 목록·입력을 유지한다',
    async (_n, name) => {
      getMock.mockResolvedValue([DEFAULT, SCHOOL]);
      createMock.mockRejectedValue(new ApiError(409, 'CATEGORY_NAME_TAKEN', TAKEN));
      setup();
      await waitList();

      add(name);

      expect((await screen.findByRole('alert')).textContent).toBe(TAKEN);
      expect(input().getAttribute('aria-invalid')).toBe('true');
      const describedBy = input().getAttribute('aria-describedby') ?? '';
      expect(describedBy).toBe('category-name-error');
      expect(document.getElementById(describedBy)?.textContent).toBe(TAKEN);
      expect(input().value).toBe(name);
      expect(items()).toHaveLength(2);
      expect(getMock).toHaveBeenCalledTimes(1);
      expect(logMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['빈 이름', ''],
    ['공백만', '   '],
  ])('US-06 E3: %s 이면 createCategory 를 호출하지 않고 문구를 보인다', async (_n, name) => {
    getMock.mockResolvedValue([DEFAULT]);
    setup();
    await waitList();

    add(name);

    expect((await screen.findByRole('alert')).textContent).toBe(EMPTY);
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(createMock).not.toHaveBeenCalled();
  });

  it('US-06 E3: 서버 VALIDATION_FAILED fields.name(30자 초과)은 입력 아래에 보인다', async () => {
    const message = '카테고리 이름은 30자 이하여야 합니다.';
    getMock.mockResolvedValue([DEFAULT]);
    createMock.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', '입력값이 올바르지 않습니다.', { name: message }),
    );
    setup();
    await waitList();

    add('가'.repeat(31));

    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(items()).toHaveLength(1);
  });

  it('NFR-04: 추가 성공은 ["categories"] 만 무효화하여 getCategories 를 다시 호출하고 다른 쿼리는 건드리지 않는다', async () => {
    getMock.mockResolvedValueOnce([DEFAULT]).mockResolvedValue([DEFAULT, SCHOOL]);
    createMock.mockResolvedValue(SCHOOL);
    const queryClient = setup();
    queryClient.setQueryData(['me'], { id: 1, name: 'u' });
    queryClient.setQueryData(['schedules', 'list', {}], []);
    await waitList();

    add('학교');

    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(items()).toHaveLength(2));
    expect(queryClient.getQueryState(['me'])?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(['schedules', 'list', {}])?.isInvalidated).toBe(false);
  });

  it.each([
    ['500 ApiError', new ApiError(500, 'INTERNAL_ERROR', '서버 내부 오류'), '서버 내부 오류'],
    ['일반 Error', new Error('network'), '서버 오류가 발생했습니다.'],
  ])(
    'US-06: %s 는 form 오류 문구를 보이고 입력은 invalid 가 아니다',
    async (_n, error, message) => {
      getMock.mockResolvedValue([DEFAULT]);
      createMock.mockRejectedValue(error);
      setup();
      await waitList();

      add('학교');

      expect((await screen.findByRole('alert')).textContent).toBe(message);
      expect(input().getAttribute('aria-invalid')).not.toBe('true');
      expect(input().value).toBe('학교');
      expect(items()).toHaveLength(1);
    },
  );

  it('NFR-08: 요청 중에는 [추가] 가 disabled 이다', async () => {
    getMock.mockResolvedValue([DEFAULT]);
    createMock.mockReturnValue(new Promise(() => {}));
    setup();
    await waitList();

    add('학교');

    await waitFor(() => expect(addButton().disabled).toBe(true));
  });

  it('US-06: 조회 중에는 "불러오는 중...", 조회 실패면 role alert 문구를 보인다', async () => {
    getMock.mockReturnValue(new Promise(() => {}));
    setup();
    expect(screen.getByText('불러오는 중...')).toBeTruthy();
    cleanup();

    getMock.mockRejectedValue(new Error('network'));
    setup();
    expect((await screen.findByRole('alert')).textContent).toBe('카테고리를 불러오지 못했습니다.');
  });
});
