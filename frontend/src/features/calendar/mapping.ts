import type { EventInput } from '@fullcalendar/core';
import type { ScheduleListItem } from '../../api/types';
import { addDays } from '../../lib/dates';

// 상태·완료 여부는 쓰지 않는다(WA-09, BR-21). 종일 end 는 FullCalendar 규칙상 배타적이라 +1일.
export function toEvents(items: ScheduleListItem[]): EventInput[] {
  return items.map((s) =>
    s.startTime === null || s.endTime === null
      ? {
          id: String(s.id),
          title: s.title,
          start: s.startDate,
          end: addDays(s.endDate, 1),
          allDay: true,
        }
      : {
          id: String(s.id),
          title: s.title,
          start: `${s.startDate}T${s.startTime}`,
          end: `${s.endDate}T${s.endTime}`,
          allDay: false,
        },
  );
}

// datesSet 의 endStr 은 배타적이므로 하루를 뺀다.
export function toRange({ startStr, endStr }: { startStr: string; endStr: string }) {
  return { from: startStr.slice(0, 10), to: addDays(endStr.slice(0, 10), -1) };
}
