import app from './app.js';
import config from './config.js';
import { pool } from './db/pool.js';
import { deleteExpiredRefreshTokens } from './modules/auth/refreshTokens.repository.js';

export const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // 설계 원칙 5.6: 1시간

// NFR-18: 정리 실패로 서버가 죽지 않게 로그만(오류 메시지는 남기지 않고 code만)
export async function cleanupExpiredTokens(db = pool) {
  try {
    await deleteExpiredRefreshTokens(db);
  } catch (err) {
    console.error(
      JSON.stringify({ level: 'error', msg: 'refresh token cleanup failed', code: err.code }),
    );
  }
}

export function start(port = config.port) {
  const server = app.listen(port, (err) => {
    if (err) throw err; // Express 5는 listen 오류(포트 사용 중 등)를 콜백으로 넘김 → 시작 실패로 종료
    console.log(JSON.stringify({ level: 'info', msg: 'listening', port: server.address().port }));
  });
  cleanupExpiredTokens();
  const timer = setInterval(cleanupExpiredTokens, CLEANUP_INTERVAL_MS).unref();

  // 설계 원칙 5.3: 서버 close 후 pool.end. 리스너를 떼어 두 번째 신호는 기본 동작(강제 종료)
  async function shutdown() {
    process.off('SIGINT', shutdown);
    process.off('SIGTERM', shutdown);
    clearInterval(timer);
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  return { server, timer, shutdown };
}

/* node:coverage ignore next */
if (import.meta.main) start();
