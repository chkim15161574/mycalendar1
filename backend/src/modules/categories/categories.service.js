import { pool, withTransaction } from '../../db/pool.js';
import { notFoundError, validationError } from '../../lib/errors.js';
import { logEvent } from '../../lib/log.js';
import {
  deleteCategory,
  findCategoriesByUser,
  findCategoryById,
  findDefaultCategory,
  insertCategory,
  moveSchedulesToCategory,
  updateCategoryName,
} from './categories.repository.js';

// FR-06, BR-05
export const listCategories = (userId) => findCategoriesByUser(pool, userId);

// FR-06, BR-12: 중복은 DB 23505 → errorHandler 409
export async function createCategory(userId, { name }) {
  const category = await insertCategory(pool, { userId, name });
  logEvent('info', 'category_created', { userId, categoryId: category.id });
  return category;
}

// FR-07, BR-11, BR-12: 성공은 UPDATE 1번. 0행이면 원인 조회
export async function renameCategory(userId, id, { name }) {
  const category = await updateCategoryName(pool, userId, id, name);
  if (category) {
    logEvent('info', 'category_renamed', { userId, categoryId: id });
    return category;
  }
  const existing = await findCategoryById(pool, userId, id);
  logEvent('warn', 'category_rename_rejected', {
    userId,
    categoryId: id,
    reason: existing ? 'default_category' : 'category_not_found',
  });
  if (!existing) throw notFoundError();
  throw validationError({ name: '기본 카테고리는 이름을 바꿀 수 없습니다.' });
}

// FR-07, BR-11, BR-13, NFR-12, ERD 4장: 일정 이동 → 카테고리 삭제를 한 트랜잭션으로
export async function removeCategory(userId, id) {
  const target = await withTransaction(async (client) => {
    const found = await findCategoryById(client, userId, id);
    if (!found || found.isDefault) return found;
    const fallback = await findDefaultCategory(client, userId);
    await moveSchedulesToCategory(client, userId, id, fallback.id);
    await deleteCategory(client, userId, id);
    return found;
  });
  // 로그는 커밋 뒤에만
  if (!target || target.isDefault) {
    logEvent('warn', 'category_delete_rejected', {
      userId,
      categoryId: id,
      reason: target ? 'default_category' : 'category_not_found',
    });
    if (!target) throw notFoundError();
    throw validationError({ id: '기본 카테고리는 삭제할 수 없습니다.' });
  }
  logEvent('info', 'category_deleted', { userId, categoryId: id });
}
