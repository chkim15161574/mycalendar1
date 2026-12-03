import { ApiError } from '../../api/client';

export type ScheduleErrors = Partial<
  Record<
    | 'title'
    | 'description'
    | 'categoryId'
    | 'startDate'
    | 'endDate'
    | 'startTime'
    | 'endTime'
    | 'recurrence.untilDate'
    | 'form',
    string
  >
>;

// 서버(schedules.validate.js)와 동일 문구. 길이 검사는 서버 fields에 맡긴다.
export function validateSchedule(v: {
  title: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  frequency?: string;
  untilDate?: string;
}): ScheduleErrors {
  const errors: ScheduleErrors = {};
  if (v.title.trim() === '') errors.title = '제목을 입력하세요.';
  if (v.startDate === '') errors.startDate = '시작일을 입력하세요.';
  if (v.endDate === '') errors.endDate = '종료일을 입력하세요.';
  if ((v.startTime === '') !== (v.endTime === '')) {
    errors[v.startTime === '' ? 'startTime' : 'endTime'] = '시작·종료 시각은 둘 다 입력하세요.';
  } else if (v.startDate !== '' && v.endDate !== '') {
    const start = `${v.startDate}T${v.startTime || '00:00'}`;
    const end = `${v.endDate}T${v.endTime || '00:00'}`;
    if (end < start) errors.endDate = '종료 시점은 시작 시점보다 같거나 늦어야 합니다.';
  }
  if (v.frequency) {
    if (!v.untilDate) errors['recurrence.untilDate'] = '반복 종료일을 입력하세요.';
    else if (v.startDate !== '' && v.untilDate < v.startDate)
      errors['recurrence.untilDate'] = '반복 종료일은 시작일보다 같거나 늦어야 합니다.';
  }
  return errors;
}

export function toScheduleErrors(err: unknown): ScheduleErrors {
  if (!(err instanceof ApiError)) return { form: '서버 오류가 발생했습니다.' };
  if (err.fields) return err.fields;
  return { form: err.message };
}
