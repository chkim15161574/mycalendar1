import { AppError } from '../lib/errors.js';

// 설계 원칙 3.4, ERD 3.1: 23505 제약 이름 → 409
const UNIQUE_CONFLICTS = {
  users_email_key: ['EMAIL_TAKEN', '이미 가입된 이메일입니다.'],
  categories_user_id_name_key: ['CATEGORY_NAME_TAKEN', '이미 있는 카테고리 이름입니다.'],
};

export function toErrorResponse(err) {
  if (err instanceof AppError) {
    const error = {
      code: err.code,
      message: err.message,
      ...(err.fields && { fields: err.fields }),
    };
    return { status: err.status, body: { error } };
  }
  const conflict = err.code === '23505' && UNIQUE_CONFLICTS[err.constraint];
  if (conflict)
    return { status: 409, body: { error: { code: conflict[0], message: conflict[1] } } };
  // body-parser 오류(잘못된 JSON, 본문 크기 초과 등)
  if (typeof err.type === 'string' && err.status >= 400 && err.status <= 499) {
    return {
      status: 400,
      body: { error: { code: 'VALIDATION_FAILED', message: '입력값을 확인하세요.' } },
    };
  }
  // NFR-16: 내부 메시지·스택 비노출
  return {
    status: 500,
    body: { error: { code: 'INTERNAL_ERROR', message: '서버 오류가 발생했습니다.' } },
  };
}

// eslint-disable-next-line no-unused-vars -- Express는 인자 4개로 오류 핸들러를 구분
export function errorHandler(err, req, res, _next) {
  const { status, body } = toErrorResponse(err);
  if (status >= 500) res.locals.errorStack = err.stack; // 설계 원칙 5.5: 스택은 로그에만
  res.status(status).json(body);
}
