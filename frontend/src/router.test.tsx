// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refreshAccessToken } from './api/client';
import { logout } from './api/auth';
import { getSchedules } from './api/schedules';
import { getMe } from './api/users';
import { logEvent } from './lib/log';
import { routes } from './router';
import { useAuthStore } from './stores/authStore';

vi.mock('./api/client', () => ({ refreshAccessToken: vi.fn() }));
vi.mock('./api/users', () => ({ getMe: vi.fn() }));
vi.mock('./api/auth', () => ({ login: vi.fn(), signup: vi.fn(), logout: vi.fn() }));
vi.mock('./api/categories', () => ({ getCategories: vi.fn(() => Promise.resolve([])) }));
vi.mock('./api/schedules', () => ({
  getSchedules: vi.fn(),
  getSchedule: vi.fn(),
  createSchedule: vi.fn(),
  updateSchedule: vi.fn(),
  deleteSchedule: vi.fn(),
}));
vi.mock('./lib/log', () => ({ logEvent: vi.fn() }));

const refreshMock = vi.mocked(refreshAccessToken);
const getMeMock = vi.mocked(getMe);
const logoutMock = vi.mocked(logout);
const logMock = vi.mocked(logEvent);

const me = { id: 1, email: 'u1@example.com', name: '홍길동', createdAt: '2026-01-01T00:00:00Z' };

function refreshSucceeds() {
  refreshMock.mockImplementation(() => {
    useAuthStore.getState().setAccessToken('at');
    return Promise.resolve('at');
  });
}

function setup(initialEntries: string[], initialIndex?: number) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(routes, { initialEntries, initialIndex });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, queryClient };
}

describe('router (FE-03 라우트 보호)', () => {
  beforeEach(() => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    vi.resetAllMocks();
    getMeMock.mockResolvedValue(me);
    vi.mocked(getSchedules).mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
  });

  it.each(['/', '/calendar', '/me', '/categories'])(
    'US-03 FR-04: AT 없음+갱신 실패 시 %s 는 /login 으로 이동한다',
    async (path) => {
      refreshMock.mockRejectedValue(new Error('no refresh'));
      const { router } = setup([path]);
      expect(await screen.findByRole('heading', { name: '로그인' })).toBeTruthy();
      expect(router.state.location.pathname).toBe('/login');
      expect(logMock).toHaveBeenCalledWith('auth_restore_failed');
    },
  );

  it.each(['/login', '/signup'])('US-03: guest 는 %s 를 열 수 있다', async (path) => {
    refreshMock.mockRejectedValue(new Error('no refresh'));
    const { router } = setup([path]);
    await waitFor(() => expect(logMock).toHaveBeenCalledWith('auth_restore_failed'));
    expect(router.state.location.pathname).toBe(path);
  });

  it('FR-04: AT 없음+갱신 성공+getMe 성공이면 일정 목록과 nav 가 보인다', async () => {
    refreshSucceeds();
    setup(['/']);
    expect(await screen.findByRole('heading', { name: '일정 목록' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: '주 메뉴' })).toBeTruthy();
    expect(logMock).toHaveBeenCalledWith('auth_restored');
  });

  it('AT 있음이면 갱신을 호출하지 않고 getMe 는 1회 호출된다', async () => {
    useAuthStore.getState().setAccessToken('at');
    setup(['/']);
    expect(await screen.findByRole('heading', { name: '일정 목록' })).toBeTruthy();
    expect(refreshMock).not.toHaveBeenCalled();
    expect(getMeMock).toHaveBeenCalledTimes(1);
  });

  it('getMe 대기 중에는 불러오는 중, 실패하면 role alert 를 보인다', async () => {
    useAuthStore.getState().setAccessToken('at');
    getMeMock.mockReturnValueOnce(new Promise(() => {}));
    setup(['/']);
    expect(await screen.findByText('불러오는 중...')).toBeTruthy();
    cleanup();

    getMeMock.mockRejectedValue(new Error('fail'));
    setup(['/']);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('내 정보를 불러오지 못했습니다.');
  });

  it.each(['/login', '/signup'])('WA-10: AT 있음 %s 직접 접근은 / 로 이동한다', async (path) => {
    useAuthStore.getState().setAccessToken('at');
    const { router } = setup([path]);
    expect(await screen.findByRole('heading', { name: '일정 목록' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
  });

  it('WA-10: AT 없음+갱신 성공이면 /login 접근이 / 로 이동한다', async () => {
    refreshSucceeds();
    const { router } = setup(['/login']);
    expect(await screen.findByRole('heading', { name: '일정 목록' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
  });

  it('없는 경로는 / 로 이동한다', async () => {
    refreshSucceeds();
    const { router } = setup(['/133123213']);
    expect(await screen.findByRole('heading', { name: '일정 목록' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
  });

  it('isSessionChecked true+AT 없음이면 갱신 없이 / 에서 /login 으로 이동한다', async () => {
    useAuthStore.getState().setSessionChecked();
    const { router } = setup(['/']);
    expect(await screen.findByRole('heading', { name: '로그인' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/login');
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it('현재 메뉴만 aria-current=page 이고 메뉴 외 경로에서는 없다', async () => {
    useAuthStore.getState().setAccessToken('at');
    const { router } = setup(['/calendar']);
    const link = await screen.findByRole('link', { name: '캘린더' });
    expect(link.getAttribute('aria-current')).toBe('page');
    const current = screen.getAllByRole('link').filter((a) => a.hasAttribute('aria-current'));
    expect(current).toHaveLength(1);

    await router.navigate('/schedules/new');
    await screen.findByRole('heading', { name: '일정 등록' });
    const after = screen.getAllByRole('link').filter((a) => a.hasAttribute('aria-current'));
    expect(after).toHaveLength(0);
  });

  describe.each([
    ['logout 성공', true],
    ['logout 실패', false],
  ])('US-04 FR-03: %s', (_label, succeeds) => {
    it('세션·캐시를 정리하고 /login 으로 이동하며 뒤로가기해도 보호 화면에 못 간다', async () => {
      useAuthStore.getState().setAccessToken('at');
      if (succeeds) logoutMock.mockResolvedValue(undefined);
      else logoutMock.mockRejectedValue(new Error('fail'));
      const { router, queryClient } = setup(['/calendar', '/'], 1);

      fireEvent.click(await screen.findByRole('button', { name: '로그아웃' }));

      expect(await screen.findByRole('heading', { name: '로그인' })).toBeTruthy();
      expect(router.state.location.pathname).toBe('/login');
      expect(useAuthStore.getState().accessToken).toBeNull();
      expect(queryClient.getQueryData(['me'])).toBeUndefined();
      expect(logMock).toHaveBeenCalledWith('logout');

      await router.navigate(-1);
      await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
      expect(screen.getByRole('heading', { name: '로그인' })).toBeTruthy();
      expect(refreshMock).not.toHaveBeenCalled();
    });
  });
});
