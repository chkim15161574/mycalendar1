import { pool, withTransaction } from '../../db/pool.js';
import { notFoundError } from '../../lib/errors.js';
import { logEvent } from '../../lib/log.js';
import { findCategoryById, findDefaultCategory } from '../categories/categories.repository.js';
import { buildOccurrences } from '../recurrence/occurrences.js';
import {
  countSchedulesInSeries,
  deleteSeries,
  insertSeries,
} from '../recurrence/series.repository.js';
import {
  deleteScheduleById,
  findScheduleById,
  findSchedules,
  insertOccurrences,
  insertSchedule,
  updateCompletion,
  updateSchedule,
} from './schedules.repository.js';
import { getStatus } from './status.js';

// BR-09, BR-18, PP-06: 미지정이면 기본 카테고리, 지정하면 본인 것만. 없으면 undefined
const resolveCategory = (userId, categoryId) =>
  categoryId === null
    ? findDefaultCategory(pool, userId)
    : findCategoryById(pool, userId, categoryId);

// FR-08, FR-17, BR-06~09, BR-18, BR-22
export async function createSchedule(userId, input) {
  const category = await resolveCategory(userId, input.categoryId);
  if (!category) {
    logEvent('warn', 'schedule_create_rejected', {
      userId,
      categoryId: input.categoryId,
      reason: 'category_not_found',
    });
    throw notFoundError();
  }
  if (input.recurrence) return createSeries(userId, input, category.id);
  const { id } = await insertSchedule(pool, { ...input, userId, categoryId: category.id });
  logEvent('info', 'schedule_created', { userId, scheduleId: id, categoryId: category.id });
  return findScheduleById(pool, userId, id);
}

// FR-17, FR-18, BR-23~25, NFR-06: 시리즈 1행과 회차 일괄을 한 트랜잭션으로
async function createSeries(userId, input, categoryId) {
  const { frequency, untilDate } = input.recurrence;
  let occurrences;
  try {
    occurrences = buildOccurrences({
      startDate: input.startDate,
      endDate: input.endDate,
      frequency,
      untilDate,
    });
  } catch (err) {
    logEvent('warn', 'schedule_create_rejected', {
      userId,
      categoryId,
      reason: 'too_many_occurrences',
    });
    throw err; // 400 fields['recurrence.untilDate'] (BR-25)
  }
  const { seriesId, scheduleIds } = await withTransaction(async (client) => {
    const { id: seriesId } = await insertSeries(client, { userId, frequency, untilDate });
    const scheduleIds = await insertOccurrences(client, {
      ...input,
      userId,
      categoryId,
      seriesId,
      starts: occurrences.map((o) => o.startDate),
      ends: occurrences.map((o) => o.endDate),
    });
    return { seriesId, scheduleIds };
  });
  logEvent('info', 'schedule_series_created', { userId, seriesId, categoryId });
  return { seriesId, frequency, untilDate, occurrenceCount: scheduleIds.length, scheduleIds };
}

// FR-12, FR-13, PP-01, BR-19: 상태는 now가 있을 때만 계산·필터
export async function listSchedules(userId, { now, from, to, categoryId, status }) {
  const rows = await findSchedules(pool, userId, { from, to, categoryId });
  if (!now) return rows;
  const withStatus = rows.map((r) => ({ ...r, status: getStatus(r, now) }));
  return status ? withStatus.filter((r) => r.status === status) : withStatus;
}

// FR-09, BR-05, PP-13, NFR-07
export async function getSchedule(userId, id) {
  const schedule = await findScheduleById(pool, userId, id);
  if (!schedule) {
    logEvent('warn', 'schedule_get_rejected', {
      userId,
      scheduleId: id,
      reason: 'schedule_not_found',
    });
    throw notFoundError();
  }
  return schedule;
}

// FR-09, BR-18, BR-26, SA-05: 이 행만 교체, 시리즈 소속 유지
export async function editSchedule(userId, id, input) {
  const category = await resolveCategory(userId, input.categoryId);
  if (!category) {
    logEvent('warn', 'schedule_update_rejected', {
      userId,
      scheduleId: id,
      categoryId: input.categoryId,
      reason: 'category_not_found',
    });
    throw notFoundError();
  }
  if (!(await updateSchedule(pool, userId, id, { ...input, categoryId: category.id }))) {
    logEvent('warn', 'schedule_update_rejected', {
      userId,
      scheduleId: id,
      reason: 'schedule_not_found',
    });
    throw notFoundError();
  }
  logEvent('info', 'schedule_updated', { userId, scheduleId: id, categoryId: category.id });
  return findScheduleById(pool, userId, id);
}

// FR-10, FR-19, BR-16, BR-27, AD-03: 이 회차만 삭제, 마지막 회차면 시리즈도 삭제
export async function deleteSchedule(userId, id) {
  // shortcut: 동시 삭제 시 빈 시리즈가 남을 수 있음, 필요하면 recurrence_series 행을 FOR UPDATE로 먼저 잠근다
  const deleted = await withTransaction(async (client) => {
    const row = await deleteScheduleById(client, userId, id);
    if (!row) return undefined;
    const seriesDeleted =
      row.seriesId !== null &&
      (await countSchedulesInSeries(client, userId, row.seriesId)) === 0 &&
      Boolean(await deleteSeries(client, userId, row.seriesId));
    return { seriesId: row.seriesId, seriesDeleted };
  });
  // 로그는 커밋 뒤에만
  if (!deleted) {
    logEvent('warn', 'schedule_delete_rejected', {
      userId,
      scheduleId: id,
      reason: 'schedule_not_found',
    });
    throw notFoundError();
  }
  logEvent('info', 'schedule_deleted', { userId, scheduleId: id });
  if (deleted.seriesDeleted) {
    logEvent('info', 'schedule_series_deleted', { userId, seriesId: deleted.seriesId });
  }
}

// FR-11, FR-19, BR-14, BR-15, BR-26: 이 회차만, 멱등
export async function setCompletion(userId, id, isCompleted) {
  if (!(await updateCompletion(pool, userId, id, isCompleted))) {
    logEvent('warn', 'schedule_completion_rejected', {
      userId,
      scheduleId: id,
      reason: 'schedule_not_found',
    });
    throw notFoundError();
  }
  logEvent('info', 'schedule_completion_updated', { userId, scheduleId: id });
  return findScheduleById(pool, userId, id);
}
