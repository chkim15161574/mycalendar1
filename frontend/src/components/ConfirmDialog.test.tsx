// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

// jsdom 은 showModal 미구현인 버전이 있어 open 속성으로 대체한다
beforeAll(() => {
  if (typeof HTMLDialogElement.prototype.showModal !== 'function') {
    HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
  }
});

function setup(isPending: boolean) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <ConfirmDialog
      title="일정 삭제"
      confirmLabel="삭제"
      isPending={isPending}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p>정말 삭제하시겠습니까?</p>
    </ConfirmDialog>,
  );
  return { onConfirm, onCancel };
}

describe('ConfirmDialog (FE-03 공통 UI)', () => {
  afterEach(() => {
    cleanup();
  });

  it('제목을 접근 가능한 이름으로 가진 dialog 와 children 을 보인다', () => {
    setup(false);
    expect(screen.getByRole('dialog', { name: '일정 삭제' })).toBeTruthy();
    expect(screen.getByText('정말 삭제하시겠습니까?')).toBeTruthy();
  });

  it('취소는 onCancel, 확인은 onConfirm 을 호출한다', () => {
    const { onConfirm, onCancel } = setup(false);
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '삭제' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('isPending 이면 두 버튼이 모두 disabled 이다', () => {
    setup(true);
    expect((screen.getByRole('button', { name: '취소' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: '삭제' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('Esc(cancel 이벤트)는 onCancel 을 호출하고 기본 동작은 막는다', () => {
    const { onCancel } = setup(false);
    const event = new Event('cancel', { cancelable: true });
    screen.getByRole('dialog', { name: '일정 삭제' }).dispatchEvent(event);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('isPending 중 Esc 는 onCancel 을 호출하지 않는다', () => {
    const { onCancel } = setup(true);
    const event = new Event('cancel', { cancelable: true });
    screen.getByRole('dialog', { name: '일정 삭제' }).dispatchEvent(event);
    expect(onCancel).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
  });
});
