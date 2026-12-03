import { useState } from 'react';
import { applyTheme, type Theme } from '../lib/theme';

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  );
  const dark = theme === 'dark';
  return (
    <button
      type="button"
      className="btn"
      aria-pressed={dark}
      onClick={() => {
        const next: Theme = dark ? 'light' : 'dark';
        applyTheme(next, true);
        setTheme(next);
      }}
    >
      다크 모드
    </button>
  );
}
