import { createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';
import config from '../../config.js';

// 설계 원칙 2.1, NFR-08: 토큰 서명·검증과 쿠키 속성은 이 파일 한 곳에서만
// NFR-08: AT는 응답 본문, RT만 HttpOnly 쿠키
export const REFRESH_COOKIE = 'refreshToken';

// NFR-08, 설계 원칙 5.2, PP-03: Domain 미지정, 갱신·로그아웃 경로에만 전송, Max-Age = TTL(설계 원칙 5.1)
export const REFRESH_COOKIE_OPTIONS = Object.freeze({
  httpOnly: true,
  secure: config.cookieSecure,
  sameSite: 'lax',
  path: '/api/auth/token',
  maxAge: config.refreshTokenTtlSec * 1000,
});

const sign = (userId, secret, ttlSec) =>
  jwt.sign({ sub: String(userId) }, secret, { algorithm: 'HS256', expiresIn: ttlSec });
const verify = (token, secret) => Number(jwt.verify(token, secret, { algorithms: ['HS256'] }).sub);

export const signAccessToken = (userId) =>
  sign(userId, config.jwtAccessSecret, config.accessTokenTtlSec);
export const signRefreshToken = (userId) =>
  sign(userId, config.jwtRefreshSecret, config.refreshTokenTtlSec);
// 무효·만료·없음(undefined)이면 jsonwebtoken 오류를 throw
export const verifyAccessToken = (token) => verify(token, config.jwtAccessSecret);
export const verifyRefreshToken = (token) => verify(token, config.jwtRefreshSecret);

// PP-08, ERD-05: RT 원문 대신 저장할 SHA-256 소문자 hex 64자
export const hashToken = (token) => createHash('sha256').update(token).digest('hex');
