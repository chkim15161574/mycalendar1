import { afterEach, describe, expect, it, vi } from 'vitest';
import { logEvent } from './log';

describe('logEvent (NFR-13, 설계 원칙 6.3 로깅)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('개발 모드에서는 console.info 로 메시지와 필드를 출력한다', () => {
    vi.stubEnv('DEV', true);
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    logEvent('app_start', { count: 1 });
    expect(info).toHaveBeenCalledWith('[mycalendar]', 'app_start', { count: 1 });
  });

  it('필드가 없으면 빈 문자열을 출력한다', () => {
    vi.stubEnv('DEV', true);
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    logEvent('app_start');
    expect(info).toHaveBeenCalledWith('[mycalendar]', 'app_start', '');
  });

  it('개발 모드가 아니면 출력하지 않는다', () => {
    vi.stubEnv('DEV', false);
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    logEvent('app_start');
    expect(info).not.toHaveBeenCalled();
  });
});
