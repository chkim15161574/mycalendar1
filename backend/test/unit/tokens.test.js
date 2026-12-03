import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import jwt from 'jsonwebtoken';
import config from '../../src/config.js';
import * as tokens from '../../src/modules/auth/tokens.js';
import {
  REFRESH_COOKIE,
  REFRESH_COOKIE_OPTIONS,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashToken,
} from '../../src/modules/auth/tokens.js';

const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const farExp = () => Math.floor(Date.now() / 1000) + 3600;

test('NFR-08: access token round-trips the user id', () => {
  assert.equal(verifyAccessToken(signAccessToken(1)), 1);
});

test('NFR-08: refresh token round-trips the user id', () => {
  assert.equal(verifyRefreshToken(signRefreshToken(7)), 7);
});

test('NFR-08, 설계 원칙 5.1: AT and RT keys are not interchangeable', () => {
  assert.throws(() => verifyRefreshToken(signAccessToken(1)), { name: 'JsonWebTokenError' });
  assert.throws(() => verifyAccessToken(signRefreshToken(1)), { name: 'JsonWebTokenError' });
});

test('NFR-08: payload has only sub, exp, iat', () => {
  for (const token of [signAccessToken(1), signRefreshToken(1)]) {
    const payload = jwt.decode(token);
    assert.deepEqual(Object.keys(payload).sort(), ['exp', 'iat', 'sub']);
    assert.equal(payload.sub, '1');
    assert.equal(jwt.decode(token, { complete: true }).header.alg, 'HS256');
  }
});

test('설계 원칙 5.1: exp - iat equals configured TTL', () => {
  const at = jwt.decode(signAccessToken(1));
  const rt = jwt.decode(signRefreshToken(1));
  assert.equal(at.exp - at.iat, config.accessTokenTtlSec);
  assert.equal(rt.exp - rt.iat, config.refreshTokenTtlSec);
});

test('NFR-08, 설계 원칙 5.2: only the RT has cookie options', () => {
  assert.equal('ACCESS_COOKIE' in tokens, false);
  assert.equal('ACCESS_COOKIE_OPTIONS' in tokens, false);
  assert.equal(REFRESH_COOKIE, 'refreshToken');
  assert.deepEqual(REFRESH_COOKIE_OPTIONS, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    path: '/api/auth/token',
    maxAge: config.refreshTokenTtlSec * 1000,
  });
  assert.equal(Object.isFrozen(REFRESH_COOKIE_OPTIONS), true);
  assert.equal('domain' in REFRESH_COOKIE_OPTIONS, false);
});

test('ERD-05, PP-08: hashToken is 64-char lowercase SHA-256 hex', () => {
  assert.equal(
    hashToken('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
  const rt = signRefreshToken(1);
  const hash = hashToken(rt);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.notEqual(hash, rt);
  assert.equal(hashToken(rt), hash);
});

test('US-18 E3: tampered token is rejected', () => {
  const [h, , s] = signAccessToken(1).split('.');
  const tampered = `${h}.${b64({ sub: '2', exp: farExp() })}.${s}`;
  assert.throws(() => verifyAccessToken(tampered), { name: 'JsonWebTokenError' });
});

test('NFR-07: expired token is rejected', () => {
  const expired = jwt.sign(
    { sub: '1', exp: Math.floor(Date.now() / 1000) - 60 },
    config.jwtAccessSecret,
  );
  assert.throws(() => verifyAccessToken(expired), { name: 'TokenExpiredError' });
});

test('NFR-07: missing or alg none token is rejected', () => {
  assert.throws(() => verifyAccessToken(undefined));
  const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: '1', exp: farExp() })}.`;
  assert.throws(() => verifyAccessToken(none));
});

test('설계 원칙 2.1, 5.1: signing only in tokens.js, no TTL literals', () => {
  const srcDir = new URL('../../src/', import.meta.url);
  const files = readdirSync(srcDir, { recursive: true })
    .map((f) => String(f).replaceAll('\\', '/'))
    .filter((f) => f.endsWith('.js'));
  const read = (f) => readFileSync(new URL(f, srcDir), 'utf8');

  assert.deepEqual(
    files.filter((f) => read(f).includes('jsonwebtoken')),
    ['modules/auth/tokens.js'],
  );
  const withLiterals = files
    .filter((f) => f !== 'config.js')
    .filter((f) => /\b3600\b|\b86400\b|'1h'|'1d'/.test(read(f)));
  assert.deepEqual(withLiterals, []);
});
