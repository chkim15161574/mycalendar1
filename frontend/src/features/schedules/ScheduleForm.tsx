import { useState, type FormEvent } from 'react';
import type { Frequency, Schedule } from '../../api/types';
import { FieldError } from '../../components/FieldError';
import { useCategories } from '../categories/hooks';
import { useCreateSchedule, useUpdateSchedule } from './hooks';
import { FREQUENCY_LABEL } from './ScheduleItem';
import { toScheduleErrors, validateSchedule, type ScheduleErrors } from './validate';

type Field = Exclude<keyof ScheduleErrors, 'form'>;

export function ScheduleForm({
  initial,
  onDone,
  onDelete,
}: {
  initial?: Schedule;
  onDone: () => void;
  onDelete?: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [category, setCategory] = useState(initial ? String(initial.categoryId) : '');
  const [allDay, setAllDay] = useState(initial ? initial.startTime === null : true);
  const [startDate, setStartDate] = useState(initial?.startDate ?? '');
  const [endDate, setEndDate] = useState(initial?.endDate ?? '');
  const [startTime, setStartTime] = useState(initial?.startTime ?? '');
  const [endTime, setEndTime] = useState(initial?.endTime ?? '');
  const [frequency, setFrequency] = useState<'' | Frequency>('');
  const [untilDate, setUntilDate] = useState('');
  const [errors, setErrors] = useState<ScheduleErrors>({});
  const { data: categories } = useCategories();
  const create = useCreateSchedule();
  const update = useUpdateSchedule();
  const pending = create.isPending || update.isPending;

  const a11y = (f: Field) => ({
    'aria-invalid': !!errors[f],
    'aria-describedby': errors[f] ? `schedule-${f}-error` : undefined,
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateSchedule({
      title,
      startDate,
      endDate,
      startTime,
      endTime,
      frequency,
      untilDate,
    });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const body = {
      title,
      description,
      startDate,
      endDate,
      startTime: startTime || null,
      endTime: endTime || null,
      categoryId: category === '' ? null : Number(category),
    };
    const opts = { onSuccess: onDone, onError: (err: unknown) => setErrors(toScheduleErrors(err)) };
    if (initial) update.mutate({ id: initial.id, body }, opts);
    else create.mutate(frequency ? { ...body, recurrence: { frequency, untilDate } } : body, opts);
  };

  const toggleAllDay = (checked: boolean) => {
    setAllDay(checked);
    if (checked) {
      setStartTime('');
      setEndTime('');
    }
  };

  return (
    <form className="schedule-form" noValidate onSubmit={onSubmit}>
      {initial?.seriesId && (
        <p className="form-notice">
          <span aria-hidden="true">ⓘ </span>반복 일정의 회차입니다. 수정은 이 회차에만 적용되며,
          반복 주기와 반복 종료일은 변경할 수 없습니다.
        </p>
      )}
      <div className="form-field">
        <label htmlFor="schedule-title">
          제목<span aria-hidden="true"> *</span>
        </label>
        <input
          id="schedule-title"
          className="input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          {...a11y('title')}
        />
        <FieldError id="schedule-title-error" message={errors.title} />
      </div>
      <div className="form-field">
        <label htmlFor="schedule-description">설명</label>
        <textarea
          id="schedule-description"
          className="input"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          {...a11y('description')}
        />
        <FieldError id="schedule-description-error" message={errors.description} />
      </div>
      <div className="form-field">
        <label htmlFor="schedule-category">카테고리</label>
        <div className="inline-row">
          <select
            id="schedule-category"
            className="input"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            {...a11y('categoryId')}
          >
            <option value="">선택 안 함</option>
            {categories?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <span className="field-hint">(미선택 시 기본 카테고리)</span>
        </div>
        <FieldError id="schedule-categoryId-error" message={errors.categoryId} />
      </div>
      <div className="form-field">
        <label htmlFor="schedule-allDay">종일 일정</label>
        <input
          id="schedule-allDay"
          type="checkbox"
          checked={allDay}
          onChange={(e) => toggleAllDay(e.target.checked)}
        />
      </div>
      <div className="form-field">
        <label htmlFor="schedule-startDate">시작</label>
        <div className="inline-row">
          <input
            id="schedule-startDate"
            type="date"
            className="input"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            {...a11y('startDate')}
          />
          {!allDay && (
            <input
              id="schedule-startTime"
              type="time"
              className="input"
              aria-label="시작 시각"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              {...a11y('startTime')}
            />
          )}
        </div>
        <FieldError id="schedule-startDate-error" message={errors.startDate} />
        <FieldError id="schedule-startTime-error" message={errors.startTime} />
      </div>
      <div className="form-field">
        <label htmlFor="schedule-endDate">종료</label>
        <div className="inline-row">
          <input
            id="schedule-endDate"
            type="date"
            className="input"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            {...a11y('endDate')}
          />
          {!allDay && (
            <input
              id="schedule-endTime"
              type="time"
              className="input"
              aria-label="종료 시각"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              {...a11y('endTime')}
            />
          )}
        </div>
        <FieldError id="schedule-endDate-error" message={errors.endDate} />
        <FieldError id="schedule-endTime-error" message={errors.endTime} />
      </div>
      {!initial && (
        <>
          <div className="form-field">
            <label htmlFor="schedule-frequency">반복</label>
            <select
              id="schedule-frequency"
              className="input"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as '' | Frequency)}
            >
              <option value="">반복 안 함</option>
              {(Object.keys(FREQUENCY_LABEL) as Frequency[]).map((f) => (
                <option key={f} value={f}>
                  {FREQUENCY_LABEL[f]}
                </option>
              ))}
            </select>
          </div>
          {frequency !== '' && (
            <div className="form-field">
              <label htmlFor="schedule-untilDate">반복 종료일</label>
              <input
                id="schedule-untilDate"
                type="date"
                className="input"
                value={untilDate}
                onChange={(e) => setUntilDate(e.target.value)}
                {...a11y('recurrence.untilDate')}
              />
              <FieldError
                id="schedule-recurrence.untilDate-error"
                message={errors['recurrence.untilDate']}
              />
            </div>
          )}
        </>
      )}
      <FieldError message={errors.form} />
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          <span aria-hidden="true">✓ </span>저장
        </button>
        <button type="button" className="btn" onClick={onDone}>
          취소
        </button>
        {onDelete && (
          <button type="button" className="btn-text" disabled={pending} onClick={onDelete}>
            삭제
          </button>
        )}
      </div>
    </form>
  );
}
