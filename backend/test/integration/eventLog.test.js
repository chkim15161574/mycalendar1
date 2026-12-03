import { test, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { hashToken } from '../../src/modules/auth/tokens.js';
import { api, pool, resetDb, U1 } from '../helpers.js';

// P-09, NFR-16, 1.4: 주요 흐름(요청 11개)을 한 번 돌리고 그동안의 console.log 줄을 모아 검사
const REQUESTS = 11;
let lines;
let secrets;

const rtOf = (res) => res.headers['set-cookie'][0].split(';')[0].split('=')[1];

before(async () => {
  await resetDb();
  const log = mock.method(console, 'log', () => {});
  const collected = () => log.mock.calls.map((c) => c.arguments.join(' '));
  try {
    const login = (body) => api().post('/api/auth/login').send(body);
    const refresh = (cookie) => api().post('/api/auth/token/refresh').set('Cookie', cookie);
    const withdraw = (at, password) =>
      api().delete('/api/users/me').set('Authorization', `Bearer ${at}`).send({ password });

    assert.equal((await api().post('/api/auth/signup').send(U1)).status, 201); // ①
    assert.equal((await login({ email: U1.email, password: 'wrongpass1' })).status, 401); // ②
    const l1 = await login({ email: U1.email, password: U1.password }); // ③
    assert.equal(l1.status, 200);
    const at = l1.body.accessToken;
    const rt = rtOf(l1);
    const { rows } = await pool.query('SELECT password_hash FROM users');
    const hash = rows[0].password_hash;
    const r1 = await refresh(`refreshToken=${rt}`); // ④
    assert.equal(r1.status, 200);
    const at1 = r1.body.accessToken;
    const cat = await api()
      .post('/api/categories')
      .set('Authorization', `Bearer ${at1}`)
      .send({ name: '비밀카테고리' }); // ⑤
    assert.equal(cat.status, 201);
    assert.equal((await refresh('refreshToken=garbage')).status, 401); // ⑥
    const out = await api().delete('/api/auth/token').set('Cookie', `refreshToken=${rt}`); // ⑦
    assert.equal(out.status, 204);
    const l2 = await login({ email: U1.email, password: U1.password }); // ⑧
    assert.equal(l2.status, 200);
    const at2 = l2.body.accessToken;
    const rt2 = rtOf(l2);
    assert.equal((await withdraw(at2, 'wrongpass1')).status, 400); // ⑨
    assert.equal((await withdraw(at2, U1.password)).status, 204); // ⑩
    assert.equal((await login({ email: 'nobody@example.com', password: U1.password })).status, 401); // ⑪

    // 요청 로그('finish')는 응답보다 늦을 수 있어 path 줄 수가 요청 수가 될 때까지 기다린다
    for (
      let i = 0;
      i < 200 && collected().filter((l) => l.includes('"path"')).length < REQUESTS;
      i++
    )
      await tick();

    secrets = [
      U1.password,
      'wrongpass1',
      U1.email,
      'nobody@example.com',
      hash,
      at,
      at1,
      rt,
      at2,
      rt2,
      hashToken(rt),
      hashToken(rt2),
      'accessToken',
      'refreshToken',
      'garbage',
      '비밀카테고리',
      '김학생',
    ];
  } finally {
    lines = collected();
    log.mock.restore();
  }
});

after(async () => {
  await resetDb();
  await pool.end();
});

const parsed = () => lines.map((l) => JSON.parse(l));

test('P-09, NFR-05, NFR-16: event and request logs contain no secrets', () => {
  assert.ok(lines.length > REQUESTS);
  for (const line of lines) {
    JSON.parse(line);
    for (const secret of secrets) assert.equal(line.includes(secret), false, line);
  }
});

test('사용자 지시, 설계 원칙 5.5: key events are logged with allowed fields only', () => {
  const allowed = ['level', 'msg', 'userId', 'categoryId', 'reason'];
  const events = parsed().filter((o) => 'msg' in o);
  for (const e of events)
    for (const k of Object.keys(e)) assert.ok(allowed.includes(k), `${e.msg}: ${k}`);

  assert.deepEqual(
    events.map((e) => e.msg),
    [
      'signup',
      'login_failed',
      'login',
      'token_refreshed',
      'category_created',
      'token_refresh_failed',
      'logout',
      'login',
      'withdraw_rejected',
      'user_withdrawn',
      'login_failed',
    ],
  );
  const info = (msg) => ({ level: 'info', msg, userId: 1 });
  assert.deepEqual(events, [
    info('signup'),
    { level: 'warn', msg: 'login_failed', userId: 1 },
    info('login'),
    info('token_refreshed'),
    { level: 'info', msg: 'category_created', userId: 1, categoryId: 2 },
    { level: 'warn', msg: 'token_refresh_failed', reason: 'invalid' },
    info('logout'),
    info('login'),
    { level: 'warn', msg: 'withdraw_rejected', userId: 1, reason: 'invalid_password' },
    info('user_withdrawn'),
    { level: 'warn', msg: 'login_failed' },
  ]);
});

test('NFR-16: request log lines keep the 4-key shape', () => {
  const requests = parsed().filter((o) => 'path' in o);
  assert.equal(requests.length, REQUESTS);
  for (const r of requests)
    assert.deepEqual(Object.keys(r).sort(), ['durationMs', 'method', 'path', 'status']);
});
