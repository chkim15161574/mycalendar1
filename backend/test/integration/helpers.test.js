import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import {
  pool,
  resetDb,
  seedSetS,
  insertUser,
  insertCategory,
  insertSeries,
  U1,
} from '../helpers.js';

beforeEach(resetDb);
after(async () => {
  await resetDb();
  await pool.end();
});

const countOf = async (table) =>
  (await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;
const row = async (sql, params) => (await pool.query(sql, params)).rows[0];

test('PP-09, 사용자 시나리오 1.4: seedSetS inserts set S with deterministic ids', async () => {
  const seed = await seedSetS();
  assert.equal(await countOf('users'), 2);
  assert.equal(await countOf('categories'), 4);
  assert.equal(await countOf('schedules'), 8);
  assert.deepEqual(seed.s, { S1: 1, S2: 2, S3: 3, S4: 4, S5: 5, S6: 6, S7: 7 });
  assert.equal(seed.u2ScheduleId, 8);
  assert.equal(seed.u1.id, 1);
  assert.equal(seed.u2.id, 2);

  const defaults = (
    await pool.query('SELECT user_id, name FROM categories WHERE is_default ORDER BY user_id')
  ).rows;
  assert.deepEqual(defaults, [
    { user_id: 1, name: '기본' },
    { user_id: 2, name: '기본' },
  ]);

  const s2 = await row(`SELECT to_char(start_time, 'HH24:MI') AS t FROM schedules WHERE id = $1`, [
    seed.s.S2,
  ]);
  assert.equal(s2.t, '09:00');
  const s6 = await row('SELECT is_completed FROM schedules WHERE id = $1', [seed.s.S6]);
  assert.equal(s6.is_completed, true);
  const s7 = await row('SELECT start_date, end_date FROM schedules WHERE id = $1', [seed.s.S7]);
  assert.deepEqual(s7, { start_date: '2026-12-07', end_date: '2026-12-08' });
});

test('PP-09: resetDb empties all tables and restarts ids', async () => {
  await seedSetS();
  await resetDb();
  for (const table of ['users', 'categories', 'schedules', 'recurrence_series', 'refresh_tokens']) {
    assert.equal(await countOf(table), 0, table);
  }
  const { s } = await seedSetS();
  assert.equal(s.S1, 1);
});

test('BR-23, PP-09: insertSeries inserts one series and its occurrences with the same series_id', async () => {
  const userId = await insertUser(U1);
  const categoryId = await insertCategory(userId, '기본', true);
  const dates = ['2026-12-03', '2026-12-10', '2026-12-17'];
  const { seriesId, scheduleIds } = await insertSeries({
    userId,
    categoryId,
    frequency: 'WEEKLY',
    untilDate: '2026-12-17',
    title: '자료구조 수업',
    startTime: '09:00',
    endTime: '10:30',
    occurrences: dates.map((d) => ({ startDate: d, endDate: d })),
  });
  assert.equal(scheduleIds.length, 3);
  const rows = (
    await pool.query('SELECT id, series_id, start_date FROM schedules WHERE id = ANY($1)', [
      scheduleIds,
    ])
  ).rows;
  assert.equal(rows.length, 3);
  for (const r of rows) assert.equal(r.series_id, seriesId);
  assert.deepEqual(
    scheduleIds.map((id) => rows.find((r) => r.id === id).start_date),
    dates,
  );
  assert.equal(await countOf('recurrence_series'), 1);
  const series = await row('SELECT frequency, until_date FROM recurrence_series WHERE id = $1', [
    seriesId,
  ]);
  assert.deepEqual(series, { frequency: 'WEEKLY', until_date: '2026-12-17' });
});

test('BR-03: insertUser stores a bcrypt hash, not the password', async () => {
  const id = await insertUser(U1);
  const { password_hash: hash } = await row('SELECT password_hash FROM users WHERE id = $1', [id]);
  assert.notEqual(hash, U1.password);
  assert.equal(await bcrypt.compare(U1.password, hash), true);
});
