import { Router } from '../router.js';
import { getPlayerFromRequest } from './authRouter.js';

/**
 * Creates the ranking router backed by RankingStore.
 * @param {import('../rankingStore.js').RankingStore} store
 */
export function createRankingRouter(store) {
  const router = new Router();

  router.get('/', async (_req, res, { sendJson }) => {
    const data = await store.getRanking();
    sendJson(res, 200, data);
  });

  router.post('/', async (req, res, { readJsonBody, sendJson }) => {
    const body = await readJsonBody(req);
    const sessionName = getPlayerFromRequest(req);

    try {
      const result = await store.addEntry({
        ...body,
        name: body?.name || sessionName || 'Anônimo'
      });
      sendJson(res, 201, result);
    } catch (validationError) {
      sendJson(res, 400, { error: validationError.message });
    }
  });

  router.delete('/', async (_req, res, { sendJson }) => {
    const result = await store.clear();
    sendJson(res, 200, result);
  });

  return router;
}
