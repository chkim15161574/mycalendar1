// 마이그레이션 적용기. config.js를 import하지 않는다(PL-03: JWT 키 없이도 실행 가능해야 함).
// shortcut: 동시 실행 잠금(advisory lock) 없음, 여러 인스턴스가 동시에 migrate하면 추가
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

export const DEFAULT_DIR = fileURLToPath(new URL('../db/migrations/', import.meta.url));

export async function migrate(connectionString, dir = DEFAULT_DIR, log = console.log) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
    );
    const { rows } = await client.query('SELECT filename FROM schema_migrations');
    const applied = new Set(rows.map((r) => r.filename));
    const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

    for (const f of files) {
      if (applied.has(f)) {
        log(`skip ${f}`);
        continue;
      }
      const sql = await readFile(join(dir, f), 'utf8');
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [f]);
        await client.query('COMMIT');
        log(`applied ${f}`);
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // ROLLBACK 실패는 무시하고 원래 오류를 던진다
        }
        log(`failed ${f}`);
        throw err;
      }
    }
  } finally {
    await client.end();
  }
}

if (import.meta.main) {
  const dir = process.argv[2] ?? DEFAULT_DIR;
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is not set');
    process.exitCode = 1;
  } else {
    try {
      await migrate(process.env.DATABASE_URL, dir);
    } catch (err) {
      console.error(`migrate failed: ${err.message}`);
      process.exitCode = 1;
    }
  }
}
