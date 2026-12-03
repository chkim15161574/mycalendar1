import { pool } from '../db/pool.js';
import { unauthorizedError } from '../lib/errors.js';
import { verifyAccessToken } from '../modules/auth/tokens.js';
import { findUserById } from '../modules/users/users.repository.js';

// NFR-08: AT는 Authorization: Bearer 헤더로만 받는다(쿠키는 보지 않음)
const BEARER = /^Bearer (\S+)$/i;

// NFR-07, BR-28, US-03, US-18 E3: 없음·형식 오류·무효·만료·탈퇴 사용자 모두 같은 401
export async function requireAuth(req, res, next) {
  let userId;
  try {
    userId = verifyAccessToken(BEARER.exec(req.headers.authorization ?? '')?.[1]);
  } catch {
    throw unauthorizedError();
  }
  if (!(await findUserById(pool, userId))) throw unauthorizedError();
  req.userId = userId;
  next();
}
