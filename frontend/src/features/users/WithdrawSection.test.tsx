// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { withdraw } from '../../api/users';
import { ApiError } from '../../api/client';
import { logEvent } from '../../lib/log';
import { MyInfoPage } from '../../pages/MyInfoPage';
import { useAuthStore } from '../../stores/authStore';

vi.mock('../../api/users', () => ({
  withdraw: vi.fn(),
  getMe: vi.fn(),
  updateMe: vi.fn(),
  changePassword: vi.fn(),
}));
vi.mock('../../lib/log', () => ({ logEvent: vi.fn() }));

const withdrawMock = vi.mocked(withdraw);
const logMock = vi.mocked(logEvent);

const DIALOG = '회원 탈퇴 최종 확인';
const INVALID = '현재 비밀번호가 올바르지 않습니다.';

// jsdom 은 showModal 미구현인 버전이 있어 open 속성으로 대체한다
beforeAll(() => {
  if (typeof HTMLDialogElement.prototype.showModal !== 'function') {
    HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
  }
});

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(['me'], {
    id: 1,
    email: 'u1@example.com',
    name: 'u',
    createdAt: '2026-01-01T00:00:00.000Z',
  });
  const router = createMemoryRouter(
    [
      { path: '/me', element: <MyInfoPage /> },
      { path: '/login', element: <h1>로그인</h1> },
    ],
    { initialEntries: ['/me'] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, queryClient };
}

const open = () => fireEvent.click(screen.getByRole('button', { name: '회원 탈퇴' }));
const password = () => screen.getByLabelText('본인 확인을 위해 현재 비밀번호를 입력하세요.');
const proceed = () => fireEvent.click(screen.getByRole('button', { name: '탈퇴 진행' }));
const dialog = () => screen.getByRole('dialog', { name: DIALOG });

function fillAndProceed(value = 'pass1234') {
  open();
  fireEvent.change(password(), { target: { value } });
  proceed();
}

function confirm() {
  fireEvent.click(within(dialog()).getByRole('button', { name: '탈퇴' }));
}

describe('WithdrawSection (FE-05 SC-06)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useAuthStore.setState({
      accessToken: 'at',
      user: { id: 1, name: 'u' },
      isSessionChecked: true,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('US-16: 비밀번호 입력 후 최종 확인하면 탈퇴하고 /login 으로 이동하며 세션·캐시를 비운다', async () => {
    withdrawMock.mockResolvedValue(undefined);
    const { router, queryClient } = setup();
    fillAndProceed();

    const dlg = dialog();
    expect(within(dlg).getByText('정말 탈퇴하시겠습니까?')).toBeTruthy();
    expect(
      within(dlg).getByText(
        '계정, 카테고리, 일정, 반복 시리즈가 즉시 영구 삭제되며 복구할 수 없습니다.',
      ),
    ).toBeTruthy();
    expect(withdrawMock).not.toHaveBeenCalled();

    confirm();

    expect(await screen.findByRole('heading', { name: '로그인' })).toBeTruthy();
    expect(withdrawMock.mock.calls[0][0]).toEqual({ password: 'pass1234' });
    expect(router.state.location.pathname).toBe('/login');
    const auth = useAuthStore.getState();
    expect(auth.accessToken).toBeNull();
    expect(auth.user).toBeNull();
    expect(auth.isSessionChecked).toBe(true);
    expect(queryClient.getQueryData(['me'])).toBeUndefined();
    expect(logMock).toHaveBeenCalledWith('withdraw_succeeded');
  });

  it('US-16 E1 PP-05: 비밀번호 불일치(400)면 대화상자를 닫고 입력 아래 문구를 보이며 /me 에 머문다', async () => {
    withdrawMock.mockRejectedValue(new ApiError(400, 'INVALID_PASSWORD', INVALID));
    const { router } = setup();
    fillAndProceed('wrong-pass');
    confirm();

    expect((await screen.findByRole('alert')).textContent).toBe(INVALID);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(password().getAttribute('aria-invalid')).toBe('true');
    const describedBy = password().getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(describedBy)?.textContent).toBe(INVALID);
    expect((password() as HTMLInputElement).value).toBe('wrong-pass');
    expect(router.state.location.pathname).toBe('/me');
    expect(useAuthStore.getState().accessToken).toBe('at');
    expect(logMock).not.toHaveBeenCalled();
  });

  it('US-16 E2: 최종 확인 대화상자에서 취소하면 withdraw 를 호출하지 않고 /me 에 머문다', async () => {
    const { router } = setup();
    fillAndProceed();
    fireEvent.click(within(dialog()).getByRole('button', { name: '취소' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(withdrawMock).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/me');
    expect(useAuthStore.getState().accessToken).toBe('at');
  });

  it('US-16 WA-07: 빈 비밀번호로 [탈퇴 진행] 하면 문구를 보이고 대화상자를 열지 않는다', () => {
    setup();
    open();
    proceed();

    expect(screen.getByRole('alert').textContent).toBe('비밀번호를 입력하세요.');
    expect(password().getAttribute('aria-invalid')).toBe('true');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(withdrawMock).not.toHaveBeenCalled();
  });

  it('US-16 WA-07: 서버 VALIDATION_FAILED fields.password 는 비밀번호 입력 아래에 보인다', async () => {
    withdrawMock.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', '입력값이 올바르지 않습니다.', {
        password: '비밀번호를 입력하세요.',
      }),
    );
    setup();
    fillAndProceed();
    confirm();

    expect((await screen.findByRole('alert')).textContent).toBe('비밀번호를 입력하세요.');
    expect(password().getAttribute('aria-invalid')).toBe('true');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each([
    ['500 ApiError', new ApiError(500, 'INTERNAL_ERROR', '서버 내부 오류'), '서버 내부 오류'],
    ['일반 Error', new Error('network'), '서버 오류가 발생했습니다.'],
  ])('US-16: %s 는 form 오류 문구를 보이고 탈퇴되지 않는다', async (_name, error, message) => {
    withdrawMock.mockRejectedValue(error);
    const { router } = setup();
    fillAndProceed();
    confirm();

    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(password().getAttribute('aria-invalid')).not.toBe('true');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.state.location.pathname).toBe('/me');
    expect(useAuthStore.getState().accessToken).toBe('at');
  });

  it('US-16 NFR-08: 요청 중에는 대화상자 버튼이 모두 disabled 이다', async () => {
    withdrawMock.mockReturnValue(new Promise(() => {}));
    setup();
    fillAndProceed();
    confirm();

    await waitFor(() => {
      const dlg = dialog();
      expect(
        (within(dlg).getByRole('button', { name: '취소' }) as HTMLButtonElement).disabled,
      ).toBe(true);
      expect(
        (within(dlg).getByRole('button', { name: '탈퇴' }) as HTMLButtonElement).disabled,
      ).toBe(true);
    });
  });

  it('US-16: 영역의 [취소] 는 접고 입력한 비밀번호를 비운다', () => {
    setup();
    open();
    fireEvent.change(password(), { target: { value: 'pass1234' } });
    fireEvent.click(screen.getByRole('button', { name: '취소' }));

    expect(screen.queryByLabelText('본인 확인을 위해 현재 비밀번호를 입력하세요.')).toBeNull();
    expect(screen.getByRole('button', { name: '회원 탈퇴' })).toBeTruthy();

    open();
    expect((password() as HTMLInputElement).value).toBe('');
    expect(withdrawMock).not.toHaveBeenCalled();
  });
});
