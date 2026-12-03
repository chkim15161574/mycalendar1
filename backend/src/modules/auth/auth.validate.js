import { validationError } from '../../lib/errors.js';
import { MAX_LENGTH, isNonEmptyString } from '../../lib/validate.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isBlank = (v) => v === undefined || v === null || v === '';
const isFilled = (v) => typeof v === 'string' && v !== '';

// FR-01, NFR-09, PA-07, PL-04: 형식만 검사. 정규화는 service(PA-06)
export function validateSignupBody(body) {
  const { email, password, name } = isObject(body) ? body : {};
  const fields = {};
  if (isBlank(email)) fields.email = '이메일을 입력하세요.';
  else if (
    typeof email !== 'string' ||
    email.length > MAX_LENGTH.email ||
    !EMAIL_PATTERN.test(email)
  )
    fields.email = '이메일 형식이 올바르지 않습니다.';
  if (isBlank(password)) fields.password = '비밀번호를 입력하세요.';
  else if (typeof password !== 'string' || password.length < 8)
    fields.password = '비밀번호는 8자 이상이어야 합니다.';
  if (typeof name === 'string' && name.length > MAX_LENGTH.userName)
    fields.name = `이름은 ${MAX_LENGTH.userName}자 이하여야 합니다.`;
  else if (!isNonEmptyString(name, MAX_LENGTH.userName)) fields.name = '이름을 입력하세요.';
  if (Object.keys(fields).length) throw validationError(fields);
  return { email, password, name };
}

// FR-02, NFR-09: 필수만. 형식이 틀린 값은 401로 처리
export function validateLoginBody(body) {
  const { email, password } = isObject(body) ? body : {};
  const fields = {};
  if (!isFilled(email)) fields.email = '이메일을 입력하세요.';
  if (!isFilled(password)) fields.password = '비밀번호를 입력하세요.';
  if (Object.keys(fields).length) throw validationError(fields);
  return { email, password };
}
