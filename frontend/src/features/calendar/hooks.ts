import { useQuery } from '@tanstack/react-query';
import { getSchedules } from '../../api/schedules';

export function useCalendarSchedules(from: string, to: string) {
  return useQuery({
    queryKey: ['schedules', 'range', from, to],
    queryFn: () => getSchedules({ from, to }),
    enabled: from !== '',
  });
}
