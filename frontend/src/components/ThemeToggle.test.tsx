// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ThemeToggle } from './ThemeToggle';
import { applyTheme, getInitialTheme } from '../lib/theme';
import { logEvent } from '../lib/log';

vi.mock('../lib/log', () => ({ logEvent: vi.fn() }));

const setPrefersDark = (matches: boolean) => {
  window.matchMedia = vi.fn().mockReturnValue({ matches }) as never;
};

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  vi.mocked(logEvent).mockClear();
});
afterEach(cleanup);

describe('getInitialTheme', () => {
  it('저장값이 있으면 OS 설정보다 우선한다', () => {
    setPrefersDark(true);
    localStorage.setItem('mycalendar-theme', 'light');
    expect(getInitialTheme()).toBe('light');
  });

  it('저장값이 없으면 OS 설정을 따른다', () => {
    setPrefersDark(true);
    expect(getInitialTheme()).toBe('dark');
    setPrefersDark(false);
    expect(getInitialTheme()).toBe('light');
  });

  it('잘못된 저장값·저장소 오류는 OS 설정으로 대체한다', () => {
    setPrefersDark(false);
    localStorage.setItem('mycalendar-theme', 'blue');
    expect(getInitialTheme()).toBe('light');
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(getInitialTheme()).toBe('light');
    spy.mockRestore();
  });
});

describe('applyTheme', () => {
  it('save=false면 적용만 하고 저장·로그하지 않는다', () => {
    applyTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('mycalendar-theme')).toBeNull();
    expect(logEvent).not.toHaveBeenCalled();
  });

  it('저장 실패해도 화면에는 적용된다', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    applyTheme('dark', true);
    expect(document.documentElement.dataset.theme).toBe('dark');
    spy.mockRestore();
  });
});

describe('ThemeToggle', () => {
  it('누를 때마다 다크/라이트가 바뀌고 선택이 저장된다', () => {
    applyTheme('light');
    render(<ThemeToggle />);
    const btn = screen.getByRole('button', { name: '다크 모드' });
    expect(btn.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(btn);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('mycalendar-theme')).toBe('dark');
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    expect(logEvent).toHaveBeenCalledWith('theme_changed', { theme: 'dark' });

    fireEvent.click(btn);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('mycalendar-theme')).toBe('light');
    expect(btn.getAttribute('aria-pressed')).toBe('false');
  });

  it('이미 다크로 적용된 상태면 눌린 상태로 시작한다', () => {
    applyTheme('dark');
    render(<ThemeToggle />);
    expect(screen.getByRole('button', { name: '다크 모드' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });
});
