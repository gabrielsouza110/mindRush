/**
 * Simple client-side SPA Router using the History API.
 */
export class ClientRouter {
  constructor() {
    this.routes = new Map();
    this.fallbackRoute = '/login';
    this.guard = null;

    window.addEventListener('popstate', () => {
      this.resolve(window.location.pathname, { replace: true });
    });
  }

  /**
   * Registers a view handler for a path.
   * @param {string} path
   * @param {(path: string) => void} handler
   */
  on(path, handler) {
    this.routes.set(normalizeRoute(path), handler);
    return this;
  }

  /**
   * Registers a navigation guard that can redirect to another path.
   * @param {(targetPath: string) => string | null} guardFn
   */
  beforeEach(guardFn) {
    this.guard = guardFn;
    return this;
  }

  /**
   * Navigates to a route and updates browser history.
   * @param {string} path
   * @param {{ replace?: boolean }} [options]
   */
  navigate(path, options = {}) {
    this.resolve(path, options);
  }

  /**
   * Resolves the given path, applies route guard, updates URL if needed, and runs handler.
   * @param {string} rawPath
   * @param {{ replace?: boolean }} [options]
   */
  resolve(rawPath, options = {}) {
    let target = normalizeRoute(rawPath);

    if (!this.routes.has(target)) {
      target = this.fallbackRoute;
    }

    if (this.guard) {
      const redirected = this.guard(target);
      if (redirected && normalizeRoute(redirected) !== target) {
        target = normalizeRoute(redirected);
        options = { ...options, replace: true };
      }
    }

    if (window.location.pathname !== target) {
      if (options.replace) {
        window.history.replaceState({}, '', target);
      } else {
        window.history.pushState({}, '', target);
      }
    }

    const handler = this.routes.get(target);
    if (handler) {
      handler(target);
    }
  }
}

function normalizeRoute(path) {
  if (!path || path === '/') return '/jogo';
  const clean = path.replace(/\/+$/, '');
  return clean.startsWith('/') ? clean : `/${clean}`;
}
