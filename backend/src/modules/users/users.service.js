import bcrypt from 'bcrypt';
import config from '../../config.js';
import { pool, withTransaction } from '../../db/pool.js';
import { AppError, unauthorizedError } from '../../lib/errors.js';
import { logEvent } from '../../lib/log.js';
import {
  deleteUser,
  findPasswordHash,
  findUserProfile,
  updatePasswordHash,
  updateUserName,
} from './users.repository.js';

// PP-05: 401이면 프론트 갱신 인터셉터가 동작하므로 400
const invalidPassword = () =>
  new AppError(400, 'INVALID_PASSWORD', '현재 비밀번호가 올바르지 않습니다.');

// FR-05, BR-04: requireAuth 직후 삭제된 경우만 없음
export async function getMe(userId) {
  const me = await findUserProfile(pool, userId);
  if (!me) throw unauthorizedError();
  return me;
}

// FR-05, BR-04, SA-03: 이메일은 바뀌지 않음
export async function updateMe(userId, { name }) {
  const me = await updateUserName(pool, userId, name);
  if (!me) throw unauthorizedError();
  logEvent('info', 'user_name_updated', { userId });
  return me;
}

// FR-05, BR-03, PA-07, PP-05
export async function changePassword(userId, { currentPassword, newPassword }) {
  const passwordHash = await findPasswordHash(pool, userId);
  if (!passwordHash) throw unauthorizedError();
  if (!(await bcrypt.compare(currentPassword, passwordHash))) {
    logEvent('warn', 'password_change_rejected', { userId, reason: 'invalid_password' });
    throw invalidPassword();
  }
  await updatePasswordHash(pool, userId, await bcrypt.hash(newPassword, config.bcryptCost));
  logEvent('info', 'password_changed', { userId });
}

// FR-20, BR-28, WA-07, NFR-12, 아키텍처 3.6
export async function withdraw(userId, { password }) {
  const passwordHash = await findPasswordHash(pool, userId);
  if (!passwordHash) throw unauthorizedError();
  if (!(await bcrypt.compare(password, passwordHash))) {
    logEvent('warn', 'withdraw_rejected', { userId, reason: 'invalid_password' });
    throw invalidPassword();
  }
  await withTransaction((client) => deleteUser(client, userId));
  logEvent('info', 'user_withdrawn', { userId });
}
