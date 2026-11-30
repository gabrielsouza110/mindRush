import test from 'node:test';
import assert from 'node:assert/strict';
import { Router } from '../src/router.js';

function createMockRes() {
  return {
    headersSent: false,
    statusCode: 200,
    body: null
  };
}

function sendJson(res, status, data) {
  res.headersSent = true;
  res.statusCode = status;
  res.body = data;
}

test('Router matches mounted sub-routers and handles 405 on mismatched method', async () => {
  const usersRouter = new Router();
  usersRouter.get('/me', (_req, res, ctx) => {
    ctx.sendJson(res, 200, { ok: true });
  });

  const apiRouter = new Router();
  apiRouter.use('/auth', usersRouter);

  const root = new Router();
  root.use('/api', apiRouter);

  const resOk = createMockRes();
  const matched = await root.handle('GET', '/api/auth/me', {}, resOk, { sendJson });
  assert.equal(matched, true);
  assert.equal(resOk.statusCode, 200);
  assert.deepEqual(resOk.body, { ok: true });

  const res405 = createMockRes();
  const methodMismatch = await root.handle('POST', '/api/auth/me', {}, res405, { sendJson });
  assert.equal(methodMismatch, true);
  assert.equal(res405.statusCode, 405);

  const resMiss = createMockRes();
  const unmatched = await root.handle('GET', '/api/unknown', {}, resMiss, { sendJson });
  assert.equal(unmatched, false);
});
