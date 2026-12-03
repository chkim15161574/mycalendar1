import { describe, expect, it } from 'vitest';
import { ApiError } from '../../api/client';
import { toFormErrors, validateLogin, validateSignup } from './validate';

describe('validate (FE-04)', () => {
  it('US-01 E2: 가입 값이 유효하면 빈 객체, 8자 경계는 통과한다', () => {
    expect(validateSignup({ email: 'a@b.com', password: 'pass1234', name: '홍' })).toEqual({});
  });

  it('US-01 E2: 가입 빈 값·7자·공백 이름 문구', () => {
    expect(validateSignup({ email: '', password: '', name: ' ' })).toEqual({
      email: '이메일을 입력하세요.',
      password: '비밀번호를 입력하세요.',
      name: '이름을 입력하세요.',
    });
    expect(validateSignup({ email: 'a@b.com', password: 'pass123', name: '홍' })).toEqual({
      password: '비밀번호는 8자 이상이어야 합니다.',
    });
  });

  it('US-02: 로그인은 빈 값만 검사하고 길이는 검사하지 않는다', () => {
    expect(validateLogin({ email: '', password: '' })).toEqual({
      email: '이메일을 입력하세요.',
      password: '비밀번호를 입력하세요.',
    });
    expect(validateLogin({ email: 'a@b.com', password: 'x' })).toEqual({});
  });

  it('toFormErrors: fields 우선, EMAIL_TAKEN, UNAUTHORIZED, 기타 ApiError, 비 ApiError', () => {
    const fields = { email: '이메일 형식이 올바르지 않습니다.' };
    expect(toFormErrors(new ApiError(400, 'VALIDATION_FAILED', 'x', fields))).toEqual(fields);
    expect(toFormErrors(new ApiError(409, 'EMAIL_TAKEN', '이미 가입된 이메일입니다.'))).toEqual({
      email: '이미 가입된 이메일입니다.',
    });
    expect(toFormErrors(new ApiError(401, 'UNAUTHORIZED', '불일치'))).toEqual({
      password: '불일치',
    });
    expect(toFormErrors(new ApiError(500, 'INTERNAL_ERROR', '서버 오류'))).toEqual({
      form: '서버 오류',
    });
    expect(toFormErrors(new Error('boom'))).toEqual({ form: '서버 오류가 발생했습니다.' });
  });
});
