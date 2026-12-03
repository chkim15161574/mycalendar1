// 환경 변수의 단일 진입점. 오류 메시지에는 변수 이름만 넣고 값은 넣지 않는다.

function required(env, name) {
  const value = env[name];
  if (value === undefined || value === '') throw new Error(`${name} is required`);
  return value;
}

function positiveInt(env, name, fallback) {
  const value = env[name];
  if (value === undefined || value === '') return fallback;
  if (!/^[1-9]\d*$/.test(value)) throw new Error(`${name} must be a positive integer`);
  return Number(value);
}

export function loadConfig(env) {
  const databaseUrl = required(env, 'DATABASE_URL');
  const jwtAccessSecret = required(env, 'JWT_ACCESS_SECRET');
  const jwtRefreshSecret = required(env, 'JWT_REFRESH_SECRET');
  if (jwtAccessSecret === jwtRefreshSecret) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must differ');
  }

  const accessTokenTtlSec = positiveInt(env, 'ACCESS_TOKEN_TTL_SEC', 3600);
  const refreshTokenTtlSec = positiveInt(env, 'REFRESH_TOKEN_TTL_SEC', 86400);
  if (accessTokenTtlSec >= refreshTokenTtlSec) {
    throw new Error('ACCESS_TOKEN_TTL_SEC must be less than REFRESH_TOKEN_TTL_SEC');
  }

  const corsOrigin = required(env, 'CORS_ORIGIN')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (corsOrigin.includes('*')) throw new Error('CORS_ORIGIN must not contain *');
  if (corsOrigin.length === 0) throw new Error('CORS_ORIGIN is required');

  return Object.freeze({
    nodeEnv: env.NODE_ENV || 'development',
    port: positiveInt(env, 'PORT', 3000),
    databaseUrl,
    dbPoolMax: positiveInt(env, 'DB_POOL_MAX', 20),
    jwtAccessSecret,
    jwtRefreshSecret,
    accessTokenTtlSec,
    refreshTokenTtlSec,
    bcryptCost: positiveInt(env, 'BCRYPT_COST', 10),
    cookieSecure: env.COOKIE_SECURE !== 'false',
    corsOrigin,
  });
}

export default loadConfig(process.env);
