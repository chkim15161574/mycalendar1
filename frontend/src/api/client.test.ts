import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logEvent } from '../lib/log';
import { queryClient } from '../queryClient';
import { useAuthStore } from '../stores/authStore';
import { ApiError, refreshAccessToken, request } from './client';

vi.mock('../lib/log', () => ({ logEvent: vi.fn() }));

const BASE = 'http://api.test/api';

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const unauthorized = (): Response =>
  json(401, { error: { code: 'UNAUTHORIZED', message: '인증이 필요합니다.' } });

const refreshed = (): Response => json(200, { accessToken: 'at-new' });

const isRefresh = (input: unknown): boolean => String(input).endsWith('/auth/token/refresh');

const authHeader = (init: unknown): string | undefined =>
  (init as { headers: Record<string, string> }).headers.Authorization;

let fetchMock: ReturnType<typeof vi.fn>;
let replaceMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  replaceMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('window', { location: { replace: replaceMock } });
  useAuthStore.setState(useAuthStore.getInitialState(), true);
  useAuthStore.getState().setAccessToken('at-old');
  vi.spyOn(queryClient, 'clear');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.mocked(logEvent).mockClear();
});

describe('request: 토큰 갱신', () => {
  it('NFR-18/US-18 401이면 갱신을 1회 수행하고 새 토큰으로 재시도해 성공한다', async () => {
    fetchMock
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(refreshed())
      .mockResolvedValueOnce(json(200, { ok: true }));

    await expect(request('GET', '/users/me')).resolves.toEqual({ ok: true });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[1][0])).toBe(`${BASE}/auth/token/refresh`);
    expect(authHeader(fetchMock.mock.calls[2][1])).toBe('Bearer at-new');
    expect(useAuthStore.getState().accessToken).toBe('at-new');
    expect(logEvent).toHaveBeenCalledWith('token_refreshed');
  });

  it('NFR-18 동시 401 3건은 갱신 1회를 공유하고 모두 성공한다', async () => {
    let resolveRefresh: (res: Response) => void = () => {};
    const refreshGate = new Promise<Response>((resolve) => {
      resolveRefresh = resolve;
    });
    fetchMock.mockImplementation((input: unknown, init: unknown) => {
      if (isRefresh(input)) return refreshGate;
      return Promise.resolve(
        authHeader(init) === 'Bearer at-new' ? json(200, { ok: true }) : unauthorized(),
      );
    });

    const all = Promise.all([
      request('GET', '/schedules'),
      request('GET', '/categories'),
      request('GET', '/users/me'),
    ]);

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    // 세 요청의 401 처리가 모두 끝나 갱신 대기 상태가 될 때까지 대기
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetchMock.mock.calls.filter(([input]) => isRefresh(input))).toHaveLength(1);

    resolveRefresh(refreshed());

    await expect(all).resolves.toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledTimes(7);
    expect(fetchMock.mock.calls.filter(([input]) => isRefresh(input))).toHaveLength(1);
  });

  it('US-18 갱신 실패 시 세션을 비우고 /login으로 이동하며 ApiError(401)로 거부한다', async () => {
    fetchMock.mockResolvedValueOnce(unauthorized()).mockResolvedValueOnce(unauthorized());

    const err: unknown = await request('GET', '/users/me').catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(401);
    expect(useAuthStore.getState().accessToken).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(queryClient.clear).toHaveBeenCalledTimes(1);
    expect(replaceMock).toHaveBeenCalledWith('/login');
    expect(logEvent).toHaveBeenCalledWith('session_expired', { reason: 'refresh_failed' });
  });

  it('PP-05 로그인 401은 갱신을 시도하지 않고 화면 이동도 하지 않는다', async () => {
    fetchMock.mockResolvedValueOnce(unauthorized());

    await expect(
      request('POST', '/auth/login', { email: 'a', password: 'b' }),
    ).rejects.toBeInstanceOf(ApiError);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it('PP-05 refreshAccessToken 직접 호출이 401이면 재갱신 없이 ApiError로 거부하고 이동하지 않는다', async () => {
    fetchMock.mockResolvedValueOnce(unauthorized());

    await expect(refreshAccessToken()).rejects.toBeInstanceOf(ApiError);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it('AD-02 재시도도 401이면 갱신은 1회만 하고 세션을 종료한다', async () => {
    fetchMock
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(refreshed())
      .mockResolvedValueOnce(unauthorized());

    const err: unknown = await request('GET', '/users/me').catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(useAuthStore.getState().accessToken).toBeNull();
    expect(queryClient.clear).toHaveBeenCalledTimes(1);
    expect(replaceMock).toHaveBeenCalledWith('/login');
  });

  it('US-18 갱신 중 네트워크 오류가 나면 로그인으로 이동하고 오류를 전파한다', async () => {
    const networkError = new TypeError('network down');
    fetchMock.mockResolvedValueOnce(unauthorized()).mockRejectedValueOnce(networkError);

    await expect(request('GET', '/users/me')).rejects.toBe(networkError);

    expect(replaceMock).toHaveBeenCalledWith('/login');
    expect(useAuthStore.getState().accessToken).toBeNull();
  });
});

describe('request: 응답 처리', () => {
  it('WA-04 오류 본문을 ApiError(status, code, message, fields)로 변환한다', async () => {
    fetchMock.mockResolvedValueOnce(
      json(400, {
        error: {
          code: 'VALIDATION_FAILED',
          message: '입력값이 올바르지 않습니다.',
          fields: { title: '제목은 필수입니다.' },
        },
      }),
    );

    const err: unknown = await request('POST', '/schedules', {}).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 400,
      code: 'VALIDATION_FAILED',
      message: '입력값이 올바르지 않습니다.',
      fields: { title: '제목은 필수입니다.' },
    });
  });

  it('JSON이 아닌 502 응답은 INTERNAL_ERROR 기본 메시지의 ApiError가 된다', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<html>Bad Gateway</html>', { status: 502 }));

    const err: unknown = await request('GET', '/schedules').catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 502,
      code: 'INTERNAL_ERROR',
      message: '서버 오류가 발생했습니다.',
    });
  });

  it('204 응답은 undefined를 반환한다', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(request('DELETE', '/schedules/1')).resolves.toBeUndefined();
  });
});

describe('request: 요청 구성', () => {
  it('토큰이 있으면 Authorization Bearer 헤더를 붙이고 없으면 붙이지 않는다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json(200, {})));

    await request('GET', '/users/me');
    expect(authHeader(fetchMock.mock.calls[0][1])).toBe('Bearer at-old');

    useAuthStore.getState().clear();
    await request('GET', '/users/me');
    expect(authHeader(fetchMock.mock.calls[1][1])).toBeUndefined();
  });

  it('URL은 BASE+path, credentials include이며 본문이 있으면 JSON과 Content-Type을 보낸다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json(200, {})));

    await request('POST', '/categories', { name: '업무' });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(String(url)).toBe(`${BASE}/categories`);
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    expect(init.body).toBe(JSON.stringify({ name: '업무' }));
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('본문이 없으면 body와 Content-Type을 보내지 않는다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json(200, {})));

    await request('GET', '/categories');

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.body).toBeUndefined();
    expect((init.headers as Record<string, string>)['Content-Type']).toBeUndefined();
  });
});

describe('client 모듈', () => {
  it('설계 원칙 5.1 VITE_API_BASE_URL이 비어 있으면 모듈 로드가 실패한다', async () => {
    vi.stubEnv('VITE_API_BASE_URL', '');
    vi.resetModules();

    await expect(import('./client')).rejects.toThrow('VITE_API_BASE_URL');
  });

  it('P-09 로그 인자에 토큰 문자열이 포함되지 않는다', async () => {
    fetchMock
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(refreshed())
      .mockResolvedValueOnce(json(200, {}));

    await request('GET', '/users/me');

    const logged = JSON.stringify(vi.mocked(logEvent).mock.calls);
    expect(logged).not.toContain('at-old');
    expect(logged).not.toContain('at-new');
  });
});
