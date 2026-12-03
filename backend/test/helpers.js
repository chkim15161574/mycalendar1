import request from 'supertest';
import bcrypt from 'bcrypt';
import app from '../src/app.js';
import config from '../src/config.js';
import { pool } from '../src/db/pool.js';

export { app, pool };
export const api = () => request(app);
export const NOW = '2026-12-03T10:00'; // 사용자 시나리오 1.4 기준 시각
export const U1 = Object.freeze({
  email: 'student@example.com',
  password: 'password123',
  name: '김학생',
});
export const U2 = Object.freeze({
  email: 'worker@example.com',
  password: 'password456',
  name: '이직장',
});

// PP-09: 테스트 DB만 비운다. NODE_ENV=test가 아니면 거부(개발 DB 삭제 방지)
export async function resetDb() {
  if (config.nodeEnv !== 'test') throw new Error('resetDb requires NODE_ENV=test');
  await pool.query('TRUNCATE users RESTART IDENTITY CASCADE');
}

const insertId = async (sql, params) => (await pool.query(sql, params)).rows[0].id;

export async function insertUser({ email, password, name }) {
  const hash = await bcrypt.hash(password, config.bcryptCost);
  return insertId(
    'INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3) RETURNING id',
    [email, hash, name],
  );
}

export function insertCategory(userId, name, isDefault = false) {
  return insertId(
    'INSERT INTO categories (user_id, name, is_default) VALUES ($1, $2, $3) RETURNING id',
    [userId, name, isDefault],
  );
}

export function insertSchedule({
  userId,
  categoryId,
  title,
  description = null,
  startDate,
  endDate,
  startTime = null,
  endTime = null,
  isCompleted = false,
  seriesId = null,
}) {
  return insertId(
    `INSERT INTO schedules
       (user_id, category_id, series_id, title, description, start_date, end_date, start_time, end_time, is_completed)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
    [
      userId,
      categoryId,
      seriesId,
      title,
      description,
      startDate,
      endDate,
      startTime,
      endTime,
      isCompleted,
    ],
  );
}

// BE-07·BE-13용 시리즈·회차 직접 INSERT (회차 계산 안 함, 날짜는 호출자가 준다)
export async function insertSeries({
  userId,
  categoryId,
  frequency,
  untilDate,
  title,
  description = null,
  startTime = null,
  endTime = null,
  occurrences,
}) {
  const seriesId = await insertId(
    'INSERT INTO recurrence_series (user_id, frequency, until_date) VALUES ($1, $2, $3) RETURNING id',
    [userId, frequency, untilDate],
  );
  const scheduleIds = [];
  for (const { startDate, endDate } of occurrences) {
    scheduleIds.push(
      await insertSchedule({
        userId,
        categoryId,
        title,
        description,
        startDate,
        endDate,
        startTime,
        endTime,
        seriesId,
      }),
    );
  }
  return { seriesId, scheduleIds };
}

// 사용자 시나리오 1.4: U1(기본·학교·업무 + 세트 S1~S7), U2(기본 + 일정 1개, US-17 확인용)
export async function seedSetS() {
  const u1Id = await insertUser(U1);
  const u2Id = await insertUser(U2);
  const defaultId = await insertCategory(u1Id, '기본', true);
  const schoolId = await insertCategory(u1Id, '학교');
  const workId = await insertCategory(u1Id, '업무');
  const u2DefaultId = await insertCategory(u2Id, '기본', true);

  const rows = {
    S1: [
      schoolId,
      '기말 프로젝트',
      '2026-12-01',
      '2026-12-05',
      null,
      null,
      false,
      '팀 프로젝트 최종 제출',
    ],
    S2: [workId, '팀 회의', '2026-12-03', '2026-12-03', '09:00', '10:00', false, null],
    S3: [workId, '보고서 제출', '2026-12-02', '2026-12-02', null, null, false, null],
    S4: [defaultId, '치과 예약', '2026-12-03', '2026-12-03', '14:00', '15:00', false, null],
    S5: [defaultId, '독서 모임', '2026-12-04', '2026-12-04', null, null, false, null],
    S6: [schoolId, '과제 1', '2026-11-30', '2026-12-01', null, null, true, null],
    S7: [workId, '워크숍', '2026-12-07', '2026-12-08', '13:00', '12:00', false, null],
  };
  const s = {};
  for (const [
    key,
    [categoryId, title, startDate, endDate, startTime, endTime, isCompleted, description],
  ] of Object.entries(rows)) {
    s[key] = await insertSchedule({
      userId: u1Id,
      categoryId,
      title,
      description,
      startDate,
      endDate,
      startTime,
      endTime,
      isCompleted,
    });
  }
  const u2ScheduleId = await insertSchedule({
    userId: u2Id,
    categoryId: u2DefaultId,
    title: '이직장 일정',
    startDate: '2026-12-03',
    endDate: '2026-12-03',
  });

  return {
    u1: { id: u1Id, ...U1 },
    u2: { id: u2Id, ...U2 },
    categories: { defaultId, schoolId, workId, u2DefaultId },
    s,
    u2ScheduleId,
  };
}

// BE-05 이후 사용. NFR-08: AT는 본문 → auth(Authorization 헤더 값), RT는 cookie('refreshToken=...')
export async function loginAs({ email, password }) {
  const res = await api().post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login failed: ${res.status}`);
  const { accessToken } = res.body;
  const cookie = res.headers['set-cookie'][0].split(';')[0];
  return { accessToken, auth: `Bearer ${accessToken}`, cookie };
}

export async function signupAndLogin(user = U1) {
  const { email, password, name } = user;
  const res = await api().post('/api/auth/signup').send({ email, password, name });
  if (res.status !== 201) throw new Error(`signup failed: ${res.status}`);
  return loginAs(user);
}
