import { Link } from 'react-router';
import { ScheduleCalendar } from '../features/calendar/ScheduleCalendar';

export function CalendarPage() {
  return (
    <>
      <div className="page-header">
        <h1>캘린더</h1>
        <Link to="/schedules/new" state={{ from: '/calendar' }} className="btn btn-primary">
          + 일정 등록
        </Link>
      </div>
      <ScheduleCalendar />
    </>
  );
}
