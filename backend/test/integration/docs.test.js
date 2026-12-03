import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import app from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { mountDocs } from '../../src/docs.js';

after(() => pool.end());

test('사용자 지시: mountDocs serves Swagger UI built from swagger.yaml and logs once', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const docsApp = express();
  mountDocs(docsApp);
  assert.deepEqual(
    log.mock.calls.map((c) => JSON.parse(c.arguments[0])),
    [{ level: 'info', msg: 'api_docs_enabled' }],
  );

  const page = await request(docsApp).get('/api/docs/');
  assert.equal(page.status, 200);
  assert.match(page.text, /swagger-ui/);

  const init = await request(docsApp).get('/api/docs/swagger-ui-init.js');
  assert.equal(init.status, 200);
  assert.match(init.text, /"url": "\/api\/docs\/openapi.json"/);

  // 현재 swagger.yaml(Bearer 인증)이 그대로 제공된다
  const spec = await request(docsApp).get('/api/docs/openapi.json');
  assert.equal(spec.status, 200);
  assert.deepEqual(spec.body.security, [{ bearerAuth: [] }]);
  assert.equal(spec.body.components.securitySchemes.bearerAuth.scheme, 'bearer');
  assert.equal('accessTokenCookie' in spec.body.components.securitySchemes, false);
  assert.equal(spec.body.paths['/health'].get.operationId, 'getHealth');
});

test('사용자 지시: docs are not mounted outside development (NODE_ENV=test)', async (t) => {
  t.mock.method(console, 'log', () => {});
  const res = await request(app).get('/api/docs/');
  assert.equal(res.status, 404);
});
