import { validationError } from '../../lib/errors.js';
import { MAX_LENGTH } from '../../lib/validate.js';

// FR-06, SA-04, PL-04: 앞뒤 공백 제거 후 1~30자, 저장도 제거한 값
export function validateCategoryBody(body) {
  const raw = body?.name;
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (name === '') throw validationError({ name: '카테고리 이름을 입력하세요.' });
  if (name.length > MAX_LENGTH.categoryName)
    throw validationError({
      name: `카테고리 이름은 ${MAX_LENGTH.categoryName}자 이하여야 합니다.`,
    });
  return { name };
}
