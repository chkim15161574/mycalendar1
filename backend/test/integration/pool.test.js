import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import config from '../../src/config.js';
import { pool, withTransaction } from '../../src/db/pool.js';
import { toErrorResponse } from '../../src/middleware/errorHandler.js';

let seq = 0;
const uniqueEmail = () => `pool-${process.pid}-${Date.now()}-${seq++}@example.com`;
const countUsers = async (email) =>
  (await pool.query('SELECT count(*)::int AS n FROM users WHERE email = $1', [email])).rows[0].n;
const insertUser = (db, email) =>
  db.query("INSERT INTO users (email, password_hash, name) VALUES ($1, 'x', 'x') RETURNING id", [
    email,
  ]);

after(() => pool.end());

test('NFR-11, DB-03, P-05: DATE comes back as the same string in any session TimeZone, rollback leaves nothing', async () => {
  const email = uniqueEmail();
  const sentinel = new Error('sentinel');
  const readStart = async (client, id) =>
    (await client.query('SELECT start_date AS "startDate" FROM schedules WHERE id = $1', [id]))
      .rows[0].startDate;

  await assert.rejects(
    withTransaction(async (client) => {
      await client.query("SET LOCAL TimeZone = 'Pacific/Kiritimati'");
      const userId = (await insertUser(client, email)).rows[0].id;
      const categoryId = (
        await client.query(
          "INSERT INTO categories (user_id, name, is_default) VALUES ($1, '기본', true) RETURNING id",
          [userId],
        )
      ).rows[0].id;
      const scheduleId = (
        await client.query(
          `INSERT INTO schedules (user_id, category_id, title, start_date, end_date)
           VALUES ($1, $2, 't', '2026-12-03', '2026-12-03') RETURNING id`,
          [userId, categoryId],
        )
      ).rows[0].id;
      assert.equal(await readStart(client, scheduleId), '2026-12-03');
      await client.query("SET LOCAL TimeZone = 'America/Adak'");
      assert.equal(await readStart(client, scheduleId), '2026-12-03');
      throw sentinel;
    }),
    (err) => err === sentinel,
  );
  assert.equal(await countUsers(email), 0);
});

test('NFR-12: withTransaction commits and returns the callback result', async () => {
  const email = uniqueEmail();
  const id = await withTransaction(async (client) => (await insertUser(client, email)).rows[0].id);
  try {
    assert.equal(typeof id, 'number');
    assert.equal(await countUsers(email), 1);
  } finally {
    await pool.query('DELETE FROM users WHERE id = $1', [id]);
  }
});

test('BR-02, NFR-16: real 23505 on users_email_key maps to 409 EMAIL_TAKEN and rolls back', async () => {
  const email = uniqueEmail();
  let caught;
  await assert.rejects(
    withTransaction(async (client) => {
      await insertUser(client, email);
      await insertUser(client, email);
    }),
    (err) => {
      caught = err;
      return err.code === '23505';
    },
  );
  const { status, body } = toErrorResponse(caught);
  assert.equal(status, 409);
  assert.equal(body.error.code, 'EMAIL_TAKEN');
  assert.equal(await countUsers(email), 0);
});

test('NFR-02, 설계 원칙 5.3: failed ROLLBACK on a dead connection rethrows the original error and pool recovers', async (t) => {
  t.mock.method(console, 'error', () => {});
  await assert.rejects(
    withTransaction((client) => client.query('SELECT pg_terminate_backend(pg_backend_pid())')),
    (err) => err.code === '57P01',
  );
  const { rows } = await pool.query('SELECT 1 AS one');
  assert.equal(rows[0].one, 1);
});

test('NFR-02: all clients are returned to the pool after transactions', () => {
  assert.equal(pool.idleCount, pool.totalCount);
  assert.equal(pool.waitingCount, 0);
});

test('NFR-02, 설계 원칙 5.3: pool error event is logged once and does not throw', (t) => {
  const log = t.mock.method(console, 'error', () => {});
  assert.doesNotThrow(() => pool.emit('error', Object.assign(new Error('x'), { code: '57P01' })));
  assert.equal(log.mock.callCount(), 1);
});

test('NFR-02: pool options come from config with fixed timeouts', () => {
  assert.equal(pool.options.max, config.dbPoolMax);
  assert.equal(pool.options.connectionTimeoutMillis, 5000);
  assert.equal(pool.options.idleTimeoutMillis, 30000);
});
