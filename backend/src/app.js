import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import config from './config.js';
import { pool } from './db/pool.js';
import { AppError } from './lib/errors.js';
import { logEvent } from './lib/log.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { requireAuth } from './middleware/auth.js';
import { usersRouter } from './modules/users/users.routes.js';
import { categoriesRouter } from './modules/categories/categories.routes.js';
import { schedulesRouter } from './modules/schedules/schedules.routes.js';
import { seriesRouter } from './modules/recurrence/series.routes.js';

const app = express();

// 설계 원칙 5.5: 파싱 실패·preflight도 한 줄 남기려고 맨 앞
app.use(requestLogger);
// 설계 원칙 5.2, PP-04: 목록 밖 출처는 false → cors가 헤더를 하나도 붙이지 않음(반사 금지)
app.use(
  cors({
    origin: (origin, cb) => cb(null, config.corsOrigin.includes(origin) ? origin : false),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  }),
);
app.use(express.json({ limit: '100kb' })); // NFR-09, 설계 원칙 5.2
app.use(cookieParser());

// 설계 원칙 5.6: 인증 없음. 도메인 로직이 없는 인프라 확인이라 db를 직접 호출
// 외부 의존성별로 'ok'|'error'만 노출(NFR-16: 오류 상세 비노출). 외부 API를 쓰게 되면 여기에 항목 추가
app.get('/api/health', async (req, res) => {
  const checks = { db: 'ok' };
  try {
    await pool.query('SELECT 1');
  } catch (err) {
    checks.db = 'error';
    logEvent('error', 'health_check_failed', { reason: `db:${err.code ?? 'unknown'}` });
  }
  const healthy = Object.values(checks).every((v) => v === 'ok');
  res.status(healthy ? 200 : 503).json({ status: healthy ? 'ok' : 'error', checks });
});

// 개발 모드에서만 Swagger UI(/api/docs). 운영·테스트에서는 모듈 자체를 불러오지 않는다
if (config.nodeEnv === 'development') (await import('./docs.js')).mountDocs(app);

app.use('/api/auth', authRouter); // FR-01, FR-02: 인증 불필요
app.use('/api/users', requireAuth, usersRouter); // FR-04, NFR-07
app.use('/api/categories', requireAuth, categoriesRouter); // FR-06, NFR-07
app.use('/api/schedules', requireAuth, schedulesRouter); // FR-08, FR-09, NFR-07
app.use('/api/series', requireAuth, seriesRouter); // FR-19, NFR-07

app.use(() => {
  throw new AppError(404, 'NOT_FOUND', '요청한 항목을 찾을 수 없습니다.');
});
app.use(errorHandler);

export default app;
