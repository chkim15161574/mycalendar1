import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ApiError } from '../api/client';
import { DeleteScheduleDialog } from '../features/schedules/DeleteDialogs';
import { ScheduleForm } from '../features/schedules/ScheduleForm';
import { useSchedule } from '../features/schedules/hooks';

function EditSchedule({ id, onDone }: { id: number; onDone: () => void }) {
  const { data, isPending, error } = useSchedule(id);
  const [confirming, setConfirming] = useState(false);
  if (isPending) return <p>불러오는 중...</p>;
  if (error) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <>
          <p role="alert">일정을 찾을 수 없습니다</p>
          <Link to="/" className="btn">
            목록으로
          </Link>
        </>
      );
    }
    return <p role="alert">일정을 불러오지 못했습니다.</p>;
  }
  return (
    <>
      <ScheduleForm initial={data} onDone={onDone} onDelete={() => setConfirming(true)} />
      {confirming && (
        <DeleteScheduleDialog
          schedule={data}
          onDone={onDone}
          onCancel={() => setConfirming(false)}
        />
      )}
    </>
  );
}

export function ScheduleFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  const onDone = () => navigate(from, { replace: true });
  return (
    <>
      <h1>{id ? '일정 편집' : '일정 등록'}</h1>
      {id ? <EditSchedule id={Number(id)} onDone={onDone} /> : <ScheduleForm onDone={onDone} />}
    </>
  );
}
