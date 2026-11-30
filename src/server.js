import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RankingStore } from './rankingStore.js';
import { Router } from './router.js';
import { createAuthRouter } from './routes/authRouter.js';
import { createRankingRouter } from './routes/rankingRouter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DEFAULT_RANKING_FILE = path.join(ROOT_DIR, 'data', 'ranking.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const MAX_BODY_BYTES = 16 * 1024;
const CLIENT_ROUTES = new Set(['/', '/login', '/jogo']);

function sendJson(res, statusCode, data, extraHeaders = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(payload);
}

async function readJsonBody(req) {
  let totalBytes = 0;
  const chunks = [];

  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > MAX_BODY_BYTES) {
      const err = new Error('Corpo da requisição excede o limite permitido.');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    const err = new Error('Corpo JSON obrigatório.');
    err.statusCode = 400;
    throw err;
  }

  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('JSON inválido.');
    err.statusCode = 400;
    throw err;
  }
}

async function serveStaticFile(reqPath, publicDir, res) {
  const target = CLIENT_ROUTES.has(reqPath) ? 'index.html' : reqPath.replace(/^\/+/, '');
  const resolved = path.resolve(publicDir, target);
  const publicRoot = path.resolve(publicDir) + path.sep;

  if (resolved !== path.resolve(publicDir) && !resolved.startsWith(publicRoot)) {
    sendJson(res, 403, { error: 'Acesso negado.' });
    return;
  }

  try {
    const stat = await fs.stat(resolved);
    if (!stat.isFile()) {
      sendJson(res, 404, { error: 'Arquivo não encontrado.' });
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const content = await fs.readFile(resolved);

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': content.length
    });
    res.end(content);
  } catch (error) {
    if (error.code === 'ENOENT') {
      sendJson(res, 404, { error: 'Recurso não encontrado.' });
      return;
    }
    throw error;
  }
}

/**
 * Creates the HTTP server for Mind Rush.
 * @param {{ publicDir?: string, rankingFile?: string }} [options]
 */
export function createAppServer(options = {}) {
  const publicDir = options.publicDir ?? DEFAULT_PUBLIC_DIR;
  const rankingFile = options.rankingFile ?? DEFAULT_RANKING_FILE;
  const store = new RankingStore(rankingFile);

  const apiRouter = new Router();
  apiRouter.get('/health', (_req, res) => {
    sendJson(res, 200, { status: 'ok', app: 'Mind Rush' });
  });
  apiRouter.use('/auth', createAuthRouter());
  apiRouter.use('/ranking', createRankingRouter(store));

  const rootRouter = new Router();
  rootRouter.use('/api', apiRouter);

  const server = http.createServer(async (req, res) => {
    try {
      const requestUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = decodeURIComponent(requestUrl.pathname);

      const handled = await rootRouter.handle(req.method || 'GET', pathname, req, res, {
        sendJson,
        readJsonBody
      });

      if (handled) return;

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'Método não permitido.' });
        return;
      }

      await serveStaticFile(pathname, publicDir, res);
    } catch (error) {
      const status = error.statusCode || 500;
      const message = status >= 500 ? 'Erro interno do servidor.' : error.message;
      sendJson(res, status, { error: message });
    }
  });

  return { server, store, router: rootRouter };
}

const isDirectExecution = process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isDirectExecution) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  const { server } = createAppServer();

  server.listen(port, host, () => {
    console.log(`Mind Rush rodando em http://${host}:${port}`);
  });
}
