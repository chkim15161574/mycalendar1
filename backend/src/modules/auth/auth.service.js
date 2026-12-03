import bcrypt from 'bcrypt';
import config from '../../config.js';
import { pool, withTransaction } from '../../db/pool.js';
import { AppError, unauthorizedError } from '../../lib/errors.js';
import { logEvent } from '../../lib/log.js';
import { findUserForLogin, insertUser } from '../users/users.repository.js';
import { insertCategory } from '../categories/categories.repository.js';
import {
  deleteRefreshToken,
  findRefreshToken,
  insertRefreshToken,
} from './refreshTokens.repository.js';
import { hashToken, signAccessToken, signRefreshToken, verifyRefreshToken } from './tokens.js';

const DEFAULT_CATEGORY_NAME = '기본'; // BR-10
// NFR-08: 없는 이메일도 bcrypt 비교를 거쳐 응답 시간으로 존재 여부가 드러나지 않게
const DUMMY_HASH = await bcrypt.hash('dummy-password', config.bcryptCost);

const loginFailed = () =>
  new AppError(401, 'UNAUTHORIZED', '이메일 또는 비밀번호가 올바르지 않습니다.');

// FR-01, BR-02, BR-03, BR-10, PA-06, NFR-12
export async function signup({ email, password, name }) {
  const passwordHash = await bcrypt.hash(password, config.bcryptCost); // 트랜잭션 밖에서 계산
  const user = await withTransaction(async (client) => {
    const row = await insertUser(client, { email: email.toLowerCase(), passwordHash, name });
    await insertCategory(client, { userId: row.id, name: DEFAULT_CATEGORY_NAME, isDefault: true });
    return { id: row.id, name: row.name };
  });
  logEvent('info', 'signup', { userId: user.id }); // COMMIT 뒤에만 남김
  return user;
}

// FR-02, NFR-08, PP-08, 아키텍처 3.1
export async function login({ email, password }) {
  const user = await findUserForLogin(pool, email.toLowerCase());
  const isMatch = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !isMatch) {
    logEvent('warn', 'login_failed', { userId: user?.id });
    throw loginFailed();
  }
  const accessToken = signAccessToken(user.id);
  const refreshToken = signRefreshToken(user.id);
  await insertRefreshToken(pool, {
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    ttlSec: config.refreshTokenTtlSec,
  });
  logEvent('info', 'login', { userId: user.id });
  return { user: { id: user.id, name: user.name }, accessToken, refreshToken };
}

// FR-21, NFR-18, PA-03, BR-29, 아키텍처 3.2: AT만 재발급
export async function refreshAccessToken(refreshToken) {
  let userId;
  try {
    userId = verifyRefreshToken(refreshToken);
  } catch {
    logEvent('warn', 'token_refresh_failed', { reason: 'invalid' });
    throw unauthorizedError();
  }
  if (!(await findRefreshToken(pool, { userId, tokenHash: hashToken(refreshToken) }))) {
    logEvent('warn', 'token_refresh_failed', { userId, reason: 'revoked' });
    throw unauthorizedError();
  }
  logEvent('info', 'token_refreshed', { userId });
  return signAccessToken(userId);
}

// FR-03, NFR-18, 설계 원칙 5.2: AT 불필요. RT가 없거나 무효여도 실패하지 않음
export async function logout(refreshToken) {
  let userId;
  try {
    userId = verifyRefreshToken(refreshToken);
  } catch {
    // 없음·무효·만료: 지울 행을 특정할 수 없으니 쿠키 삭제만
  }
  if (userId) await deleteRefreshToken(pool, { userId, tokenHash: hashToken(refreshToken) });
  logEvent('info', 'logout', { userId });
}
