import { validationError } from '../../lib/errors.js';
import { MAX_LENGTH, isNonEmptyString } from '../../lib/validate.js';

// FR-20, NFR-09: 필수만. 일치 여부는 service(PP-05)
export function validateWithdrawBody(body) {
  const password = body?.password;
  if (typeof password !== 'string' || password === '')
    throw validationError({ password: '비밀번호를 입력하세요.' });
  return { password };
}

// FR-05, BR-04, SA-03, PL-08: 이름 규칙은 회원가입과 같음. name 외 키는 무시
export function validateUpdateMeBody(body) {
  const name = body?.name;
  if (typeof name === 'string' && name.length > MAX_LENGTH.userName)
    throw validationError({ name: `이름은 ${MAX_LENGTH.userName}자 이하여야 합니다.` });
  if (!isNonEmptyString(name, MAX_LENGTH.userName))
    throw validationError({ name: '이름을 입력하세요.' });
  return { name };
}

// FR-05, PA-07, NFR-09: 일치 여부는 service(PP-05)
export function validateChangePasswordBody(body) {
  const { currentPassword, newPassword } = body ?? {};
  const fields = {};
  if (typeof currentPassword !== 'string' || currentPassword === '')
    fields.currentPassword = '현재 비밀번호를 입력하세요.';
  if (newPassword === undefined || newPassword === null || newPassword === '')
    fields.newPassword = '새 비밀번호를 입력하세요.';
  else if (typeof newPassword !== 'string' || newPassword.length < 8)
    fields.newPassword = '비밀번호는 8자 이상이어야 합니다.';
  if (Object.keys(fields).length) throw validationError(fields);
  return { currentPassword, newPassword };
}
