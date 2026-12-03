// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FieldError } from './FieldError';

describe('FieldError (FE-03 공통 UI)', () => {
  afterEach(() => {
    cleanup();
  });

  it('message 가 없으면 아무것도 렌더하지 않는다', () => {
    const { container } = render(<FieldError />);
    expect(container.innerHTML).toBe('');
  });

  it('message 가 있으면 role alert 로 문구를 보인다', () => {
    render(<FieldError message="이메일 형식이 올바르지 않습니다." />);
    expect(screen.getByRole('alert').textContent).toBe('이메일 형식이 올바르지 않습니다.');
  });

  it('WA-04: id 를 주면 요소 id 로 반영되어 aria-describedby 대상이 된다', () => {
    render(<FieldError id="login-email-error" message="오류" />);
    expect(screen.getByRole('alert').id).toBe('login-email-error');
  });
});
