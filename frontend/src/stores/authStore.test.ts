import { beforeEach, describe, expect, it } from 'vitest';
import { useAuthStore } from './authStore';

describe('authStore (FR-17, 설계 원칙 2.2: 토큰은 메모리에만)', () => {
  beforeEach(() => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
  });

  it('초기 상태는 accessToken, user 모두 null 이다', () => {
    const { accessToken, user } = useAuthStore.getState();
    expect(accessToken).toBeNull();
    expect(user).toBeNull();
  });

  it('setAccessToken 은 토큰을 저장한다', () => {
    useAuthStore.getState().setAccessToken('token-1');
    expect(useAuthStore.getState().accessToken).toBe('token-1');
  });

  it('setUser 는 사용자 정보를 저장한다', () => {
    useAuthStore.getState().setUser({ id: 1, name: '홍길동' });
    expect(useAuthStore.getState().user).toEqual({ id: 1, name: '홍길동' });
  });

  it('clear 는 토큰과 사용자를 모두 null 로 되돌린다', () => {
    useAuthStore.getState().setAccessToken('token-1');
    useAuthStore.getState().setUser({ id: 1, name: '홍길동' });
    useAuthStore.getState().clear();
    const { accessToken, user } = useAuthStore.getState();
    expect(accessToken).toBeNull();
    expect(user).toBeNull();
  });

  it('상태 키가 계약과 정확히 일치한다 (설계 원칙 2.2)', () => {
    expect(Object.keys(useAuthStore.getState()).sort()).toEqual(
      [
        'accessToken',
        'clear',
        'isSessionChecked',
        'setAccessToken',
        'setSessionChecked',
        'setUser',
        'user',
      ].sort(),
    );
  });

  it('isSessionChecked 초기값은 false 이고 setSessionChecked 후 true 이다 (FR-04)', () => {
    expect(useAuthStore.getState().isSessionChecked).toBe(false);
    useAuthStore.getState().setSessionChecked();
    expect(useAuthStore.getState().isSessionChecked).toBe(true);
  });

  it('clear 후에도 isSessionChecked 는 유지된다 (FR-03)', () => {
    useAuthStore.getState().setSessionChecked();
    useAuthStore.getState().setAccessToken('token-1');
    useAuthStore.getState().clear();
    expect(useAuthStore.getState().isSessionChecked).toBe(true);
  });
});
