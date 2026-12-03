// FR-17, BR-27, AD-03: 반복 시리즈 행
const INSERT_SERIES = `INSERT INTO recurrence_series (user_id, frequency, until_date) VALUES ($1, $2, $3) RETURNING id`;
const COUNT_IN_SERIES = `SELECT count(*)::int AS n FROM schedules WHERE user_id = $1 AND series_id = $2`;
const DELETE_SCHEDULES_IN_SERIES = `DELETE FROM schedules WHERE user_id = $1 AND series_id = $2`;
const DELETE_SERIES = `DELETE FROM recurrence_series WHERE user_id = $1 AND id = $2 RETURNING id`;

// FR-17: 반환 { id }
export async function insertSeries(db, { userId, frequency, untilDate }) {
  const { rows } = await db.query(INSERT_SERIES, [userId, frequency, untilDate]);
  return rows[0];
}

// BR-27: 시리즈에 남은 회차 수
export async function countSchedulesInSeries(db, userId, seriesId) {
  const { rows } = await db.query(COUNT_IN_SERIES, [userId, seriesId]);
  return rows[0].n;
}

// BR-27, BE-17: 타인·없음은 undefined, 성공은 { id }
export async function deleteSeries(db, userId, id) {
  const { rows } = await db.query(DELETE_SERIES, [userId, id]);
  return rows[0];
}

// BR-27, AD-05, BE-17: 시리즈 전체 삭제 1단계(FK NO ACTION이라 회차 먼저)
export async function deleteSchedulesInSeries(db, userId, seriesId) {
  await db.query(DELETE_SCHEDULES_IN_SERIES, [userId, seriesId]);
}
