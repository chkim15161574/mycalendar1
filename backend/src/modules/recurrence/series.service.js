import { withTransaction } from '../../db/pool.js';
import { notFoundError } from '../../lib/errors.js';
import { logEvent } from '../../lib/log.js';
import { deleteSchedulesInSeries, deleteSeries } from './series.repository.js';

// FR-19, BR-27, AD-05, NFR-07, NFR-12: 회차 전부 + 시리즈를 한 트랜잭션으로. 타인·없음은 0행 → 404
export async function removeSeries(userId, id) {
  const deleted = await withTransaction(async (client) => {
    await deleteSchedulesInSeries(client, userId, id);
    return deleteSeries(client, userId, id);
  });
  // 로그는 커밋 뒤에만
  if (!deleted) {
    logEvent('warn', 'series_delete_rejected', {
      userId,
      seriesId: id,
      reason: 'series_not_found',
    });
    throw notFoundError();
  }
  logEvent('info', 'series_deleted', { userId, seriesId: id });
}
