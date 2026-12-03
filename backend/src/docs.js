// 개발 모드 전용 API 문서(Swagger UI). app.js가 development에서만 동적 import하므로
// swagger-ui-express·yaml은 devDependencies로 두고 운영 설치(--omit=dev)에는 포함하지 않는다.
import { readFileSync } from 'node:fs';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';
import { logEvent } from './lib/log.js';

const SPEC_PATH = new URL('../swagger.yaml', import.meta.url);

export function mountDocs(app, path = '/api/docs') {
  // 명세는 요청마다 읽는다: --watch는 src만 감시하므로 swagger.yaml 수정이 재시작 없이 반영되게
  app.get(`${path}/openapi.json`, (req, res) => {
    res.json(parse(readFileSync(SPEC_PATH, 'utf8')));
  });
  // persistAuthorization: 새로고침해도 Authorize에 넣은 Bearer 토큰 유지
  const options = { swaggerOptions: { url: `${path}/openapi.json`, persistAuthorization: true } };
  app.use(path, swaggerUi.serve, swaggerUi.setup(null, options));
  logEvent('info', 'api_docs_enabled');
}
