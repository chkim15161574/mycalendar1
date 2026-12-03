import { useState } from 'react';
import { Link } from 'react-router';
import type { Frequency, ScheduleListItem, ScheduleStatus } from '../../api/types';
import { formatPeriod } from '../../lib/dates';
import { DeleteScheduleDialog } from './DeleteDialogs';
import { useToggleCompletion } from './hooks';
import { toScheduleErrors } from './validate';

export const STATUS_LABEL: Record<ScheduleStatus, string> = {
  NOT_STARTED: '시작 전',
  IN_PROGRESS: '진행중',
  DONE: '완료',
  OVERDUE: '지연',
};
export const FREQUENCY_LABEL: Record<Frequency, string> = {
  DAILY: '일',
  WEEKLY: '주',
  MONTHLY: '월',
  YEARLY: '년',
};

export function ScheduleItem({ item }: { item: ScheduleListItem }) {
  const [confirming, setConfirming] = useState(false);
  const close = () => setConfirming(false);
  const { mutate, isPending, error } = useToggleCompletion();
  return (
    <li className={`schedule-item${item.isCompleted ? ' is-done' : ''}`}>
      <input
        type="checkbox"
        className="item-check"
        checked={item.isCompleted}
        disabled={isPending}
        onChange={(e) => mutate({ id: item.id, isCompleted: e.target.checked })}
        aria-label={`${item.title} 완료`}
      />
      <Link className="item-title" to={`/schedules/${item.id}/edit`} state={{ from: '/' }}>
        {item.title}
      </Link>
      {item.frequency && (
        <span className="badge badge-repeat">↻ 반복:{FREQUENCY_LABEL[item.frequency]}</span>
      )}
      {item.status && (
        <span className={`badge badge-${item.status}`}>{STATUS_LABEL[item.status]}</span>
      )}
      <span className="item-category">{item.categoryName}</span>
      <span className="item-period">{formatPeriod(item)}</span>
      <button type="button" className="btn-text item-delete" onClick={() => setConfirming(true)}>
        삭제
      </button>
      {error && (
        <p role="alert" className="field-error">
          {toScheduleErrors(error).form}
        </p>
      )}
      {confirming && <DeleteScheduleDialog schedule={item} onDone={close} onCancel={close} />}
    </li>
  );
}
