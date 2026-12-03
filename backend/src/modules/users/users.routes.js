import { Router } from 'express';
import { REFRESH_COOKIE, REFRESH_COOKIE_OPTIONS } from '../auth/tokens.js';
import { changePassword, getMe, updateMe, withdraw } from './users.service.js';
import {
  validateChangePasswordBody,
  validateUpdateMeBody,
  validateWithdrawBody,
} from './users.validate.js';

// requireAuth는 app.js에서 이 라우터 앞에 연결한다
export const usersRouter = Router();

// FR-05, BR-04, US-03
usersRouter.get('/me', async (req, res) => {
  res.json(await getMe(req.userId));
});

// FR-05, BR-04, SA-03, US-05
usersRouter.patch('/me', async (req, res) => {
  res.json(await updateMe(req.userId, validateUpdateMeBody(req.body)));
});

// FR-05, PA-07, PP-05, US-05
usersRouter.put('/me/password', async (req, res) => {
  await changePassword(req.userId, validateChangePasswordBody(req.body));
  res.status(204).end();
});

// FR-20, BR-28, PP-11: 성공 시 RT 쿠키 삭제(AT는 클라이언트가 폐기)
usersRouter.delete('/me', async (req, res) => {
  await withdraw(req.userId, validateWithdrawBody(req.body));
  res.clearCookie(REFRESH_COOKIE, REFRESH_COOKIE_OPTIONS);
  res.status(204).end();
});
