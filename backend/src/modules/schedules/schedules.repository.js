// 설계 원칙 3.2, PP-13: 응답 열 목록 한 곳(BE-12 목록도 재사용). 시각은 HH:mm, 단일 일정은 seriesId·frequency null
const COLUMNS = `s.id, s.category_id AS "categoryId", s.series_id AS "seriesId", r.frequency,
  s.title, s.description, s.start_date AS "startDate", s.end_date AS "endDate",
  to_char(s.start_time, 'HH24:MI') AS "startTime", to_char(s.end_time, 'HH24:MI') AS "endTime",
  s.is_completed AS "isCompleted", s.created_at AS "createdAt", s.updated_at AS "updatedAt"`;

const FIND_BY_ID = `SELECT ${COLUMNS}
  FROM schedules s LEFT JOIN recurrence_series r ON r.id = s.series_id
  WHERE s.user_id = $1 AND s.id = $2`;

const INSERT_SCHEDULE = `INSERT INTO schedules
  (user_id, category_id, title, description, start_date, end_date, start_time, end_time)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`;

// ERD-04: updated_at은 트리거 없이 여기서 갱신. series_id·is_completed는 유지(BR-26, SA-05)
const UPDATE_SCHEDULE = `UPDATE schedules
  SET category_id = $3, title = $4, description = $5, start_date = $6, end_date = $7,
      start_time = $8, end_time = $9, updated_at = now()
  WHERE user_id = $1 AND id = $2 RETURNING id`;

// FR-08: 단일 일정. 반환 { id }
export async function insertSchedule(
  db,
  { userId, categoryId, title, description, startDate, endDate, startTime, endTime },
) {
  const { rows } = await db.query(INSERT_SCHEDULE, [
    userId,
    categoryId,
    title,
    description,
    startDate,
    endDate,
    startTime,
    endTime,
  ]);
  return rows[0];
}

// FR-09, BR-05, NFR-07: 타인·없음은 undefined
export async function findScheduleById(db, userId, id) {
  const { rows } = await db.query(FIND_BY_ID, [userId, id]);
  return rows[0];
}

// FR-09, BR-05: 타인·없음은 undefined, 성공은 { id }
export async function updateSchedule(
  db,
  userId,
  id,
  { categoryId, title, description, startDate, endDate, startTime, endTime },
) {
  const { rows } = await db.query(UPDATE_SCHEDULE, [
    userId,
    id,
    categoryId,
    title,
    description,
    startDate,
    endDate,
    startTime,
    endTime,
  ]);
  return rows[0];
}

// BE-12, PL-05, PP-01: 상태 조건 없음(JS getStatus만), 기간 겹침·카테고리만 DB에서
const FIND_LIST = `SELECT ${COLUMNS}, c.name AS "categoryName"
  FROM schedules s
  JOIN categories c ON c.id = s.category_id
  LEFT JOIN recurrence_series r ON r.id = s.series_id
  WHERE s.user_id = $1
    AND ($2::date IS NULL OR (s.start_date <= $3::date AND s.end_date >= $2::date))
    AND ($4::int IS NULL OR s.category_id = $4)
  ORDER BY s.start_date, s.start_time NULLS FIRST, s.id`;

// BE-16, NFR-06, NFR-12: 회차 수와 무관하게 1문장. INSERT…SELECT라 스칼라는 모두 캐스팅
const INSERT_OCCURRENCES = `INSERT INTO schedules
  (user_id, category_id, series_id, title, description, start_date, end_date, start_time, end_time)
  SELECT $1::int, $2::int, $3::int, $4::text, $5::text, o.start_date, o.end_date, $6::time, $7::time
  FROM unnest($8::date[], $9::date[]) AS o(start_date, end_date)
  RETURNING id`;

// BE-13
const DELETE_SCHEDULE = `DELETE FROM schedules WHERE user_id = $1 AND id = $2 RETURNING series_id AS "seriesId"`;

// BE-14, ERD-04
const UPDATE_COMPLETION = `UPDATE schedules SET is_completed = $3, updated_at = now() WHERE user_id = $1 AND id = $2 RETURNING id`;

// FR-12, FR-13, PP-01: from·to·categoryId는 없으면 null
export async function findSchedules(db, userId, { from, to, categoryId }) {
  const { rows } = await db.query(FIND_LIST, [userId, from, to, categoryId]);
  return rows;
}

// FR-17, FR-18: 회차 일괄 등록. 반환 id 배열(순서 보장 없음)
export async function insertOccurrences(
  db,
  { userId, categoryId, seriesId, title, description, startTime, endTime, starts, ends },
) {
  const { rows } = await db.query(INSERT_OCCURRENCES, [
    userId,
    categoryId,
    seriesId,
    title,
    description ?? null,
    startTime,
    endTime,
    starts,
    ends,
  ]);
  return rows.map((r) => r.id);
}

// FR-10, BR-16: 타인·없음은 undefined, 성공은 { seriesId }
export async function deleteScheduleById(db, userId, id) {
  const { rows } = await db.query(DELETE_SCHEDULE, [userId, id]);
  return rows[0];
}

// FR-11, BR-14: 타인·없음은 undefined, 성공은 { id }
export async function updateCompletion(db, userId, id, isCompleted) {
  const { rows } = await db.query(UPDATE_COMPLETION, [userId, id, isCompleted]);
  return rows[0];
}
