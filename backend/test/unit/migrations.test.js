import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const MIGRATION = new URL('../../db/migrations/001_init.sql', import.meta.url);
const SCHEMA = new URL('../../schema.sql', import.meta.url);

// 각 테스트 안에서 읽어 파일이 없을 때 테스트 실패로 보고되게 한다
const readRaw = () => readFileSync(MIGRATION, 'utf8');
const readSql = () => readRaw().replace(/--.*$/gm, '');

const CONSTRAINTS = [
  'users_pkey',
  'users_email_key',
  'users_email_lower_chk',
  'categories_pkey',
  'categories_user_id_fkey',
  'categories_user_id_name_key',
  'recurrence_series_pkey',
  'recurrence_series_user_id_fkey',
  'recurrence_series_frequency_chk',
  'schedules_pkey',
  'schedules_user_id_fkey',
  'schedules_category_id_fkey',
  'schedules_series_id_fkey',
  'schedules_time_pair_chk',
  'schedules_period_chk',
  'refresh_tokens_pkey',
  'refresh_tokens_user_id_fkey',
  'refresh_tokens_token_hash_key',
];

// 이름: [테이블, 컬럼, UNIQUE 여부, WHERE 조건]
const INDEXES = {
  categories_one_default_per_user_uq: ['categories', 'user_id', true, 'is_default'],
  schedules_user_id_start_date_idx: [
    'schedules',
    'user_id, start_date, end_date',
    false,
    undefined,
  ],
  schedules_category_id_idx: ['schedules', 'category_id', false, undefined],
  schedules_series_id_idx: ['schedules', 'series_id', false, undefined],
  recurrence_series_user_id_idx: ['recurrence_series', 'user_id', false, undefined],
  refresh_tokens_user_id_idx: ['refresh_tokens', 'user_id', false, undefined],
  refresh_tokens_expires_at_idx: ['refresh_tokens', 'expires_at', false, undefined],
};

const FK_ON_DELETE = {
  categories_user_id_fkey: 'CASCADE',
  recurrence_series_user_id_fkey: 'CASCADE',
  schedules_user_id_fkey: 'CASCADE',
  refresh_tokens_user_id_fkey: 'CASCADE',
  schedules_category_id_fkey: 'NO ACTION',
  schedules_series_id_fkey: 'NO ACTION',
};

// [컬럼, 타입, NOT NULL]
const COLUMNS = {
  users: [
    ['id', 'integer', true],
    ['email', 'text', true],
    ['password_hash', 'text', true],
    ['name', 'text', true],
    ['created_at', 'timestamptz', true],
  ],
  categories: [
    ['id', 'integer', true],
    ['user_id', 'integer', true],
    ['name', 'text', true],
    ['is_default', 'boolean', true],
  ],
  recurrence_series: [
    ['id', 'integer', true],
    ['user_id', 'integer', true],
    ['frequency', 'text', true],
    ['until_date', 'date', true],
    ['created_at', 'timestamptz', true],
  ],
  schedules: [
    ['id', 'integer', true],
    ['user_id', 'integer', true],
    ['category_id', 'integer', true],
    ['series_id', 'integer', false],
    ['title', 'text', true],
    ['description', 'text', false],
    ['start_date', 'date', true],
    ['end_date', 'date', true],
    ['start_time', 'time', false],
    ['end_time', 'time', false],
    ['is_completed', 'boolean', true],
    ['created_at', 'timestamptz', true],
    ['updated_at', 'timestamptz', true],
  ],
  refresh_tokens: [
    ['id', 'integer', true],
    ['user_id', 'integer', true],
    ['token_hash', 'text', true],
    ['expires_at', 'timestamptz', true],
  ],
};

function parseTables(sql) {
  const tables = {};
  for (const [, name, body] of sql.matchAll(/CREATE TABLE (\w+) \(([\s\S]*?)\n\);/g)) {
    tables[name] = body
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '' && !line.startsWith('CONSTRAINT'));
  }
  return tables;
}

test('ERD-06 NFR-10 제약 18개가 ERD 3.1 이름 그대로 있다', () => {
  const names = [...readSql().matchAll(/CONSTRAINT (\w+)/g)].map((m) => m[1]);
  assert.deepEqual(names.sort(), [...CONSTRAINTS].sort());
});

test('NFR-03 ERD 3.2 인덱스 7개 이름·테이블·컬럼·UNIQUE 여부가 일치한다', () => {
  const re = /CREATE (UNIQUE )?INDEX (\w+)\s+ON (\w+) \(([^)]+)\)(?: WHERE (\w+))?;/g;
  const indexes = {};
  for (const [, unique, name, table, cols, where] of readSql().matchAll(re)) {
    indexes[name] = [table, cols, unique !== undefined, where];
  }
  assert.deepEqual(indexes, INDEXES);
});

test('ERD-07 BR-28 FK ON DELETE 동작이 일치한다', () => {
  const re = /CONSTRAINT (\w+)\s+FOREIGN KEY .*? ON DELETE (CASCADE|NO ACTION)/g;
  const fks = Object.fromEntries([...readSql().matchAll(re)].map((m) => [m[1], m[2]]));
  assert.deepEqual(fks, FK_ON_DELETE);
});

test('PP-10 모든 PK가 integer GENERATED ALWAYS AS IDENTITY다', () => {
  const sql = readSql();
  const tables = parseTables(sql);
  for (const table of Object.keys(COLUMNS)) {
    assert.ok(tables[table], `${table} 테이블이 없다`);
    assert.match(tables[table][0], /^id\s+integer GENERATED ALWAYS AS IDENTITY,$/, table);
    assert.match(sql, new RegExp(`CONSTRAINT ${table}_pkey\\s+PRIMARY KEY \\(id\\)`), table);
  }
  assert.equal(sql.match(/GENERATED ALWAYS AS IDENTITY/g)?.length, 5);
});

test('ERD 2장 테이블 5개의 컬럼명·타입·NOT NULL이 순서까지 일치한다', () => {
  const columns = {};
  for (const [table, lines] of Object.entries(parseTables(readSql()))) {
    columns[table] = lines.map((line) => {
      const [, name, type, rest] = line.match(/^(\w+)\s+(\w+)(.*)$/);
      return [name, type, /NOT NULL|GENERATED ALWAYS AS IDENTITY/.test(rest)];
    });
  }
  assert.deepEqual(columns, COLUMNS);
});

test('설계 원칙 5.4 BEGIN/COMMIT·schema_migrations가 없다', () => {
  // 원문 기준 문장 시작의 BEGIN/COMMIT만 본다(주석의 언급은 허용)
  assert.doesNotMatch(readRaw(), /^\s*(BEGIN|COMMIT)\b/im);
  assert.doesNotMatch(readSql(), /schema_migrations/i);
});

test('PL-01 backend/schema.sql이 없고 001_init.sql에 schema.sql 문자열이 없다', () => {
  assert.equal(existsSync(SCHEMA), false);
  assert.ok(!readRaw().includes('schema.sql'), '001_init.sql에 schema.sql 언급이 남아 있다');
});
