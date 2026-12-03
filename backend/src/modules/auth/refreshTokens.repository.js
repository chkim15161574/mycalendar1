// NFR-18, 설계 원칙 5.6: 시스템 정리 작업이라 user_id 조건 없음(3.5 예외)
const DELETE_EXPIRED = 'DELETE FROM refresh_tokens WHERE expires_at < now()';

export async function deleteExpiredRefreshTokens(db) {
  const { rowCount } = await db.query(DELETE_EXPIRED);
  return rowCount;
}

// PP-08: 원문이 아닌 해시만. 같은 초 재로그인은 같은 토큰이라 행을 공유
const INSERT =
  'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, now() + make_interval(secs => $3)) ON CONFLICT (token_hash) DO NOTHING';

export async function insertRefreshToken(db, { userId, tokenHash, ttlSec }) {
  await db.query(INSERT, [userId, tokenHash, ttlSec]);
}

// NFR-18, PA-03: 서명이 맞아도 로그아웃·탈퇴로 지워졌거나 만료된 행이면 거부
const FIND =
  'SELECT user_id AS "userId" FROM refresh_tokens WHERE user_id = $1 AND token_hash = $2 AND expires_at > now()';
const DELETE_ONE = 'DELETE FROM refresh_tokens WHERE user_id = $1 AND token_hash = $2';

export async function findRefreshToken(db, { userId, tokenHash }) {
  const { rows } = await db.query(FIND, [userId, tokenHash]);
  return rows[0];
}

// FR-03, US-04
export async function deleteRefreshToken(db, { userId, tokenHash }) {
  await db.query(DELETE_ONE, [userId, tokenHash]);
}
