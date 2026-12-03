import { ApiError } from '../../api/client';

export type FormErrors = Partial<Record<'email' | 'password' | 'name' | 'form', string>>;

// 서버(auth.validate.js)와 동일 문구. 이메일 형식·길이는 서버 fields에 맡긴다.
export function validateLogin(v: { email: string; password: string }): FormErrors {
  const errors: FormErrors = {};
  if (v.email === '') errors.email = '이메일을 입력하세요.';
  if (v.password === '') errors.password = '비밀번호를 입력하세요.';
  return errors;
}

export function validateSignup(v: { email: string; password: string; name: string }): FormErrors {
  const errors: FormErrors = {};
  if (v.email === '') errors.email = '이메일을 입력하세요.';
  if (v.password === '') errors.password = '비밀번호를 입력하세요.';
  else if (v.password.length < 8) errors.password = '비밀번호는 8자 이상이어야 합니다.';
  if (v.name.trim() === '') errors.name = '이름을 입력하세요.';
  return errors;
}

export function toFormErrors(err: unknown): FormErrors {
  if (!(err instanceof ApiError)) return { form: '서버 오류가 발생했습니다.' };
  if (err.fields) return err.fields;
  if (err.code === 'EMAIL_TAKEN') return { email: err.message };
  if (err.code === 'UNAUTHORIZED') return { password: err.message };
  return { form: err.message };
}
