import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createSchedule,
  deleteSchedule,
  getSchedule,
  getSchedules,
  setScheduleCompletion,
  updateSchedule,
} from '../../api/schedules';
import { deleteSeries } from '../../api/series';
import type { ScheduleListParams, ScheduleUpdateRequest } from '../../api/types';
import { getLocalNow } from '../../lib/dates';
import { logEvent } from '../../lib/log';

export function useSchedule(id: number) {
  return useQuery({
    queryKey: ['schedules', 'detail', id],
    queryFn: () => getSchedule(id),
    retry: false,
  });
}

export function useCreateSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createSchedule,
    onSuccess: (r) => {
      logEvent('schedule_created', 'id' in r ? { scheduleId: r.id } : { seriesId: r.seriesId });
      return queryClient.invalidateQueries({ queryKey: ['schedules'] });
    },
  });
}

export function useUpdateSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: ScheduleUpdateRequest }) =>
      updateSchedule(id, body),
    onSuccess: (r) => {
      logEvent('schedule_updated', { scheduleId: r.id });
      return queryClient.invalidateQueries({ queryKey: ['schedules'] });
    },
  });
}

export function useToggleCompletion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isCompleted }: { id: number; isCompleted: boolean }) =>
      setScheduleCompletion(id, { isCompleted }),
    onSuccess: (r) => {
      logEvent('schedule_completion_updated', { scheduleId: r.id });
      // 재조회가 끝날 때까지 isPending을 유지해 체크박스를 비활성화한다.
      return queryClient.invalidateQueries({ queryKey: ['schedules'] });
    },
  });
}

export function useSchedules(filters: Pick<ScheduleListParams, 'categoryId' | 'status'>) {
  return useQuery({
    queryKey: ['schedules', 'list', filters],
    queryFn: () => getSchedules({ ...filters, now: getLocalNow() }),
  });
}

export function useDeleteSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteSchedule,
    onSuccess: (_r, id) => {
      logEvent('schedule_deleted', { scheduleId: id });
      // 편집 화면에서 detail 재조회(404)를 기다리면 대화상자가 언마운트되어 mutate onSuccess(복귀)가 실행되지 않으므로 기다리지 않는다.
      void queryClient.invalidateQueries({ queryKey: ['schedules'] });
    },
  });
}

export function useDeleteSeries() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteSeries,
    onSuccess: (_r, seriesId) => {
      logEvent('series_deleted', { seriesId });
      // useDeleteSchedule과 같은 이유로 재조회를 기다리지 않는다.
      void queryClient.invalidateQueries({ queryKey: ['schedules'] });
    },
  });
}
