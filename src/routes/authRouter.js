import { Router } from '../router.js';
import { sanitizePlayerName } from '../rankingStore.js';

export const PLAYER_COOKIE_NAME = 'mind_rush_player';

/**
 * Parses an HTTP Cookie header string into a key-value map.
 * @param {string | undefined} cookieHeader
 * @returns {Record<string, string>}
 */
export function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;

  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

/**
 * Reads the currently registered player name from request cookies.
 * @param {import('node:http').IncomingMessage} req
 * @returns {string | null}
 */
export function getPlayerFromRequest(req) {
  const cookies = parseCookies(req.headers.cookie);
  const raw = cookies[PLAYER_COOKIE_NAME];
  if (!raw || !raw.trim()) return null;
  return sanitizePlayerName(raw);
}

/**
 * Creates the authentication router for registering a player's name.
 */
export function createAuthRouter() {
  const router = new Router();

  router.get('/me', (req, res, { sendJson }) => {
    const name = getPlayerFromRequest(req);
    sendJson(res, 200, {
      authenticated: Boolean(name),
      player: name ? { name } : null
    });
  });

  router.post('/login', async (req, res, { readJsonBody, sendJson }) => {
    const body = await readJsonBody(req);
    const rawName = typeof body?.name === 'string' ? body.name.trim() : '';

    if (!rawName) {
      sendJson(res, 400, { error: 'Informe um nome de jogador para entrar.' });
      return;
    }

    const name = sanitizePlayerName(rawName);
    const encoded = encodeURIComponent(name);

    sendJson(
      res,
      200,
      { authenticated: true, player: { name } },
      {
        'Set-Cookie': `${PLAYER_COOKIE_NAME}=${encoded}; Path=/; HttpOnly; SameSite=Lax`
      }
    );
  });

  router.post('/logout', (_req, res, { sendJson }) => {
    sendJson(
      res,
      200,
      { authenticated: false, player: null },
      {
        'Set-Cookie': `${PLAYER_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`
      }
    );
  });

  return router;
}
