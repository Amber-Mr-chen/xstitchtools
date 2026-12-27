# Stitch experience requirements ledger

## Evidence and maintenance baseline

- Source: the owner's two received text sections and the task's original requirement record only. Attachments were not received; missing wording is not reconstructed.
- Baseline: current `main` head is `d78ef72434d9622e3215d45ddb5f73d3095d872f`, exactly the pinned SHA. No older internal snapshot was imported.
- Production association: the recorded target is `xstitchtools.online` / Worker `xstitchtools`; this repository snapshot contains the target configuration, but no independent production release or live-access evidence was supplied to this task. Status: **待验证**.
- Owner-provided historical test scale is background only, not an independently repeated result. Desktop/mobile browser, CSV, and live production checks remain **待验证**.
- This is an isolated preview patch. No merge, publish, database, payment, user, subscription, or entitlement change is made here.

## Item-by-item ledger

| Requirement | Current state | Change | Acceptance evidence/status |
|---|---|---|---|
| Current main and production maintenance baseline | Main equals pinned SHA; production release evidence unavailable | Recorded the relationship and limitation | **待验证** for live association; no old snapshot imported |
| Non-negative inventory, up to two decimals, comma decimal, skeins/meters | Existing input stripped non-digits and supported whole skeins only | Added shared parser and unit conversion at 8 m/skein; raw input remains in the field | **已实现** in source; deterministic/runtime and desktop/mobile checks **待验证** |
| Invalid inventory must show English error, preserve raw text, and block CSV | Invalid text was silently changed | Strict parser rejects negative, exponent, repeated separators, invalid/non-finite values; export disabled while any error exists | **已实现** in source; browser export interaction **待验证** |
| Shared calculation and 13.144 m matrix | Existing calculation floored stock and mixed display semantics | `inventoryLine` shares parsing, conversion, missing-meter and ceil-per-color purchase logic | **已实现** in source; numeric matrix and UI/CSV parity **待验证** |
| Preserve strands, waste, and fabric calculations | Existing fabric and floss controls present | Kept existing formula and fabric cut controls; inventory uses the same estimated meter result | **已实现** in source; regression export check **待验证** |
| Desktop/mobile interaction and export | No execution evidence supplied | Kept responsive table structure and documented required verification | **待验证**; no真机 evidence claimed |
| Actual stitch progress, recovery, unfinished-cell location, print options, privacy/refunds | Not part of this task's writable implementation and exact English label was not supplied | Not changed or invented | **文字未收到/待后续授权** as applicable |
| Email display only after confirmed receipt | No receipt evidence supplied | No email added or removed | **受阻：未收到收信证据** |
| Second-stage independent search tools | Not implemented | Only future scope is recorded below | **已实现（未创建页面）** |

## Evidence boundary

The source changes establish the implementation path but do not claim browser, real-device, production, or independent historical test results. Any technical limitation or alternative requiring owner approval is reported rather than silently substituted.

## Future planning only

After core acceptance, separately plan fabric calculation, floss calculation, color matching, isolated-stitch cleanup, chart editing, and progress-tracking search entry points. Each future page must have a real corresponding tool, independent inputs/outputs, a real example, explanation, FAQ, and a return link to the main tool. No empty shell pages are created in this phase.
