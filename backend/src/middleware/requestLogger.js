// 설계 원칙 5.5, NFR-16: 본문·쿠키·헤더·쿼리는 기록하지 않음
export function requestLogger(req, res, next) {
  const start = performance.now();
  const path = req.originalUrl.split('?')[0];
  res.on('finish', () => {
    const line = {
      method: req.method,
      path,
      status: res.statusCode,
      durationMs: Math.round(performance.now() - start),
    };
    if (res.statusCode >= 500 && res.locals.errorStack) line.stack = res.locals.errorStack;
    console.log(JSON.stringify(line));
  });
  next();
}
