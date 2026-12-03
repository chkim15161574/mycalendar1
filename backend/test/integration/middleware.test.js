import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import express from 'express';
import request from 'supertest';
import { AppError } from '../../src/lib/errors.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { requestLogger } from '../../src/middleware/requestLogger.js';

const app = express();
app.use(requestLogger);
app.use(express.json({ limit: '1kb' }));
app.get('/ok', (req, res) => res.json({ ok: true }));
app.get('/app-error', () => {
  throw new AppError(404, 'NOT_FOUND', '찾을 수 없습니다.');
});
app.get('/boom', async () => {
  throw new Error('internal secret');
});
app.post('/echo', (req, res) => res.json({ ok: true }));
app.use(errorHandler);

// 'finish'는 응답 수신과 같은 틱에 오지 않을 수 있어 로그 줄이 생길 때까지 잠깐 기다린다
async function logLines(t, send) {
  const log = t.mock.method(console, 'log', () => {});
  const res = await send();
  for (let i = 0; i < 50 && log.mock.callCount() === 0; i++) await tick();
  return { res, lines: log.mock.calls.map((c) => c.arguments.join(' ')) };
}

const VALIDATION = { error: { code: 'VALIDATION_FAILED', message: '입력값을 확인하세요.' } };

test('NFR-09: malformed JSON body returns 400 VALIDATION_FAILED', async (t) => {
  const { res } = await logLines(t, () =>
    request(app).post('/echo').set('Content-Type', 'application/json').send('{bad'),
  );
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, VALIDATION);
});

test('NFR-09, NFR-02: body over the size limit returns 400 VALIDATION_FAILED', async (t) => {
  const { res } = await logLines(t, () =>
    request(app)
      .post('/echo')
      .send({ data: 'x'.repeat(2048) }),
  );
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, VALIDATION);
});

test('NFR-16: AppError is returned in the standard error format (3.4)', async (t) => {
  const { res } = await logLines(t, () => request(app).get('/app-error'));
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: { code: 'NOT_FOUND', message: '찾을 수 없습니다.' } });
});

test('NFR-06, NFR-16: async throw returns 500 without detail and logs the stack', async (t) => {
  const { res, lines } = await logLines(t, () => request(app).get('/boom'));
  assert.equal(res.status, 500);
  assert.deepEqual(res.body, {
    error: { code: 'INTERNAL_ERROR', message: '서버 오류가 발생했습니다.' },
  });
  assert.equal(res.text.includes('internal secret'), false);
  assert.equal(lines.length, 1);
  const line = JSON.parse(lines[0]);
  assert.equal(line.status, 500);
  assert.equal(typeof line.stack, 'string');
});

test('NFR-06, NFR-16: log line has only method/path/status/durationMs, no query, cookie or Authorization', async (t) => {
  const { res, lines } = await logLines(t, () =>
    request(app)
      .get('/ok?token=abc')
      .set('Cookie', 'refreshToken=secret-cookie')
      .set('Authorization', 'Bearer secret-bearer'),
  );
  assert.equal(res.status, 200);
  assert.equal(lines.length, 1);
  const line = JSON.parse(lines[0]);
  assert.deepEqual(Object.keys(line).sort(), ['durationMs', 'method', 'path', 'status']);
  assert.equal(line.method, 'GET');
  assert.equal(line.path, '/ok');
  assert.equal(line.status, 200);
  assert.equal(Number.isInteger(line.durationMs), true);
  assert.equal(lines[0].includes('abc'), false);
  assert.equal(lines[0].includes('secret-cookie'), false);
  assert.equal(lines[0].includes('secret-bearer'), false);
});

test('NFR-06: request body (password) is not logged', async (t) => {
  const { res, lines } = await logLines(t, () =>
    request(app).post('/echo').send({ password: 'pw-secret' }),
  );
  assert.equal(res.status, 200);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].includes('pw-secret'), false);
});
