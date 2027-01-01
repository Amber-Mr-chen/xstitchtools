# Preview runtime guards

Source baseline supplied for this task: `f49c66de60588a40e01641374ae10b6ee9424d35`. This is the pre-patch source rollback point, not evidence of deployment or a newly verified main-branch checkout.

## Routing and search protection

Only the exact production hostname `xstitchtools.online` with `SHIPSITE_ENVIRONMENT=production` retains the existing Worker behavior. Every other environment/hostname combination receives `X-Robots-Tag: noindex, nofollow, noarchive` and `Cache-Control: no-store`. This includes assets, API responses, redirects, static errors and caught handler failures. Preview `/robots.txt` disallows all crawling. Production robots and all exported HTML, canonical URLs, titles, descriptions, links and pricing remain untouched. Host decisions use the request URL, never forwarded headers.

## Fail-closed isolation

Non-production requests can read existing disabled auth configuration, signed-out identity, payment readiness and free-plan metadata. Consent-cookie revocation remains available. All other API calls are refused before reaching the backend, including contact and analytics database writes. Existing static tools and routes continue to use ASSETS; photos are not uploaded by these guards.

The consistency check requires explicit preview environment, HTTPS, an exact NEXT_PUBLIC_SITE_URL origin, an exact host entry in comma-separated SHIPSITE_PREVIEW_HOSTS (no wildcards), SHIPSITE_AUTH_MODE=test, SHIPSITE_PAYMENTS_MODE=test, a non-production SHIPSITE_PREVIEW_DATABASE_ID, a dedicated PREVIEW_DB binding and no DB binding. These deployment assertions alone cannot prove resource isolation. Shipsite must separately verify actual bound resource IDs. Even a consistent configuration does not enable login, payments or database writes: reviewed service adapters are absent from this snapshot. No provider, callback registration or entitlement delivery is inferred from shared settings.

Current wrangler preview configuration intentionally lacks these isolation assertions and bindings, so capabilities remain closed. No deployment configuration or production target is changed by this patch.

## Evidence boundaries

The check script includes local fixture response matrices and refusal checks only. It does not validate real identity, session restoration, provider sandbox checkout, callback registration/authentication, repeated genuine callbacks or entitlement delivery. It is not browser regression evidence for desktop/mobile exports or analytics consent. Those checks and the accessible isolated preview URL must be recorded by the runtime separately. No production deployment, merge, live charge or production login activation is authorized. The owner must approve the specific preview version before release.
