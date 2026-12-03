import { logEvent } from './log';

export type Theme = 'light' | 'dark';

const KEY = 'mycalendar-theme';

export function getInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // 저장소 차단(사생활 보호 모드 등) 시 OS 설정으로 대체
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(theme: Theme, save = false): void {
  document.documentElement.dataset.theme = theme;
  if (!save) return;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // 저장 실패해도 현재 화면에는 적용된다
  }
  logEvent('theme_changed', { theme });
}
