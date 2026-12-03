import { useMemo, useState } from 'react';
import type { DatesSetArg } from '@fullcalendar/core';
import koLocale from '@fullcalendar/core/locales/ko';
import dayGridPlugin from '@fullcalendar/daygrid';
import FullCalendar from '@fullcalendar/react';
import timeGridPlugin from '@fullcalendar/timegrid';
import { format } from 'date-fns';
import { logEvent } from '../../lib/log';
import { useUiStore, type CalendarView } from '../../stores/uiStore';
import { useCalendarSchedules } from './hooks';
import { toEvents, toRange } from './mapping';

const FIRST_DAY = 1; // PL-07: 주 시작 요일(SA-06 미결) — 와이어프레임대로 월요일

export function ScheduleCalendar() {
  const view = useUiStore((s) => s.view);
  const date = useUiStore((s) => s.date);
  const setView = useUiStore((s) => s.setView);
  const setDate = useUiStore((s) => s.setDate);
  const [range, setRange] = useState({ from: '', to: '' });
  const { data, isPending, isError } = useCalendarSchedules(range.from, range.to);
  const events = useMemo(() => toEvents(data ?? []), [data]);

  function onDatesSet(info: DatesSetArg) {
    const next = toRange(info);
    setView(info.view.type as CalendarView);
    setDate(format(info.view.currentStart, 'yyyy-MM-dd'));
    setRange(next);
    logEvent('calendar_range', { view: info.view.type, ...next });
  }

  return (
    <>
      {isPending && !isError && <p>불러오는 중...</p>}
      {isError && <p role="alert">일정을 불러오지 못했습니다.</p>}
      <FullCalendar
        plugins={[dayGridPlugin, timeGridPlugin]}
        initialView={view}
        initialDate={date}
        locale={koLocale}
        firstDay={FIRST_DAY}
        headerToolbar={{
          left: 'prev,today,next title',
          center: '',
          right: 'dayGridMonth,timeGridWeek,timeGridDay',
        }}
        events={events}
        datesSet={onDatesSet}
        height="auto"
      />
    </>
  );
}
