import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrate } from '../../scripts/migrate.js';

const MIGRATIONS_DIR = fileURLToPath(new URL('../../db/migrations/', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../../scripts/migrate.js', import.meta.url));
const DB_NAME = `mycalendar_migrate_${process.pid}_${Date.now()}`;

let tmpUrl;
let tmpDir;
let db;

const withAdmin = async (sql) => {
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  try {
    await admin.query(sql);
  } finally {
    await admin.end();
  }
};

before(async () => {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set (.env.test)');
  await withAdmin(`CREATE DATABASE "${DB_NAME}"`);
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = `/${DB_NAME}`;
  tmpUrl = url.toString();

  tmpDir = await mkdtemp(join(tmpdir(), 'mycalendar-migrate-'));
  await copyFile(join(MIGRATIONS_DIR, '001_init.sql'), join(tmpDir, '001_init.sql'));
  await writeFile(
    join(tmpDir, '999_broken.sql'),
    'CREATE TABLE broken_probe (id integer);\nSELECT * FROM no_such_table;\n',
  );

  db = new pg.Client({ connectionString: tmpUrl });
  await db.connect();
});

after(async () => {
  if (db) await db.end().catch(() => {});
  if (tmpUrl) await withAdmin(`DROP DATABASE IF EXISTS "${DB_NAME}" WITH (FORCE)`);
  if (tmpDir) await rm(tmpDir, { recursive: true, force: true });
});

const appliedFiles = async () =>
  (await db.query('SELECT filename FROM schema_migrations ORDER BY filename')).rows.map(
    (r) => r.filename,
  );

const regclass = async (name) => (await db.query('SELECT to_regclass($1) AS t', [name])).rows[0].t;

const runCli = (args, env) =>
  spawnSync(process.execPath, [SCRIPT, ...args], { env, encoding: 'utf8' });

test('DB-02 설계 원칙 5.4 빈 DB에 001_init.sql 적용·schema_migrations 1행', async () => {
  const logs = [];
  await migrate(tmpUrl, MIGRATIONS_DIR, (l) => logs.push(l));
  assert.deepEqual(logs, ['applied 001_init.sql']);
  assert.deepEqual(await appliedFiles(), ['001_init.sql']);
  assert.notEqual(await regclass('public.users'), null);
});

test('DB-02 재실행 시 아무 파일도 적용하지 않는다', async () => {
  const logs = [];
  await migrate(tmpUrl, MIGRATIONS_DIR, (l) => logs.push(l));
  assert.deepEqual(logs, ['skip 001_init.sql']);
  assert.equal((await appliedFiles()).length, 1);
});

test('DB-02 SQL 오류 파일은 ROLLBACK되고 오류를 던진다', async () => {
  const logs = [];
  await assert.rejects(migrate(tmpUrl, tmpDir, (l) => logs.push(l)));
  assert.ok(logs.includes('skip 001_init.sql'));
  assert.ok(logs.includes('failed 999_broken.sql'));
  assert.equal(await regclass('public.broken_probe'), null);
  assert.deepEqual(await appliedFiles(), ['001_init.sql']);
});

test('DB-02 CLI는 실패 시 종료 코드가 0이 아니고 비밀·SQL을 출력하지 않는다(P-09)', () => {
  const r = runCli([tmpDir], { ...process.env, DATABASE_URL: tmpUrl });
  const out = `${r.stdout}${r.stderr}`;
  assert.notEqual(r.status, 0);
  // 실패 메시지에 출력 원문을 넣지 않는다(접속 문자열 노출 방지)
  assert.ok(!out.includes(tmpUrl), 'CLI output contains the connection string');
  assert.ok(!out.includes('CREATE TABLE broken_probe'), 'CLI output contains SQL text');
  assert.ok(out.includes('migrate failed'), 'CLI output lacks "migrate failed"');
});

test('DB-02 CLI는 DATABASE_URL이 없으면 종료 코드 1', () => {
  const env = { ...process.env };
  delete env.DATABASE_URL;
  const r = runCli([tmpDir], env);
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes('DATABASE_URL is not set'));
});

test('DB-02 CLI 성공 시 종료 코드 0', () => {
  const r = runCli([MIGRATIONS_DIR], { ...process.env, DATABASE_URL: tmpUrl });
  assert.equal(r.status, 0);
  assert.ok(r.stdout.includes('skip 001_init.sql'));
});
