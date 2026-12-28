import { api } from './backend/api.mjs';

// Wrangler uploads this source entry alongside the static Next export.
// Keep API requests in the backend rather than the static 404 handler.
export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return api(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
