const INSERT_CATEGORY =
  'INSERT INTO categories (user_id, name, is_default) VALUES ($1, $2, $3) RETURNING id, name, is_default AS "isDefault"';

// BR-10: 가입 시 기본 카테고리 생성에 사용
export async function insertCategory(db, { userId, name, isDefault = false }) {
  const { rows } = await db.query(INSERT_CATEGORY, [userId, name, isDefault]);
  return rows[0];
}

const FIND_BY_USER =
  'SELECT id, name, is_default AS "isDefault" FROM categories WHERE user_id = $1 ORDER BY is_default DESC, id';
const FIND_BY_ID =
  'SELECT id, name, is_default AS "isDefault" FROM categories WHERE user_id = $1 AND id = $2';

// FR-06, BR-05, PL-05: 기본 먼저, 이후 id 순
export async function findCategoriesByUser(db, userId) {
  const { rows } = await db.query(FIND_BY_USER, [userId]);
  return rows;
}

// BR-18, PP-06: 타인·없는 카테고리는 undefined (BE-11에서 사용)
export async function findCategoryById(db, userId, id) {
  const { rows } = await db.query(FIND_BY_ID, [userId, id]);
  return rows[0];
}

const FIND_DEFAULT =
  'SELECT id, name, is_default AS "isDefault" FROM categories WHERE user_id = $1 AND is_default';

// BR-09, BR-10: 사용자당 1개(categories_one_default_per_user_uq)
export async function findDefaultCategory(db, userId) {
  const { rows } = await db.query(FIND_DEFAULT, [userId]);
  return rows[0];
}

const UPDATE_NAME =
  'UPDATE categories SET name = $3 WHERE user_id = $1 AND id = $2 AND NOT is_default RETURNING id, name, is_default AS "isDefault"';

// FR-07, BR-11, BR-12: 기본·타인·없음은 undefined, 중복은 23505 → 409
export async function updateCategoryName(db, userId, id, name) {
  const { rows } = await db.query(UPDATE_NAME, [userId, id, name]);
  return rows[0];
}

const MOVE_SCHEDULES =
  'UPDATE schedules SET category_id = $3 WHERE user_id = $1 AND category_id = $2';

// BR-13: 회차 포함 소속 일정 이동(일정 수 불변, updated_at 건드리지 않음 ERD-04)
export async function moveSchedulesToCategory(db, userId, fromId, toId) {
  await db.query(MOVE_SCHEDULES, [userId, fromId, toId]);
}

const DELETE_CATEGORY = 'DELETE FROM categories WHERE user_id = $1 AND id = $2 AND NOT is_default';

// BR-13, ERD 4장: 이동 뒤에 호출
export async function deleteCategory(db, userId, id) {
  await db.query(DELETE_CATEGORY, [userId, id]);
}
