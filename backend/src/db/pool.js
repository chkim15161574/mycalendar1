import pg from 'pg';
import config from '../config.js';

// NFR-11, P-05: DATE(OID 1082)는 시간대 변환 없이 'YYYY-MM-DD' 문자열 그대로
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);

// 설계 원칙 5.3, NFR-02
export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: config.dbPoolMax,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
});

// 설계 원칙 5.3, KPI-04: 유휴 연결 오류로 프로세스가 죽지 않게 로그만 (5.5 console 허용 파일 외 예외)
const logPoolError = (err) =>
  console.error(JSON.stringify({ level: 'error', msg: 'pg pool error', code: err.code }));
pool.on('error', logPoolError);

// 설계 원칙 2.1, NFR-12: 연결 대여는 이 함수에서만
export async function withTransaction(fn) {
  const client = await pool.connect();
  // 대여 중에는 pg-pool이 client 'error' 리스너를 떼므로, 끊긴 연결의 늦은 소켓 오류가 프로세스를 죽이지 않게 붙인다
  client.on('error', logPoolError);
  let broken;
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      broken = rollbackErr; // 끊긴 연결은 풀에 돌려놓지 않고 폐기
    }
    throw err;
  } finally {
    if (!broken) client.off('error', logPoolError); // 끊긴 연결은 폐기 뒤에도 늦은 오류가 올 수 있어 유지
    client.release(broken);
  }
}
