// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login, signup } from '../../api/auth';
import { ApiError } from '../../api/client';
import { logEvent } from '../../lib/log';
import { LoginPage } from '../../pages/LoginPage';
import { SignupPage } from '../../pages/SignupPage';
import { useAuthStore } from '../../stores/authStore';

vi.mock('../../api/auth', () => ({ login: vi.fn(), signup: vi.fn(), logout: vi.fn() }));
vi.mock('../../lib/log', () => ({ logEvent: vi.fn() }));

const signupMock = vi.mocked(signup);
const loginMock = vi.mocked(login);
const logMock = vi.mocked(logEvent);

const EMAIL = 'u1@example.com';
const PASSWORD = 'pass1234';
const NAME = '홍길동';

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: '/login', element: <LoginPage /> },
      { path: '/signup', element: <SignupPage /> },
      { path: '/', element: <h1>일정 목록</h1> },
    ],
    { initialEntries: ['/signup'] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

function fill(email = EMAIL, password = PASSWORD, name = NAME) {
  fireEvent.change(screen.getByLabelText('이메일'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('이름'), { target: { value: name } });
}

const submit = () => fireEvent.click(screen.getByRole('button', { name: '가입하기' }));

describe('SignupForm (FE-04 SC-02)', () => {
  beforeEach(() => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    vi.resetAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('US-01: 가입 후 /login 으로 이동(자동 로그인 없음)하고 로그인하면 일정 목록으로 간다 (SA-01)', async () => {
    signupMock.mockResolvedValue({ id: 1, name: NAME });
    loginMock.mockResolvedValue({ accessToken: 'at', user: { id: 1, name: NAME } });
    const router = setup();

    fill();
    submit();

    expect(await screen.findByRole('heading', { name: '로그인' })).toBeTruthy();
    expect(signupMock.mock.calls[0][0]).toEqual({ email: EMAIL, password: PASSWORD, name: NAME });
    expect(router.state.location.pathname).toBe('/login');
    expect(useAuthStore.getState().accessToken).toBeNull();

    fireEvent.change(screen.getByLabelText('이메일'), { target: { value: EMAIL } });
    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: PASSWORD } });
    fireEvent.click(screen.getByRole('button', { name: '로그인' }));

    expect(await screen.findByRole('heading', { name: '일정 목록' })).toBeTruthy();
    expect(useAuthStore.getState().accessToken).toBe('at');
    expect(useAuthStore.getState().user).toEqual({ id: 1, name: NAME });
    expect(logMock).toHaveBeenCalledWith('login_succeeded', { userId: 1 });
    expect(JSON.stringify(logMock.mock.calls)).not.toContain(EMAIL);
  });

  it('US-01 E1 BR-02: 이메일 중복(409)이면 이메일 필드에 문구를 연결하고 입력값을 유지한다', async () => {
    signupMock.mockRejectedValue(new ApiError(409, 'EMAIL_TAKEN', '이미 가입된 이메일입니다.'));
    const router = setup();

    fill();
    submit();

    const email = screen.getByLabelText('이메일');
    await waitFor(() => expect(email.getAttribute('aria-invalid')).toBe('true'));
    const describedBy = email.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(describedBy)?.textContent).toBe('이미 가입된 이메일입니다.');
    expect((email as HTMLInputElement).value).toBe(EMAIL);
    expect((screen.getByLabelText('비밀번호') as HTMLInputElement).value).toBe(PASSWORD);
    expect((screen.getByLabelText('이름') as HTMLInputElement).value).toBe(NAME);
    expect(router.state.location.pathname).toBe('/signup');
  });

  it('US-01 E2: 빈 제출이면 3개 필드 문구를 보이고 signup 을 호출하지 않는다 (WA-04)', () => {
    setup();
    submit();

    const texts = screen.getAllByRole('alert').map((a) => a.textContent);
    expect(texts).toEqual(['이메일을 입력하세요.', '비밀번호를 입력하세요.', '이름을 입력하세요.']);
    expect(screen.getByLabelText('이메일').getAttribute('aria-invalid')).toBe('true');
    expect(signupMock).not.toHaveBeenCalled();
  });

  it('US-01 E2 BR-02: 비밀번호 7자(pass123)는 8자 이상 문구로 막고 호출하지 않는다', () => {
    setup();
    fill(EMAIL, 'pass123', NAME);
    submit();

    expect(screen.getByRole('alert').textContent).toBe('비밀번호는 8자 이상이어야 합니다.');
    expect(signupMock).not.toHaveBeenCalled();
  });

  it('US-01 E2: 공백뿐인 이름은 이름 문구로 막는다', () => {
    setup();
    fill(EMAIL, PASSWORD, '   ');
    submit();

    expect(screen.getByRole('alert').textContent).toBe('이름을 입력하세요.');
    expect(signupMock).not.toHaveBeenCalled();
  });

  it('US-01 E2: 서버 fields 오류를 해당 필드에 표시한다', async () => {
    signupMock.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', '입력값 오류', {
        email: '이메일 형식이 올바르지 않습니다.',
      }),
    );
    setup();
    fill('bad', PASSWORD, NAME);
    submit();

    expect((await screen.findByRole('alert')).textContent).toBe('이메일 형식이 올바르지 않습니다.');
    expect(screen.getByLabelText('이메일').getAttribute('aria-invalid')).toBe('true');
  });

  it('NFR-08: 요청 중에는 가입 버튼이 disabled 이다', async () => {
    signupMock.mockReturnValue(new Promise(() => {}));
    setup();
    fill();
    submit();

    await waitFor(() =>
      expect((screen.getByRole('button', { name: '가입하기' }) as HTMLButtonElement).disabled).toBe(
        true,
      ),
    );
  });

  it('US-01: 서버 오류(500)와 일반 Error 는 form 오류 문구를 보인다', async () => {
    signupMock.mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', '서버 오류입니다.'));
    setup();
    fill();
    submit();
    expect((await screen.findByRole('alert')).textContent).toBe('서버 오류입니다.');

    signupMock.mockRejectedValueOnce(new Error('network'));
    submit();
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe('서버 오류가 발생했습니다.'),
    );
  });

  it('로그인 링크를 누르면 /login 으로 이동한다', async () => {
    const router = setup();
    fireEvent.click(screen.getByRole('link', { name: '로그인' }));

    expect(await screen.findByRole('heading', { name: '로그인' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/login');
  });
});
