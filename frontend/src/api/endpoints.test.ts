import { beforeEach, describe, expect, it, vi } from 'vitest';
import { login, logout, signup } from './auth';
import { createCategory, deleteCategory, getCategories, renameCategory } from './categories';
import { request } from './client';
import {
  createSchedule,
  deleteSchedule,
  getSchedule,
  getSchedules,
  setScheduleCompletion,
  updateSchedule,
} from './schedules';
import { deleteSeries } from './series';
import { changePassword, getMe, updateMe, withdraw } from './users';

vi.mock('./client', () => ({ request: vi.fn().mockResolvedValue(undefined) }));

const schedule = { title: '회의', startDate: '2026-12-03', endDate: '2026-12-03' };
const signupBody = { email: 'a@b.c', password: 'pw', name: 'n' };
const loginBody = { email: 'a@b.c', password: 'pw' };
const passwordBody = { currentPassword: 'a', newPassword: 'b' };

type Row = [name: string, call: () => unknown, method: string, path: string, body?: unknown];

const rows: Row[] = [
  ['signup', () => signup(signupBody), 'POST', '/auth/signup', signupBody],
  ['login', () => login(loginBody), 'POST', '/auth/login', loginBody],
  ['logout', () => logout(), 'DELETE', '/auth/token'],
  ['getMe', () => getMe(), 'GET', '/users/me'],
  ['updateMe', () => updateMe({ name: 'n2' }), 'PATCH', '/users/me', { name: 'n2' }],
  ['changePassword', () => changePassword(passwordBody), 'PUT', '/users/me/password', passwordBody],
  ['withdraw', () => withdraw({ password: 'pw' }), 'DELETE', '/users/me', { password: 'pw' }],
  ['getCategories', () => getCategories(), 'GET', '/categories'],
  [
    'createCategory',
    () => createCategory({ name: '업무' }),
    'POST',
    '/categories',
    { name: '업무' },
  ],
  [
    'renameCategory',
    () => renameCategory(3, { name: '개인' }),
    'PATCH',
    '/categories/3',
    { name: '개인' },
  ],
  ['deleteCategory', () => deleteCategory(3), 'DELETE', '/categories/3'],
  ['getSchedule', () => getSchedule(5), 'GET', '/schedules/5'],
  ['createSchedule', () => createSchedule(schedule), 'POST', '/schedules', schedule],
  ['updateSchedule', () => updateSchedule(5, schedule), 'PUT', '/schedules/5', schedule],
  [
    'setScheduleCompletion',
    () => setScheduleCompletion(5, { isCompleted: true }),
    'PATCH',
    '/schedules/5/completion',
    { isCompleted: true },
  ],
  ['deleteSchedule', () => deleteSchedule(5), 'DELETE', '/schedules/5'],
  ['deleteSeries', () => deleteSeries(7), 'DELETE', '/series/7'],
];

// 본문 없는 호출은 인자 개수가 아니라 값(undefined)으로 비교한다
const firstCall = (): unknown[] => {
  const call = vi.mocked(request).mock.calls[0] as unknown[];
  return [call[0], call[1], call[2]];
};

beforeEach(() => {
  vi.mocked(request).mockClear();
});

describe('도메인 API 함수 (FE-02 완료 조건)', () => {
  it.each(rows)(
    '%s는 계약된 method, path, body로 request를 호출한다',
    async (_n, call, method, path, body) => {
      await call();

      expect(request).toHaveBeenCalledTimes(1);
      expect(firstCall()).toEqual([method, path, body]);
    },
  );

  it('getSchedules는 인자가 없으면 쿼리 없이 /schedules를 호출한다', async () => {
    await getSchedules();

    expect(firstCall()).toEqual(['GET', '/schedules', undefined]);
  });

  it('getSchedules는 undefined와 null 파라미터를 제외하고 인코딩한다', async () => {
    await getSchedules({ now: '2026-12-03T10:00', categoryId: 3, status: null, from: undefined });

    expect(firstCall()).toEqual([
      'GET',
      '/schedules?now=2026-12-03T10%3A00&categoryId=3',
      undefined,
    ]);
  });
});
