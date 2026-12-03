import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AppError, validationError } from '../../src/lib/errors.js';
import { toErrorResponse } from '../../src/middleware/errorHandler.js';

const INTERNAL = { error: { code: 'INTERNAL_ERROR', message: '서버 오류가 발생했습니다.' } };
const pgUnique = (constraint) =>
  Object.assign(new Error('duplicate key'), { code: '23505', constraint });

test('NFR-09: AppError with fields maps to its status and code/message/fields body', () => {
  const err = new AppError(400, 'VALIDATION_FAILED', '입력값을 확인하세요.', { title: '필수' });
  assert.equal(err.name, 'AppError');
  assert.deepEqual(toErrorResponse(err), {
    status: 400,
    body: {
      error: {
        code: 'VALIDATION_FAILED',
        message: '입력값을 확인하세요.',
        fields: { title: '필수' },
      },
    },
  });
});

test('NFR-09: AppError without fields omits the fields key', () => {
  const { status, body } = toErrorResponse(new AppError(404, 'NOT_FOUND', '없음'));
  assert.equal(status, 404);
  assert.equal('fields' in body.error, false);
  assert.deepEqual(body, { error: { code: 'NOT_FOUND', message: '없음' } });
});

test('NFR-09: validationError builds 400 VALIDATION_FAILED with fields', () => {
  const { status, body } = toErrorResponse(validationError({ a: 'x' }));
  assert.equal(status, 400);
  assert.deepEqual(body.error, {
    code: 'VALIDATION_FAILED',
    message: '입력값을 확인하세요.',
    fields: { a: 'x' },
  });
});

test('BR-02, NFR-16: 23505 users_email_key maps to 409 EMAIL_TAKEN', () => {
  const { status, body } = toErrorResponse(pgUnique('users_email_key'));
  assert.equal(status, 409);
  assert.equal(body.error.code, 'EMAIL_TAKEN');
});

test('BR-12, NFR-16: 23505 categories_user_id_name_key maps to 409 CATEGORY_NAME_TAKEN', () => {
  const { status, body } = toErrorResponse(pgUnique('categories_user_id_name_key'));
  assert.equal(status, 409);
  assert.equal(body.error.code, 'CATEGORY_NAME_TAKEN');
});

test('BR-11, NFR-16: unmapped 23505 constraint falls through to 500 INTERNAL_ERROR', () => {
  assert.deepEqual(toErrorResponse(pgUnique('categories_one_default_per_user_uq')), {
    status: 500,
    body: INTERNAL,
  });
});

test('NFR-09: body-parser errors (parse failed, too large) map to 400 VALIDATION_FAILED', () => {
  for (const err of [
    { type: 'entity.parse.failed', status: 400 },
    { type: 'entity.too.large', status: 413 },
  ]) {
    assert.deepEqual(toErrorResponse(err), {
      status: 400,
      body: { error: { code: 'VALIDATION_FAILED', message: '입력값을 확인하세요.' } },
    });
  }
});

test('NFR-06, NFR-16: unknown error maps to 500 without leaking message or stack', () => {
  const result = toErrorResponse(new Error('internal secret detail'));
  assert.deepEqual(result, { status: 500, body: INTERNAL });
  const text = JSON.stringify(result.body);
  assert.equal(text.includes('secret'), false);
  assert.equal(text.includes('at '), false);
});
