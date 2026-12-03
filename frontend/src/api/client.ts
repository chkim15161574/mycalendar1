import { useAuthStore } from '../stores/authStore';
import { logEvent } from '../lib/log';
import { queryClient } from '../queryClient';
import type { ErrorCode, ErrorResponse, TokenResponse } from './types';

const BASE_URL = import.meta.env.VITE_API_BASE_URL;
if (!BASE_URL) throw new Error('VITE_API_BASE_URL is not set');

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly fields?: Record<string, string>;

  constructor(status: number, code: ErrorCode, message: string, fields?: Record<string, string>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

function send(method: HttpMethod, path: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = {};
  const token = useAuthStore.getState().accessToken;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(BASE_URL + path, {
    method,
    credentials: 'include',
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function parse<T>(res: Response, method: HttpMethod, path: string): Promise<T> {
  if (res.status === 204) return undefined as T;
  if (res.ok) return (await res.json()) as T;
  const body = (await res.json().catch(() => null)) as ErrorResponse | null;
  const code = body?.error?.code ?? 'INTERNAL_ERROR';
  logEvent('api_error', { status: res.status, code, method, path });
  throw new ApiError(
    res.status,
    code,
    body?.error?.message ?? '서버 오류가 발생했습니다.',
    body?.error?.fields,
  );
}

let refreshing: Promise<string> | null = null;

export function refreshAccessToken(): Promise<string> {
  refreshing ??= (async () => {
    const { accessToken } = await parse<TokenResponse>(
      await send('POST', '/auth/token/refresh'),
      'POST',
      '/auth/token/refresh',
    );
    useAuthStore.getState().setAccessToken(accessToken);
    logEvent('token_refreshed');
    return accessToken;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

function expireSession(reason: string): void {
  useAuthStore.getState().clear();
  queryClient.clear();
  logEvent('session_expired', { reason });
  window.location.replace('/login');
}

export async function request<T>(method: HttpMethod, path: string, body?: unknown): Promise<T> {
  let res = await send(method, path, body);
  if (res.status === 401 && path !== '/auth/login') {
    try {
      await refreshAccessToken();
    } catch (err) {
      expireSession('refresh_failed');
      throw err;
    }
    res = await send(method, path, body);
    if (res.status === 401) expireSession('retry_unauthorized');
  }
  return parse<T>(res, method, path);
}
