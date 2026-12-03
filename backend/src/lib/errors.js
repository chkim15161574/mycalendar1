// 설계 원칙 3.4
export class AppError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const validationError = (fields) =>
  new AppError(400, 'VALIDATION_FAILED', '입력값을 확인하세요.', fields);

// NFR-07, NFR-18: 토큰 없음·무효·만료·탈퇴 사용자
export const unauthorizedError = () => new AppError(401, 'UNAUTHORIZED', '로그인이 필요합니다.');

// NFR-07: 없는 리소스와 타인 리소스를 구분하지 않음
export const notFoundError = () =>
  new AppError(404, 'NOT_FOUND', '요청한 항목을 찾을 수 없습니다.');
