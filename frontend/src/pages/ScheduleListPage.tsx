import { Link } from 'react-router';
import { ScheduleFilters } from '../features/schedules/ScheduleFilters';
import { ScheduleItem } from '../features/schedules/ScheduleItem';
import { useSchedules } from '../features/schedules/hooks';
import { useUiStore } from '../stores/uiStore';

export function ScheduleListPage() {
  const categoryId = useUiStore((s) => s.categoryId);
  const status = useUiStore((s) => s.status);
  const { data, isPending, error } = useSchedules({ categoryId, status });
  const filtered = categoryId !== null || status !== null;
  return (
    <>
      <div className="page-header">
        <h1>일정 목록</h1>
        <Link to="/schedules/new" state={{ from: '/' }} className="btn btn-primary">
          + 일정 등록
        </Link>
      </div>
      <ScheduleFilters />
      {isPending ? (
        <p>불러오는 중...</p>
      ) : error ? (
        <p role="alert">일정을 불러오지 못했습니다.</p>
      ) : data.length === 0 ? (
        <p className="list-empty">
          {filtered ? '조건에 맞는 일정이 없습니다' : '등록된 일정이 없습니다'}
        </p>
      ) : (
        <ul className="schedule-list" aria-label="일정 목록">
          {data.map((i) => (
            <ScheduleItem key={i.id} item={i} />
          ))}
        </ul>
      )}
    </>
  );
}
