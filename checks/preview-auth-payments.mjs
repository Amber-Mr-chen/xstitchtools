import assert from 'node:assert/strict';
import { api } from '../backend/api.mjs';
import worker from '../worker.mjs';

// Local refusal checks only: no provider, network, database or real payment.
let resourceReads = 0;
const environment = mode => new Proxy({ SHIPSITE_ENVIRONMENT: mode }, {
  get(target, key) {
    if (['DB', 'PREVIEW_DB', 'AUTH', 'PAYMENTS'].includes(key)) {
      resourceReads++;
      throw new Error('Unconfigured handlers must not access resources');
    }
    return target[key];
  },
});
const origin = 'https://isolated-preview.example';
const request = (path, method = 'GET', headers = {}, body) => new Request(origin + path, { method, headers, body });

for (const mode of ['preview', 'production', undefined]) {
  const env = environment(mode);
  const config = await api(request('/api/auth/config'), env);
  assert.equal(config.status, 200);
  assert.equal((await config.json()).sign_in_ready, false);
  assert.equal(config.headers.get('Cache-Control'), 'no-store');
  const me = await api(request('/api/auth/me', 'GET', { Cookie: 'shipsite_session_hint=1; shipsite_session=forged' }), env);
  assert.equal(me.status, 401);
  assert.equal((await me.json()).signedIn, false);
  assert.equal((await api(request('/api/auth/google/start?returnTo=https://outside.example'), env)).status, 503);
  assert.equal((await api(request('/api/auth/google/callback?code=forged&state=forged'), env)).status, 503);
  assert.equal((await api(request('/api/auth/logout', 'GET'), env)).status, 405);
  assert.equal((await api(request('/api/auth/logout', 'POST', { Origin: 'https://outside.example' }), env)).status, 403);
  const logout = await api(request('/api/auth/logout', 'POST', { Origin: origin }), env);
  assert.equal(logout.status, 503);
  assert.equal(logout.headers.get('Set-Cookie'), null);
}

const preview = environment('preview');
for (const result of ['success', 'canceled', 'failed']) {
  const response = await api(request('/api/pay/return?checkout=' + result), preview);
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('Location'), null);
}
for (const path of ['/api/pay/checkout?plan=studio', '/api/pay/portal']) {
  assert.equal((await api(request(path), preview)).status, 503);
}
// Repeated forged callbacks must remain refusals, never acknowledge delivery.
for (let i = 0; i < 2; i++) {
  const response = await api(request('/api/pay/webhook', 'POST', { 'Content-Type': 'application/json' }, JSON.stringify({ id: 'fixture-event', status: 'paid' })), preview);
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'preview_service_unconfigured');
}
const status = await api(request('/api/pay/status'), preview);
const readiness = await status.json();
assert.equal(readiness.ready, false);
assert.equal(readiness.keysBound, false);
assert.deepEqual(readiness.products, []);
assert.equal((await api(request('/api/pay/plan'), preview)).status, 200);
assert.equal((await api(request('/api/exports/commit', 'POST'), preview)).status, 401);
// Existing production sales-paused behavior remains unchanged.
const production = environment('production');
assert.equal((await api(request('/api/pay/checkout'), production)).status, 303);
assert.equal((await api(request('/api/pay/webhook', 'POST'), production)).status, 403);
assert.equal(resourceReads, 0);

// Deterministic Worker response matrix; fixtures are not provider tests.
let databaseAccesses = 0;
const assets = {
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === '/throws') throw new Error('fixture asset failure');
    if (path === '/redirect') return Response.redirect(new URL('/tools/', req.url), 302);
    if (path === '/missing') return new Response('fixture 404', { status: 404 });
    if (path === '/robots.txt') return new Response('User-agent: *\nAllow: /\nDisallow: /api/\n');
    return new Response('fixture static body', { headers: { 'Content-Type': path.endsWith('.css') ? 'text/css' : 'text/html' } });
  },
};
const guardedEnv = values => ({
  ASSETS: assets,
  ...values,
  get DB() { databaseAccesses++; throw new Error('Must not access production data'); },
});
const paths = ['/', '/tools/', '/_next/static/site.css', '/missing', '/redirect', '/api/pay/status', '/api/unknown', '/robots.txt'];
for (const mode of ['preview', 'production', undefined, 'invalid']) {
  for (const host of ['isolated-preview.example', 'untrusted.example', 'xstitchtools.online']) {
    const productionRequest = mode === 'production' && host === 'xstitchtools.online';
    for (const path of paths) {
      const response = await worker.fetch(new Request(`https://${host}${path}`), guardedEnv({ SHIPSITE_ENVIRONMENT: mode }));
      assert.equal(response.headers.get('X-Robots-Tag'), productionRequest ? null : 'noindex, nofollow, noarchive');
      if (path === '/robots.txt') {
        assert.equal(await response.text(), productionRequest ? 'User-agent: *\nAllow: /\nDisallow: /api/\n' : 'User-agent: *\nDisallow: /\n');
      }
      if (path === '/redirect') {
        assert.equal(response.status, 302);
        assert.equal(response.headers.get('Location'), `https://${host}/tools/`);
      }
      if (path === '/missing') assert.equal(response.status, 404);
      if (path === '/tools/') assert.equal(await response.text(), 'fixture static body');
    }
    if (!productionRequest) {
      for (const path of ['/api/auth/google/start', '/api/auth/google/callback', '/api/auth/logout', '/api/pay/checkout', '/api/pay/webhook', '/api/exports/commit', '/api/contact', '/api/_site/events']) {
        const response = await worker.fetch(new Request(`https://${host}${path}`, { method: 'POST' }), guardedEnv({ SHIPSITE_ENVIRONMENT: mode }));
        assert.equal(response.status, 503);
        assert.equal(response.headers.get('Set-Cookie'), null);
        assert.equal(response.headers.get('Location'), null);
        assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive');
      }
      const failure = await worker.fetch(new Request(`https://${host}/throws`), guardedEnv({ SHIPSITE_ENVIRONMENT: mode }));
      assert.equal(failure.status, 503);
      assert.equal(failure.headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive');
    }
  }
}
assert.equal(databaseAccesses, 0);

const declaredPreview = {
  ASSETS: assets,
  SHIPSITE_ENVIRONMENT: 'preview',
  NEXT_PUBLIC_SITE_URL: origin,
  SHIPSITE_PREVIEW_HOSTS: 'isolated-preview.example',
  SHIPSITE_AUTH_MODE: 'test',
  SHIPSITE_PAYMENTS_MODE: 'test',
  SHIPSITE_PREVIEW_DATABASE_ID: 'fixture-isolated-db',
  PREVIEW_DB: {},
};
for (const overrides of [{}, { SHIPSITE_AUTH_MODE: 'live' }, { SHIPSITE_PAYMENTS_MODE: 'live' }, { SHIPSITE_PREVIEW_HOSTS: '*.example' }, { NEXT_PUBLIC_SITE_URL: 'https://other.example' }, { SHIPSITE_PREVIEW_DATABASE_ID: 'cba8404d-9f56-4eef-990d-96d3949f1678' }, { PREVIEW_DB: undefined }, { DB: {} }]) {
  const response = await worker.fetch(request('/api/pay/checkout'), { ...declaredPreview, ...overrides });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, Object.keys(overrides).length ? 'preview_configuration_invalid' : 'preview_service_unconfigured');
}
const productionRedirect = await worker.fetch(new Request('https://xstitchtools.online/api/pay/checkout'), { ASSETS: assets, SHIPSITE_ENVIRONMENT: 'production' });
assert.equal(productionRedirect.status, 303);
assert.equal(productionRedirect.headers.get('X-Robots-Tag'), null);
assert.equal(productionRedirect.headers.get('Location'), 'https://xstitchtools.online/pricing/');
console.log('Local unconfigured-service refusal checks completed; real login, sandbox payment, callback authentication and entitlement delivery remain BLOCKED, not verified.');
