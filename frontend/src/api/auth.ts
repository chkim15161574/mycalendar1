import { request } from './client';
import type { LoginRequest, LoginResponse, SignupRequest, UserSummary } from './types';

export const signup = (body: SignupRequest) => request<UserSummary>('POST', '/auth/signup', body);
export const login = (body: LoginRequest) => request<LoginResponse>('POST', '/auth/login', body);
export const logout = () => request<void>('DELETE', '/auth/token');
