// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import { changePassword } from '../../api/users';
import { logEvent } from '../../lib/log';
import { PasswordForm } from './PasswordForm';

vi.mock('../../api/users', () => ({
  getMe: vi.fn(),
  updateMe: vi.fn(),
  changePassword: vi.fn(),
  withdraw: vi.fn(),
}));
vi.mock('../../lib/log', () => ({ logEvent: vi.fn() }));

const changeMock = vi.mocked(changePassword);
const logMock = vi.mocked(logEvent);

const INVALID = '현재 비밀번호가 올바르지 않습니다.';
const SHORT = '비밀번호는 8자 이상이어야 합니다.';

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <PasswordForm />
    </QueryClientProvider>,
  );
}

const current = () => screen.getByLabelText('현재 비밀번호') as HTMLInputElement;
const next = () => screen.getByLabelText('새 비밀번호') as HTMLInputElement;
const submit = () => fireEvent.click(screen.getByRole('button', { name: '비밀번호 변경' }));
const fill = (cur: string, nw: string) => {
  fireEvent.change(current(), { target: { value: cur } });
  fireEvent.change(next(), { target: { value: nw } });
};
const describedText = (el: HTMLElement) =>
  document.getElementById(el.getAttribute('aria-describedby') ?? '')?.textContent;

describe('PasswordForm (FE-13 SC-06)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('US-05 E2: 둘 다 비우면 각 입력 문구를 보이고 호출하지 않는다', () => {
    setup();
    submit();

    expect(describedText(current())).toBe('현재 비밀번호를 입력하세요.');
    expect(describedText(next())).toBe('새 비밀번호를 입력하세요.');
    expect(current().getAttribute('aria-invalid')).toBe('true');
    expect(changeMock).not.toHaveBeenCalled();
  });

  it('US-05 E2: 새 비밀번호 7자는 새 비밀번호 아래에 8자 이상 문구를 보인다', () => {
    setup();
    fill('pass1234', '1234567');
    submit();

    expect(screen.getByRole('alert').textContent).toBe(SHORT);
    expect(describedText(next())).toBe(SHORT);
    expect(changeMock).not.toHaveBeenCalled();
  });

  it('US-05 E1 PP-05: INVALID_PASSWORD(400)는 현재 비밀번호 입력 아래에 보인다', async () => {
    changeMock.mockRejectedValue(new ApiError(400, 'INVALID_PASSWORD', INVALID));
    setup();
    fill('wrong-pass', 'newpass1234');
    submit();

    expect((await screen.findByRole('alert')).textContent).toBe(INVALID);
    expect(current().getAttribute('aria-invalid')).toBe('true');
    expect(describedText(current())).toBe(INVALID);
    expect(next().getAttribute('aria-invalid')).not.toBe('true');
    expect(logMock).not.toHaveBeenCalled();
  });

  it('US-05 E2 SA-03: 서버 fields.newPassword 는 새 비밀번호 아래에 보인다', async () => {
    changeMock.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', '입력값이 올바르지 않습니다.', {
        newPassword: SHORT,
      }),
    );
    setup();
    fill('pass1234', 'newpass1234');
    submit();

    expect((await screen.findByRole('alert')).textContent).toBe(SHORT);
    expect(describedText(next())).toBe(SHORT);
    expect(current().getAttribute('aria-invalid')).not.toBe('true');
  });

  it('US-05 3·4단계: 변경하면 인자 전달, 성공 문구, 입력 비움, 로그 기록', async () => {
    changeMock.mockResolvedValue(undefined);
    setup();
    fill('pass1234', 'newpass1234');
    submit();

    expect((await screen.findByRole('status')).textContent).toBe('비밀번호가 변경되었습니다.');
    expect(changeMock.mock.calls[0][0]).toEqual({
      currentPassword: 'pass1234',
      newPassword: 'newpass1234',
    });
    expect(current().value).toBe('');
    expect(next().value).toBe('');
    expect(logMock).toHaveBeenCalledWith('password_changed');
  });

  it.each([
    ['500 ApiError', new ApiError(500, 'INTERNAL_ERROR', '서버 내부 오류'), '서버 내부 오류'],
    ['일반 Error', new Error('network'), '서버 오류가 발생했습니다.'],
  ])('US-05: %s 는 form 오류 문구를 보인다', async (_name, error, message) => {
    changeMock.mockRejectedValue(error);
    setup();
    fill('pass1234', 'newpass1234');
    submit();

    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(current().getAttribute('aria-invalid')).not.toBe('true');
    expect(next().getAttribute('aria-invalid')).not.toBe('true');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('US-05 NFR-08: 요청 중에는 변경 버튼이 disabled 이다', async () => {
    changeMock.mockReturnValue(new Promise(() => {}));
    setup();
    fill('pass1234', 'newpass1234');
    submit();

    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: '비밀번호 변경' }) as HTMLButtonElement).disabled,
      ).toBe(true),
    );
  });
});
