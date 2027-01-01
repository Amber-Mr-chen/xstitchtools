import assert from 'node:assert/strict';
import { api } from '../backend/api.mjs';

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
console.log('Local unconfigured-service refusal checks completed; real login, sandbox payment, callback authentication and entitlement delivery remain BLOCKED, not verified.');
