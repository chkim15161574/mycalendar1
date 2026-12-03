import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import request from 'supertest';
import app from '../../src/app.js';
import config from '../../src/config.js';
import { pool } from '../../src/db/pool.js';

after(() => pool.end());

const ALLOWED = config.corsOrigin[0];
const EVIL = 'http://evil.example.com';
const VALIDATION = { error: { code: 'VALIDATION_FAILED', message: '입력값을 확인하세요.' } };
const NOT_FOUND = { error: { code: 'NOT_FOUND', message: '요청한 항목을 찾을 수 없습니다.' } };

const quiet = (t) => t.mock.method(console, 'log', () => {});

// 'finish'는 응답 수신과 같은 틱에 오지 않을 수 있어 로그 줄이 생길 때까지 잠깐 기다린다
async function logLines(t, send) {
  const log = t.mock.method(console, 'log', () => {});
  const res = await send();
  for (let i = 0; i < 50 && log.mock.callCount() === 0; i++) await tick();
  return { res, lines: log.mock.calls.map((c) => c.arguments.join(' ')) };
}

const oversized = () =>
  request(app)
    .post('/api/health')
    .send({ data: 'x'.repeat(102400) });

test('설계 원칙 5.6: GET /api/health returns 200 with per-dependency checks', async (t) => {
  quiet(t);
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { status: 'ok', checks: { db: 'ok' } });
});

test('설계 원칙 5.6, NFR-16: health returns 503 with db error and no detail when DB fails', async (t) => {
  const log = quiet(t);
  t.mock.method(pool, 'query', async () => {
    throw Object.assign(new Error('db secret detail'), { code: 'ECONNREFUSED' });
  });
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 503);
  assert.deepEqual(res.body, { status: 'error', checks: { db: 'error' } });
  assert.equal(res.text.includes('secret'), false);
  const events = log.mock.calls
    .map((c) => JSON.parse(c.arguments[0]))
    .filter((e) => e.msg === 'health_check_failed');
  assert.deepEqual(events, [
    { level: 'error', msg: 'health_check_failed', reason: 'db:ECONNREFUSED' },
  ]);
});

test('설계 원칙 5.6: health reports db:unknown when error has no code', async (t) => {
  const log = quiet(t);
  t.mock.method(pool, 'query', async () => {
    throw new Error('x');
  });
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 503);
  assert.ok(log.mock.calls.some((c) => c.arguments[0].includes('"reason":"db:unknown"')));
});

test('PP-04, 설계 원칙 4.3: preflight from allowed origin gets CORS headers', async (t) => {
  quiet(t);
  const res = await request(app)
    .options('/api/health')
    .set('Origin', ALLOWED)
    .set('Access-Control-Request-Method', 'POST');
  assert.equal(res.status, 204);
  assert.equal(res.headers['access-control-allow-origin'], ALLOWED);
  assert.equal(res.headers['access-control-allow-credentials'], 'true');
  assert.equal(res.headers['access-control-allow-methods'], 'GET,POST,PUT,PATCH,DELETE');
  assert.ok(res.headers.vary.includes('Origin'));
});

test('PP-04, NFR-08: preflight from allowed origin allows the Authorization header', async (t) => {
  quiet(t);
  const res = await request(app)
    .options('/api/users/me')
    .set('Origin', ALLOWED)
    .set('Access-Control-Request-Method', 'GET')
    .set('Access-Control-Request-Headers', 'authorization');
  assert.equal(res.status, 204);
  assert.equal(res.headers['access-control-allow-origin'], ALLOWED);
  assert.ok(
    res.headers['access-control-allow-headers'].toLowerCase().split(',').includes('authorization'),
  );
});

test('PP-04: preflight from disallowed origin gets no CORS headers', async (t) => {
  quiet(t);
  const res = await request(app)
    .options('/api/health')
    .set('Origin', EVIL)
    .set('Access-Control-Request-Method', 'POST');
  assert.equal(res.headers['access-control-allow-origin'], undefined);
  assert.equal(res.headers['access-control-allow-credentials'], undefined);
  assert.equal(res.headers['access-control-allow-methods'], undefined);
});

test('PP-04: origin is not reflected for a lookalike origin', async (t) => {
  quiet(t);
  const res = await request(app)
    .get('/api/health')
    .set('Origin', ALLOWED + '.evil.com');
  assert.equal(res.status, 200);
  assert.equal(res.headers['access-control-allow-origin'], undefined);
  assert.equal(res.headers['access-control-allow-credentials'], undefined);
});

test('PP-04: actual request from allowed origin gets CORS headers', async (t) => {
  quiet(t);
  const res = await request(app).get('/api/health').set('Origin', ALLOWED);
  assert.equal(res.status, 200);
  assert.equal(res.headers['access-control-allow-origin'], ALLOWED);
  assert.equal(res.headers['access-control-allow-credentials'], 'true');
});

test('PP-04: request without Origin gets no allow-origin header', async (t) => {
  quiet(t);
  const res = await request(app).get('/api/health');
  assert.equal(res.headers['access-control-allow-origin'], undefined);
});

test('NFR-09, 설계 원칙 5.2: JSON body over 100kb returns 400 VALIDATION_FAILED', async (t) => {
  quiet(t);
  const res = await oversized();
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, VALIDATION);
});

test('설계 원칙 5.2: JSON body under 100kb passes the parser', async (t) => {
  quiet(t);
  const res = await request(app)
    .post('/api/nope')
    .send({ data: 'x'.repeat(100000) });
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, NOT_FOUND);
});

test('NFR-09: malformed JSON returns 400 VALIDATION_FAILED', async (t) => {
  quiet(t);
  const res = await request(app)
    .post('/api/health')
    .set('Content-Type', 'application/json')
    .send('{bad');
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, VALIDATION);
});

test('설계 원칙 3.4: unknown paths return 404 NOT_FOUND', async (t) => {
  quiet(t);
  for (const path of ['/api/nope', '/nope']) {
    const res = await request(app).get(path);
    assert.equal(res.status, 404, path);
    assert.deepEqual(res.body, NOT_FOUND, path);
  }
});

test('NFR-16, 설계 원칙 5.5: app logs one line per request without query, cookie or Authorization', async (t) => {
  const { res, lines } = await logLines(t, () =>
    request(app)
      .get('/api/health?token=abc')
      .set('Cookie', 'refreshToken=secret-cookie')
      .set('Authorization', 'Bearer secret-bearer'),
  );
  assert.equal(res.status, 200);
  assert.equal(lines.length, 1);
  const line = JSON.parse(lines[0]);
  assert.deepEqual(Object.keys(line).sort(), ['durationMs', 'method', 'path', 'status']);
  assert.equal(line.path, '/api/health');
  assert.equal(line.status, 200);
  assert.equal(lines[0].includes('abc'), false);
  assert.equal(lines[0].includes('secret-cookie'), false);
  assert.equal(lines[0].includes('secret-bearer'), false);
});

test('설계 원칙 5.5: body parse failure is still logged as one line', async (t) => {
  const { res, lines } = await logLines(t, oversized);
  assert.equal(res.status, 400);
  assert.equal(lines.length, 1);
  assert.equal(JSON.parse(lines[0]).status, 400);
});
