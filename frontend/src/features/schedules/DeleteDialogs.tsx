import { useState } from 'react';
import type { Schedule } from '../../api/types';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useDeleteSchedule, useDeleteSeries } from './hooks';
import { toScheduleErrors } from './validate';

type Props = {
  schedule: Pick<Schedule, 'id' | 'title' | 'seriesId' | 'startDate'>;
  onDone: () => void;
  onCancel: () => void;
};

function ErrorText({ error }: { error: unknown }) {
  return error ? (
    <p role="alert" className="field-error">
      {toScheduleErrors(error).form}
    </p>
  ) : null;
}

function SingleDeleteDialog({ schedule, onDone, onCancel }: Props) {
  const { mutate, isPending, error } = useDeleteSchedule();
  return (
    <ConfirmDialog
      title="일정 삭제"
      confirmLabel="삭제"
      isPending={isPending}
      onConfirm={() => mutate(schedule.id, { onSuccess: onDone })}
      onCancel={onCancel}
    >
      <p>&apos;{schedule.title}&apos; 일정을 삭제할까요?</p>
      <p>삭제하면 복구할 수 없습니다.</p>
      <ErrorText error={error} />
    </ConfirmDialog>
  );
}

function OccurrenceDeleteDialog({ schedule, onDone, onCancel }: Props) {
  const [scope, setScope] = useState<'one' | 'series'>('one');
  const single = useDeleteSchedule();
  const series = useDeleteSeries();
  const isPending = single.isPending || series.isPending;
  const confirm = () =>
    scope === 'one'
      ? single.mutate(schedule.id, { onSuccess: onDone })
      : series.mutate(schedule.seriesId!, { onSuccess: onDone });
  return (
    <ConfirmDialog
      title="반복 일정 삭제"
      confirmLabel="삭제"
      isPending={isPending}
      onConfirm={confirm}
      onCancel={onCancel}
    >
      <p>
        &apos;{schedule.title}&apos; {schedule.startDate} 회차를 삭제합니다.
      </p>
      <fieldset>
        <legend>삭제 범위를 선택하세요.</legend>
        <label>
          <input
            type="radio"
            name="delete-scope"
            checked={scope === 'one'}
            disabled={isPending}
            onChange={() => setScope('one')}
          />
          이 회차만
        </label>
        <label>
          <input
            type="radio"
            name="delete-scope"
            checked={scope === 'series'}
            disabled={isPending}
            onChange={() => setScope('series')}
          />
          시리즈 전체 (모든 회차)
        </label>
      </fieldset>
      <p>삭제하면 복구할 수 없습니다.</p>
      <ErrorText error={(scope === 'one' ? single : series).error} />
    </ConfirmDialog>
  );
}

export function DeleteScheduleDialog(props: Props) {
  return props.schedule.seriesId ? (
    <OccurrenceDeleteDialog {...props} />
  ) : (
    <SingleDeleteDialog {...props} />
  );
}
