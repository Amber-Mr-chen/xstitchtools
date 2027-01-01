# Isolated authentication and payment backend evidence

## Baseline and rollback

Platform read-only evidence identifies the execution-time default-branch head as `f5da11e18578804bd365d46f169fc38901c248ae`, equal to the pinned base. This is the source baseline and rollback point; no baseline difference was reported. This patch does not claim a Git operation, commit, deployment or test execution. Runtime must record the resulting preview version SHA and URL separately. Do not merge or deploy to production before the owner explicitly approves that exact preview version.

## Existing behavior and service identification

- `components/AccountArea.tsx` calls `/api/auth/config`, `/api/auth/google/start`, `/api/auth/me` and `/api/auth/logout`. It reads `shipsite_session_hint` before restoring an account. The supplied backend previously implemented none of these routes. The component names a Google flow, but this is not evidence that a Google client or platform identity service is configured, nor evidence that this component is mounted.
- `components/Paywall.tsx` and `components/ShipsitePlanAction.tsx` reference `/api/pay/checkout`. `backend/api.mjs` redirects checkout, return and portal to pricing; status reports not ready, plan remains free and webhook rejects with 403. No provider client, product mapping or callback verifier is present in the supplied implementation.
- `lib/shipsite-checkout.mjs` adapts hosted redirects; it is not a payment provider implementation and is not imported by the supplied Worker. `lib/paid-recovery.mjs` requires caller-supplied identity and transactions; the supplied Worker does not mount it.
- `content/pricing.json` explicitly says all current tools are free and no paid plan is sold. No price, paid tier or test product is invented by this patch.
- `wrangler.toml` names distinct preview and production D1 database IDs. Those declarations do not establish deployed isolation or identity/payment service availability. No new handler accesses either database. Shared account settings were not used as service evidence.

## Implemented boundary

The existing account API now returns explicit not-ready configuration and signed-out session state instead of missing-route responses. Login start and callback remain unavailable, regardless of environment flags or supplied codes. Logout enforces POST and same-origin requests, but returns unavailable: there is no verified session store to revoke, and clearing a browser cookie must not masquerade as server-side logout. No authentication cookie is issued or modified.

In preview, checkout, return and portal explicitly return 503 rather than presenting a pricing redirect as a checkout handoff. Webhooks return 403, including repeated events; no callback is authenticated or acknowledged as delivered. Status exposes a non-secret unconfigured reason. Production payment behavior and the existing free plan are unchanged. Merely adding environment variables cannot enable these routes. There is deliberately no substitute provider, mock login, mock sale, fallback database, migration or raw-photo endpoint.

`checks/preview-auth-payments.mjs` contains local deterministic refusal assertions: unavailable login and forged session restoration, logout method/origin boundaries, success/cancel/failure return-query rejection, repeated forged webhook rejection, no resource access and unchanged production sales refusal. These are negative safety checks, not successful login, payment lifecycle, authenticated callback or idempotent fulfillment tests. Execution is pending runtime.

## Outstanding implementation inputs

The supplied call chain does not identify an actual payment provider or an operational identity service. Before implementing an adapter, runtime must supply authorized site-specific service interface evidence, sandbox/test tenant identity, isolated test-account allowlist, session and cookie contract, test product/amount/currency mapping, and the actual callback authentication specification. Keep secrets in authorized runtime bindings, never in this document. Do not infer missing credentials from unrelated shared settings. Provider-specific authentication and fulfillment cannot safely be fabricated from the existing sales-paused stubs.

## Runtime evidence ledger — all pending / blocked

| Area | Current evidence | Required evidence before a pass |
| --- | --- | --- |
| Preview | Not deployed by this patch | Exact version SHA, isolated URL, noindex response, resource binding audit |
| Identity | UI endpoint contract only; unavailable backend | Actual service and sandbox tenant, test-account scope, successful login/logout/restoration and access-denial records; isolated cookie/session namespace and revocation evidence |
| Payment service | No provider implementation identified | Authorized site service contract, test-mode evidence and server-side product/amount/currency map |
| Callback code | Existing sales-paused handler; preview refusal added | Provider SDK verification, authenticated event validation, order ownership/amount/product checks and atomic duplicate-delivery protection |
| External callback registration | Unknown | Sandbox endpoint URL, registration ID/status, event types and service evidence source |
| Success | Blocked | Real sandbox order/event IDs, test-mode flag, amount/currency/product match and resulting isolated entitlement record |
| Cancellation/failure | Blocked | Actual service-supported test attempts, order state and evidence that no entitlement was granted |
| Duplicate callback | Only repeated rejection fixtures supplied | Authenticated event replay evidence, atomic event/order record and exactly one entitlement delivery |
| Free tools/privacy | Source unchanged; regression not run | Desktop/mobile tools, exports, free access, analytics consent and privacy-choice results |

Never mark a URL query, local fixture, configured flag or unexecuted assertion as real service verification. Runtime must separately record code completion, service configuration, external callback registration and real test results. Missing service access blocks the end-to-end loop, not a reason to enable production credentials. Independent preview configuration and noindex enforcement belong to the parallel configuration task and require runtime verification. No production user data may be read, migrated or overwritten.
