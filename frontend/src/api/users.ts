import { request } from './client';
import type { ChangePasswordRequest, UpdateMeRequest, User, WithdrawRequest } from './types';

export const getMe = () => request<User>('GET', '/users/me');
export const updateMe = (body: UpdateMeRequest) => request<User>('PATCH', '/users/me', body);
export const changePassword = (body: ChangePasswordRequest) =>
  request<void>('PUT', '/users/me/password', body);
export const withdraw = (body: WithdrawRequest) => request<void>('DELETE', '/users/me', body);
