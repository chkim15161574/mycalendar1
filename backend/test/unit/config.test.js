import { test } from 'node:test';
import assert from 'node:assert/strict';
import config, { loadConfig } from '../../src/config.js';

const ACCESS_KEY = 'a'.repeat(64);
const REFRESH_KEY = 'b'.repeat(64);

const VALID = Object.freeze({
  DATABASE_URL: 'postgresql://u:p@localhost:5432/x',
  JWT_ACCESS_SECRET: ACCESS_KEY,
  JWT_REFRESH_SECRET: REFRESH_KEY,
  CORS_ORIGIN: 'http://localhost:5173',
});

const withEnv = (overrides) => ({ ...VALID, ...overrides });

// 메시지에 변수 이름이 들어 있는지 확인하는 assert.throws 검증 함수
const mentions = (name) => (err) => err instanceof Error && err.message.includes(name);

test('NFR-16 정상 값이면 기본값을 채워 반환한다', () => {
  const c = loadConfig(VALID);
  assert.equal(c.nodeEnv, 'development');
  assert.equal(c.port, 3000);
  assert.equal(c.databaseUrl, VALID.DATABASE_URL);
  assert.equal(c.dbPoolMax, 20);
  assert.equal(c.jwtAccessSecret, ACCESS_KEY);
  assert.equal(c.jwtRefreshSecret, REFRESH_KEY);
  assert.equal(c.accessTokenTtlSec, 3600);
  assert.equal(c.refreshTokenTtlSec, 86400);
  assert.equal(c.bcryptCost, 10);
  assert.equal(c.cookieSecure, true);
  assert.deepEqual(c.corsOrigin, ['http://localhost:5173']);
  assert.ok(Object.isFrozen(c));
});

test('NFR-16 명시한 값을 변환해 반환한다', () => {
  const c = loadConfig(
    withEnv({
      NODE_ENV: 'test',
      PORT: '8080',
      DB_POOL_MAX: '5',
      ACCESS_TOKEN_TTL_SEC: '60',
      REFRESH_TOKEN_TTL_SEC: '120',
      BCRYPT_COST: '4',
      COOKIE_SECURE: 'false',
      CORS_ORIGIN: 'http://a, http://b',
    }),
  );
  assert.equal(c.nodeEnv, 'test');
  assert.equal(c.port, 8080);
  assert.equal(c.dbPoolMax, 5);
  assert.equal(c.accessTokenTtlSec, 60);
  assert.equal(c.refreshTokenTtlSec, 120);
  assert.equal(c.bcryptCost, 4);
  assert.equal(c.cookieSecure, false);
  assert.deepEqual(c.corsOrigin, ['http://a', 'http://b']);
});

test('NFR-16 COOKIE_SECURE가 false가 아니면 true다', () => {
  assert.equal(loadConfig(withEnv({ COOKIE_SECURE: 'true' })).cookieSecure, true);
});

for (const name of ['DATABASE_URL', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'CORS_ORIGIN']) {
  for (const value of [undefined, '']) {
    const label = value === undefined ? 'undefined' : '빈 문자열';
    test(`NFR-16 필수값 ${name}이 ${label}이면 거부한다`, () => {
      assert.throws(() => loadConfig(withEnv({ [name]: value })), mentions(name));
    });
  }
}

test('NFR-16 두 서명 키가 같으면 거부한다', () => {
  assert.throws(() => loadConfig(withEnv({ JWT_REFRESH_SECRET: ACCESS_KEY })), Error);
});

for (const name of ['ACCESS_TOKEN_TTL_SEC', 'REFRESH_TOKEN_TTL_SEC']) {
  for (const value of ['0', '-1', '1.5', 'abc']) {
    test(`NFR-16 ${name}=${value}처럼 양의 정수가 아니면 거부한다`, () => {
      assert.throws(() => loadConfig(withEnv({ [name]: value })), mentions(name));
    });
  }
}

for (const name of ['PORT', 'DB_POOL_MAX', 'BCRYPT_COST']) {
  test(`NFR-16 ${name}가 양의 정수가 아니면 거부한다`, () => {
    assert.throws(() => loadConfig(withEnv({ [name]: 'abc' })), mentions(name));
  });
}

test('NFR-16 ACCESS_TOKEN_TTL_SEC가 REFRESH_TOKEN_TTL_SEC와 같으면 거부한다', () => {
  assert.throws(
    () => loadConfig(withEnv({ ACCESS_TOKEN_TTL_SEC: '100', REFRESH_TOKEN_TTL_SEC: '100' })),
    mentions('ACCESS_TOKEN_TTL_SEC'),
  );
});

test('NFR-16 ACCESS_TOKEN_TTL_SEC가 REFRESH_TOKEN_TTL_SEC보다 크면 거부한다', () => {
  assert.throws(
    () => loadConfig(withEnv({ ACCESS_TOKEN_TTL_SEC: '200', REFRESH_TOKEN_TTL_SEC: '100' })),
    mentions('ACCESS_TOKEN_TTL_SEC'),
  );
});

for (const value of ['*', 'http://a,*', ' , ']) {
  test(`NFR-16 CORS_ORIGIN='${value}'이면 거부한다`, () => {
    assert.throws(() => loadConfig(withEnv({ CORS_ORIGIN: value })), mentions('CORS_ORIGIN'));
  });
}

test('P-09 오류 메시지에 비밀 값이 없다', () => {
  assert.throws(
    () => loadConfig(withEnv({ JWT_REFRESH_SECRET: ACCESS_KEY })),
    (err) => err instanceof Error && !err.message.includes(ACCESS_KEY),
  );
});

test('NFR-16 기본 export는 process.env로 로드한 고정 객체다', () => {
  assert.equal(typeof config, 'object');
  assert.ok(Object.isFrozen(config));
  assert.equal(typeof config.port, 'number');
  assert.ok(Array.isArray(config.corsOrigin));
});
