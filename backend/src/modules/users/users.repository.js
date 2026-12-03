const FIND_BY_ID = 'SELECT id FROM users WHERE id = $1';
const FIND_FOR_LOGIN =
  'SELECT id, name, password_hash AS "passwordHash" FROM users WHERE email = $1';
const INSERT_USER =
  'INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3) RETURNING id, name';

// NFR-07, BR-28: 인증 미들웨어의 사용자 존재 확인. 없으면 undefined
export async function findUserById(db, id) {
  const { rows } = await db.query(FIND_BY_ID, [id]);
  return rows[0];
}

// 설계 원칙 3.2: 해시를 반환하는 인증 전용 쿼리
export async function findUserForLogin(db, email) {
  const { rows } = await db.query(FIND_FOR_LOGIN, [email]);
  return rows[0];
}

// FR-01, BR-03: 평문이 아닌 해시만 저장
export async function insertUser(db, { email, passwordHash, name }) {
  const { rows } = await db.query(INSERT_USER, [email, passwordHash, name]);
  return rows[0];
}

const FIND_PROFILE = 'SELECT id, email, name, created_at AS "createdAt" FROM users WHERE id = $1';
const FIND_PASSWORD_HASH = 'SELECT password_hash AS "passwordHash" FROM users WHERE id = $1';
const DELETE_USER = 'DELETE FROM users WHERE id = $1';

// FR-05, BR-04: 해시 제외
export async function findUserProfile(db, id) {
  const { rows } = await db.query(FIND_PROFILE, [id]);
  return rows[0];
}

// 설계 원칙 3.2: 해시를 반환하는 인증 전용 쿼리(탈퇴 비밀번호 확인)
export async function findPasswordHash(db, id) {
  const { rows } = await db.query(FIND_PASSWORD_HASH, [id]);
  return rows[0]?.passwordHash;
}

// BR-28, ERD 4장: categories·schedules·recurrence_series·refresh_tokens는 FK CASCADE
export async function deleteUser(db, id) {
  await db.query(DELETE_USER, [id]);
}

const UPDATE_NAME =
  'UPDATE users SET name = $2 WHERE id = $1 RETURNING id, email, name, created_at AS "createdAt"';
const UPDATE_PASSWORD_HASH = 'UPDATE users SET password_hash = $2 WHERE id = $1';

// FR-05, BR-04: 이름만 변경. 해시 제외
export async function updateUserName(db, id, name) {
  const { rows } = await db.query(UPDATE_NAME, [id, name]);
  return rows[0];
}

// FR-05, BR-03: 해시만 저장
export async function updatePasswordHash(db, id, passwordHash) {
  await db.query(UPDATE_PASSWORD_HASH, [id, passwordHash]);
}
