import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../src/server.js';

async function startTestServer() {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mind-rush-http-'));
  const rankingFile = path.join(tempDir, 'ranking.json');
  const { server } = createAppServer({ rankingFile });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    close: async () => {
      await new Promise((resolve) => server.close(resolve));
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  };
}

test('HTTP server serves HTML, health, and ranking CRUD endpoints', async () => {
  const ctx = await startTestServer();
  try {
    const healthRes = await fetch(`${ctx.baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, 'ok');

    const indexRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(indexRes.status, 200);
    assert.match(indexRes.headers.get('content-type') || '', /text\/html/);
    const html = await indexRes.text();
    assert.match(html, /Mind Rush/);

    const emptyRankingRes = await fetch(`${ctx.baseUrl}/api/ranking`);
    assert.equal(emptyRankingRes.status, 200);
    const emptyRanking = await emptyRankingRes.json();
    assert.deepEqual(emptyRanking.entries, []);
    assert.equal(emptyRanking.record, 0);

    const postRes = await fetch(`${ctx.baseUrl}/api/ranking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Marina',
        score: 850,
        level: 4,
        avgReactionMs: 295,
        mode: 'caos'
      })
    });
    assert.equal(postRes.status, 201);
    const postJson = await postRes.json();
    assert.equal(postJson.isNewRecord, true);
    assert.equal(postJson.record, 850);
    assert.equal(postJson.entries[0].name, 'Marina');

    const badRes = await fetch(`${ctx.baseUrl}/api/ranking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'X', score: -10, level: 1 })
    });
    assert.equal(badRes.status, 400);

    const delRes = await fetch(`${ctx.baseUrl}/api/ranking`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    const delJson = await delRes.json();
    assert.deepEqual(delJson.entries, []);
  } finally {
    await ctx.close();
  }
});

test('HTTP server handles player login, session cookie, logout, and client routes', async () => {
  const ctx = await startTestServer();
  try {
    const loginPage = await fetch(`${ctx.baseUrl}/login`);
    assert.equal(loginPage.status, 200);
    assert.match(loginPage.headers.get('content-type') || '', /text\/html/);

    const gamePage = await fetch(`${ctx.baseUrl}/jogo`);
    assert.equal(gamePage.status, 200);
    assert.match(gamePage.headers.get('content-type') || '', /text\/html/);

    const anonMe = await fetch(`${ctx.baseUrl}/api/auth/me`);
    assert.equal(anonMe.status, 200);
    assert.deepEqual(await anonMe.json(), { authenticated: false, player: null });

    const emptyLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '   ' })
    });
    assert.equal(emptyLogin.status, 400);

    const loginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '  Carlos Silva  ' })
    });
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers.get('set-cookie') || '';
    assert.match(setCookie, /mind_rush_player=/);
    const cookiePair = setCookie.split(';')[0];
    assert.deepEqual(await loginRes.json(), {
      authenticated: true,
      player: { name: 'Carlos Silva' }
    });

    const authMe = await fetch(`${ctx.baseUrl}/api/auth/me`, {
      headers: { Cookie: cookiePair }
    });
    assert.equal(authMe.status, 200);
    assert.deepEqual(await authMe.json(), {
      authenticated: true,
      player: { name: 'Carlos Silva' }
    });

    const rankingFromSession = await fetch(`${ctx.baseUrl}/api/ranking`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair
      },
      body: JSON.stringify({ score: 450, level: 3, avgReactionMs: 320, mode: 'normal' })
    });
    assert.equal(rankingFromSession.status, 201);
    const savedRanking = await rankingFromSession.json();
    assert.equal(savedRanking.entry.name, 'Carlos Silva');

    const logoutRes = await fetch(`${ctx.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookiePair }
    });
    assert.equal(logoutRes.status, 200);
    assert.match(logoutRes.headers.get('set-cookie') || '', /Max-Age=0/);
    assert.deepEqual(await logoutRes.json(), { authenticated: false, player: null });
  } finally {
    await ctx.close();
  }
});

test('HTTP server blocks path traversal attempts', async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/../package.json`);
    assert.ok(res.status === 403 || res.status === 404);
  } finally {
    await ctx.close();
  }
});
