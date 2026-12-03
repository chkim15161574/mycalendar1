// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import { updateMe } from '../../api/users';
import { logEvent } from '../../lib/log';
import { useAuthStore } from '../../stores/authStore';
import { MyInfoForm } from './MyInfoForm';

vi.mock('../../api/users', () => ({
  getMe: vi.fn(),
  updateMe: vi.fn(),
  changePassword: vi.fn(),
  withdraw: vi.fn(),
}));
vi.mock('../../lib/log', () => ({ logEvent: vi.fn() }));

const updateMock = vi.mocked(updateMe);
const logMock = vi.mocked(logEvent);

const ME = {
  id: 1,
  email: 'student@example.com',
  name: '김학생',
  createdAt: '2026-12-02T12:00:00.000Z',
};

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(['me'], ME);
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  render(
    <QueryClientProvider client={queryClient}>
      <MyInfoForm />
    </QueryClientProvider>,
  );
  return { invalidate };
}

const nameInput = () => screen.getByLabelText('이름') as HTMLInputElement;
const save = () => fireEvent.click(screen.getByRole('button', { name: '이름 저장' }));
const type = (value: string) => fireEvent.change(nameInput(), { target: { value } });

describe('MyInfoForm (FE-13 SC-06)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useAuthStore.setState({
      accessToken: 'at',
      user: { id: 1, name: '김학생' },
      isSessionChecked: true,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('US-05 1단계: 이메일·(읽기 전용)·가입일을 보이고 입력란은 이름 하나뿐이다', () => {
    setup();

    expect(screen.getByText(/student@example\.com/)).toBeTruthy();
    expect(screen.getByText('(읽기 전용)')).toBeTruthy();
    expect(screen.getByText(/2026-12-02/)).toBeTruthy();
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(nameInput().value).toBe('김학생');
  });

  it('US-05 E1 PP-05: 공백 이름은 문구를 보이고 호출하지 않는다', () => {
    setup();
    type('   ');
    save();

    expect(screen.getByRole('alert').textContent).toBe('이름을 입력하세요.');
    expect(nameInput().getAttribute('aria-invalid')).toBe('true');
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('US-05 3·4단계: 저장하면 updateMe 호출, 성공 문구, 스토어 이름 갱신, me 무효화', async () => {
    updateMock.mockResolvedValue({ ...ME, name: '김대학' });
    const { invalidate } = setup();
    type('김대학');
    save();

    expect((await screen.findByRole('status')).textContent).toBe('저장되었습니다.');
    expect(updateMock.mock.calls[0][0]).toEqual({ name: '김대학' });
    expect(useAuthStore.getState().user).toEqual({ id: 1, name: '김대학' });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['me'] });
    expect(logMock).toHaveBeenCalledWith('me_updated');
  });

  it('US-05 E2 SA-03: 서버 fields.name 은 이름 입력 아래에 보인다', async () => {
    const msg = '이름은 50자 이하여야 합니다.';
    updateMock.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', '입력값이 올바르지 않습니다.', { name: msg }),
    );
    setup();
    type('김대학');
    save();

    expect((await screen.findByRole('alert')).textContent).toBe(msg);
    expect(nameInput().getAttribute('aria-invalid')).toBe('true');
    const describedBy = nameInput().getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(describedBy)?.textContent).toBe(msg);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it.each([
    ['500 ApiError', new ApiError(500, 'INTERNAL_ERROR', '서버 내부 오류'), '서버 내부 오류'],
    ['일반 Error', new Error('network'), '서버 오류가 발생했습니다.'],
  ])('US-05: %s 는 form 오류 문구를 보인다', async (_name, error, message) => {
    updateMock.mockRejectedValue(error);
    setup();
    type('김대학');
    save();

    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(nameInput().getAttribute('aria-invalid')).not.toBe('true');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('US-05 NFR-08: 요청 중에는 저장 버튼이 disabled 이다', async () => {
    updateMock.mockReturnValue(new Promise(() => {}));
    setup();
    type('김대학');
    save();

    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: '이름 저장' }) as HTMLButtonElement).disabled,
      ).toBe(true),
    );
  });

  it('US-05: 입력을 바꾸면 성공 메시지가 사라진다', async () => {
    updateMock.mockResolvedValue({ ...ME, name: '김대학' });
    setup();
    type('김대학');
    save();
    await screen.findByRole('status');

    type('김대학2');

    expect(screen.queryByRole('status')).toBeNull();
  });
});
