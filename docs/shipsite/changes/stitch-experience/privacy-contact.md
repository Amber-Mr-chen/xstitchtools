# Privacy, contact and refund entry preview record

## Baseline and evidence boundary

- Pinned source baseline: `53a2d7dbb81040007e7592706b2d7e73384b03ba`.
- The supplied repository comparison reports the default branch at `d78ef72434d9`, with no file differences against the pinned base. No older internal snapshot was imported.
- The recorded production target remains `xstitchtools.online` / Worker `xstitchtools`.
- This is an isolated preview patch. It does not merge, publish, change the database, payment configuration, user data, subscriptions or entitlements.
- The owner-provided historical test scale is background only. No desktop, mobile, real-device, production or independent receipt test is claimed here.

## Changes and source evidence

| Item | Change | Source evidence and status |
|---|---|---|
| Drafts and manual saves | Privacy copy now distinguishes automatic browser drafts, manual project saves, local storage, missing unsaved work and no photo/undo-history boundary. | `components/native/Patterns.tsx` writes drafts and saved projects to `localStorage`, excludes the photo from the saved payload and reports storage failures. **Source-aligned; runtime verification pending.** |
| Stitch-cell records and estimates | Privacy copy explains that recorded cells drive actual progress, while hand-entered percentages remain estimates without invented cells. | `lib/stitch-progress.ts` excludes non-stitchable cells and computes actual records; `components/native/Patterns.tsx` labels actual versus estimated progress. **Source-aligned; runtime verification pending.** |
| Inventory and backups | Privacy copy identifies inventory as local project data and states that JSON backups contain chart/project information but not the original photo. | `components/native/Patterns.tsx` serializes chart codes, name, palette and progress for backup and import. Inventory implementation evidence is recorded in `docs/shipsite/changes/stitch-experience/inventory.md`; **browser/export parity remains待验证**. |
| Photos | Privacy copy keeps the in-browser/no-original-photo-upload boundary without claiming an independent device test. | Existing site/tool configuration declares in-browser processing and existing privacy text stated the same boundary. **Source statement retained; actual browser/network behavior待验证.** |
| Contact form and old contact route | Contact copy keeps the existing `/api/contact` form and clarifies what to include and not include. | `components/native/ContactPage.tsx` retains `data-shipsite-contact`, email/message fields and status handling; `backend/api.mjs` retains `/api/contact`. **Source-aligned; submission and delivery verification pending.** |
| Formal refund policy | `/refunds/` is explicitly the formal policy and cancellation page. Terms, current free printing, future Print Pro status and existing refund conditions are retained. | Existing `content/refund.json` policy language was moved into the formal policy page without changing the stated rights. **Text comparison/runtime link verification pending.** |
| Refund request entry | `/refund/` is explicitly a request-entry page linking to the policy and support form; it does not create a new payment or entitlement flow. | Existing route and footer link are retained; content now separates request preparation from policy. **Runtime navigation verification pending.** |
| Statistics and privacy choice | No analytics loader, consent control or privacy-choice behavior was changed. | `components/Analytics.tsx` retains accept/reject settings and revocation; `components/SiteChrome.tsx` retains the shared footer analytics mount. **Diff/interaction checks pending.** |
| Official-domain email | No clickable email was added. | `lib/site-config.json` contains a configured `contactEmail`, but the supplied evidence contains no proof that the mailbox is configured and can receive mail. **受阻：收信证据未提供；未创建收费邮箱、未删除旧联系方式。** |
| Second-stage search tools | No pages or empty shells were created. | No writable files outside this privacy/contact/refund scope were changed. **已遵守；后续规划 only.** |

## Verification status

- Deterministic source comparison: **待运行 by runtime/CI**.
- Refund links, contact form, privacy-choice link and footer preservation: **待运行 by runtime/CI**.
- Desktop and mobile rendering of footer, contact, privacy and both refund pages: **待验证**; no真机 evidence is claimed.
- Email display condition: **受阻**, because normal receipt evidence is absent; the patch intentionally adds no email.
- Preview/build/live deployment: **待由运行时提供**. No merge or publication is claimed.
