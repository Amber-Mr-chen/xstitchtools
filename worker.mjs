import { api } from './backend/api.mjs';

const productionHost = 'xstitchtools.online';
const productionDatabaseId = 'cba8404d-9f56-4eef-990d-96d3949f1678';
const noindex = 'noindex, nofollow, noarchive';

function previewConfigurationConsistent(url, env) {
  // These are deployment assertions, not provider readiness or authorization.
  // No combination of these values enables an unimplemented service adapter.
  if (env.SHIPSITE_ENVIRONMENT !== 'preview' || url.protocol !== 'https:' || url.hostname === productionHost) return false;
  try {
    const origin = new URL(env.NEXT_PUBLIC_SITE_URL);
    const hosts = (env.SHIPSITE_PREVIEW_HOSTS || '').split(',').map(host => host.trim()).filter(Boolean);
    if (origin.origin !== url.origin || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) return false;
    if (!hosts.includes(url.host)) return false;
    if (env.SHIPSITE_AUTH_MODE !== 'test' || env.SHIPSITE_PAYMENTS_MODE !== 'test') return false;
    if (!env.SHIPSITE_PREVIEW_DATABASE_ID || env.SHIPSITE_PREVIEW_DATABASE_ID === productionDatabaseId) return false;
    // Preview uses a dedicated binding; never fall back to the production DB.
    return Boolean(env.PREVIEW_DB) && !env.DB;
  } catch {
    return false;
  }
}

function unavailable(reason) {
  return Response.json({ error: reason, ready: false }, {
    status: 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}

async function dispatch(request, env, url, production) {
  const { pathname } = url;
  if (!production && pathname === '/robots.txt') {
    return new Response(request.method === 'HEAD' ? null : 'User-agent: *\nDisallow: /\n', {
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    if (!production) {
      const consistent = previewConfigurationConsistent(url, env);
      // Preserve truthful read-only readiness/free-plan responses and consent
      // revocation. Block every other API, including contact/analytics writes,
      // until reviewed adapters can use verified, isolated resources.
      const readOnly = request.method === 'GET' && [
        '/api/auth/config', '/api/auth/me', '/api/pay/status', '/api/pay/plan',
      ].includes(pathname);
      if (!readOnly && pathname !== '/api/_site/analytics-revoke') {
        return unavailable(consistent ? 'preview_service_unconfigured' : 'preview_configuration_invalid');
      }
      // A mislabeled environment must never select production backend behavior.
      return api(request, {
        SHIPSITE_ENVIRONMENT: 'preview',
        SHIPSITE_PROJECT_ID: env.SHIPSITE_PROJECT_ID,
      });
    }
    return api(request, env);
  }
  return env.ASSETS.fetch(request);
}

// Wrangler runs this entry before all static assets. Wrap the final response,
// including redirects, API refusals and caught failures, not just HTML pages.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const production = env.SHIPSITE_ENVIRONMENT === 'production' && url.hostname === productionHost;
    let response;
    try {
      response = await dispatch(request, env, url, production);
    } catch (error) {
      // Preserve production's existing exception behavior.
      if (production) throw error;
      response = unavailable('preview_request_failed');
    }
    if (production) return response;
    const headers = new Headers(response.headers);
    headers.set('X-Robots-Tag', noindex);
    headers.set('Cache-Control', 'no-store');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
