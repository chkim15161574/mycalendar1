import { Router } from 'express';
import { login, logout, refreshAccessToken, signup } from './auth.service.js';
import { validateLoginBody, validateSignupBody } from './auth.validate.js';
import { REFRESH_COOKIE, REFRESH_COOKIE_OPTIONS } from './tokens.js';

export const authRouter = Router();

// SA-01: 가입은 쿠키를 발급하지 않음
authRouter.post('/signup', async (req, res) => {
  res.status(201).json(await signup(validateSignupBody(req.body)));
});

// NFR-08: AT는 응답 본문, RT만 HttpOnly 쿠키
authRouter.post('/login', async (req, res) => {
  const { user, accessToken, refreshToken } = await login(validateLoginBody(req.body));
  res.cookie(REFRESH_COOKIE, refreshToken, REFRESH_COOKIE_OPTIONS);
  res.json({ accessToken, user });
});

// FR-21, PA-03, NFR-08: RT 쿠키(Path=/api/auth/token)로 AT만 재발급해 본문으로 응답
authRouter.post('/token/refresh', async (req, res) => {
  res.json({ accessToken: await refreshAccessToken(req.cookies[REFRESH_COOKIE]) });
});

// FR-03, US-04: 설정 시와 같은 옵션(Path)으로 RT 쿠키 삭제, 항상 204
authRouter.delete('/token', async (req, res) => {
  await logout(req.cookies[REFRESH_COOKIE]);
  res.clearCookie(REFRESH_COOKIE, REFRESH_COOKIE_OPTIONS);
  res.status(204).end();
});
