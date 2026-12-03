import { request } from './client';
import type {
  CompletionRequest,
  RecurringCreateResult,
  Schedule,
  ScheduleCreateRequest,
  ScheduleListItem,
  ScheduleListParams,
  ScheduleUpdateRequest,
} from './types';

export function getSchedules(params: ScheduleListParams = {}) {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null);
  const qs = new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString();
  return request<ScheduleListItem[]>('GET', qs ? `/schedules?${qs}` : '/schedules');
}
export const getSchedule = (id: number) => request<Schedule>('GET', `/schedules/${id}`);
export const createSchedule = (body: ScheduleCreateRequest) =>
  request<Schedule | RecurringCreateResult>('POST', '/schedules', body);
export const updateSchedule = (id: number, body: ScheduleUpdateRequest) =>
  request<Schedule>('PUT', `/schedules/${id}`, body);
export const setScheduleCompletion = (id: number, body: CompletionRequest) =>
  request<Schedule>('PATCH', `/schedules/${id}/completion`, body);
export const deleteSchedule = (id: number) => request<void>('DELETE', `/schedules/${id}`);
