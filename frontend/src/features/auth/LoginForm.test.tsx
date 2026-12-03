// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '../../api/auth';
import { ApiError } from '../../api/client';
import { logEvent } from '../../lib/log';
import { LoginPage } from '../../pages/LoginPage';
import { SignupPage } from '../../pages/SignupPage';
import { useAuthStore } from '../../stores/authStore';

vi.mock('../../api/auth', () => ({ login: vi.fn(), signup: vi.fn(), logout: vi.fn() }));
vi.mock('../../lib/log', () => ({ logEvent: vi.fn() }));

const loginMock = vi.mocked(login);
const logMock = vi.mocked(logEvent);

const MISMATCH = '이메일 또는 비밀번호가 올바르지 않습니다.';

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: '/login', element: <LoginPage /> },
      { path: '/signup', element: <SignupPage /> },
      { path: '/', element: <h1>일정 목록</h1> },
    ],
    { initialEntries: ['/login'] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

function fill(email: string, password: string) {
  fireEvent.change(screen.getByLabelText('이메일'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: password } });
}

const submit = () => fireEvent.click(screen.getByRole('button', { name: /^로그인/ }));

describe('LoginForm (FE-04 SC-01)', () => {
  beforeEach(() => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    vi.resetAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('US-02: 이메일 없음/비밀번호 불일치 모두 같은 문구를 비밀번호 아래에 보이고 /login 에 머문다', async () => {
    loginMock.mockRejectedValue(new ApiError(401, 'UNAUTHORIZED', MISMATCH));
    const router = setup();

    for (const email of ['nobody@example.com', 'u1@example.com']) {
      fill(email, 'wrong-pass');
      submit();
      await waitFor(() =>
        expect(screen.getByLabelText('비밀번호').getAttribute('aria-invalid')).toBe('true'),
      );
      const describedBy = screen.getByLabelText('비밀번호').getAttribute('aria-describedby') ?? '';
      expect(document.getElementById(describedBy)?.textContent).toBe(MISMATCH);
      expect(screen.getAllByRole('alert')).toHaveLength(1);
      expect(router.state.location.pathname).toBe('/login');
      expect(useAuthStore.getState().accessToken).toBeNull();
    }
  });

  it('US-02 WA-04: 빈 제출이면 이메일·비밀번호 문구를 보이고 login 을 호출하지 않는다', () => {
    setup();
    submit();

    expect(screen.getAllByRole('alert').map((a) => a.textContent)).toEqual([
      '이메일을 입력하세요.',
      '비밀번호를 입력하세요.',
    ]);
    expect(loginMock).not.toHaveBeenCalled();
  });

  it('US-02: 로그인은 8자 검사를 하지 않아 7자 비밀번호도 login 을 호출한다', async () => {
    loginMock.mockResolvedValue({ accessToken: 'at', user: { id: 1, name: '홍길동' } });
    setup();
    fill('u1@example.com', 'pass123');
    submit();

    expect(await screen.findByRole('heading', { name: '일정 목록' })).toBeTruthy();
    expect(loginMock.mock.calls[0][0]).toEqual({ email: 'u1@example.com', password: 'pass123' });
    expect(logMock).toHaveBeenCalledWith('login_succeeded', { userId: 1 });
  });

  it('NFR-08: 요청 중에는 버튼이 "로그인 중" 이고 disabled 이다', async () => {
    loginMock.mockReturnValue(new Promise(() => {}));
    setup();
    fill('u1@example.com', 'pass1234');
    submit();

    const button = await screen.findByRole('button', { name: '로그인 중' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it('US-02: 그 외 오류는 form 오류 문구를 보인다', async () => {
    loginMock.mockRejectedValue(new Error('network'));
    setup();
    fill('u1@example.com', 'pass1234');
    submit();

    expect((await screen.findByRole('alert')).textContent).toBe('서버 오류가 발생했습니다.');
  });

  it('회원가입 링크를 누르면 /signup 으로 이동한다', async () => {
    const router = setup();
    fireEvent.click(screen.getByRole('link', { name: '회원가입' }));

    expect(await screen.findByRole('heading', { name: '회원가입' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/signup');
  });
});
