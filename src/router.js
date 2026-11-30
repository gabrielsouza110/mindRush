/**
 * Minimal Express-style Router for Node.js http servers.
 */
export class Router {
  constructor() {
    this.routes = [];
  }

  /**
   * Registers a route handler for a specific HTTP method and path.
   * @param {string} method
   * @param {string} routePath
   * @param {Function} handler
   */
  add(method, routePath, handler) {
    this.routes.push({
      type: 'route',
      method: method.toUpperCase(),
      path: normalizePath(routePath),
      handler
    });
    return this;
  }

  get(routePath, handler) {
    return this.add('GET', routePath, handler);
  }

  post(routePath, handler) {
    return this.add('POST', routePath, handler);
  }

  delete(routePath, handler) {
    return this.add('DELETE', routePath, handler);
  }

  /**
   * Mounts a sub-router at a path prefix.
   * @param {string} prefix
   * @param {Router} subRouter
   */
  use(prefix, subRouter) {
    this.routes.push({
      type: 'router',
      prefix: normalizePath(prefix),
      router: subRouter
    });
    return this;
  }

  /**
   * Attempts to match and execute a route for the given request/method/pathname.
   * Returns true if a route matched and handled the request, false otherwise.
   * @param {string} method
   * @param {string} pathname
   * @param {import('node:http').IncomingMessage} req
   * @param {import('node:http').ServerResponse} res
   * @param {Record<string, unknown>} [context]
   * @returns {Promise<boolean>}
   */
  async handle(method, pathname, req, res, context = {}) {
    const cleanMethod = method.toUpperCase();
    const cleanPath = normalizePath(pathname);

    let pathMatchedOtherMethod = false;

    for (const entry of this.routes) {
      if (entry.type === 'router') {
        const prefix = entry.prefix;
        if (cleanPath === prefix || cleanPath.startsWith(`${prefix}/`)) {
          const subPath = cleanPath === prefix ? '/' : cleanPath.slice(prefix.length);
          const handled = await entry.router.handle(cleanMethod, subPath, req, res, context);
          if (handled) return true;
        }
        continue;
      }

      if (entry.path === cleanPath) {
        if (entry.method === cleanMethod) {
          await entry.handler(req, res, context);
          return true;
        }
        pathMatchedOtherMethod = true;
      }
    }

    if (pathMatchedOtherMethod && !res.headersSent) {
      context.sendJson(res, 405, { error: 'Método não permitido.' });
      return true;
    }

    return false;
  }
}

function normalizePath(p) {
  if (!p || p === '/') return '/';
  const cleaned = p.replace(/\/+$/, '');
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
}
