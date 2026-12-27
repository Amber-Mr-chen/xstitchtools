# Printing options preview

## Scope and baseline

This isolated preview keeps the existing `symbolPdf` pagination, page map, row and column coordinates, page numbering, center note, legend, and joining instructions. The default call remains the standard mode; no free-print entitlement, paid-print planning, pricing, or payment configuration is changed.

The repository evidence identifies `main` as the maintenance baseline at `d78ef72434d9` (the pinned source commit has no file differences from that baseline). Production is associated with `xstitchtools.online` / Worker `xstitchtools`, but no live or real-device evidence is supplied here.

## Implemented

- `symbolPdf` accepts an optional display mode without changing the existing three-argument call.
- `large` increases only grid and legend symbol text size.
- `high-contrast` renders the legend swatches and grid cells in black and white while retaining the same stable symbol-to-thread mapping.
- Standard mode keeps the existing drawing and pagination calculations unchanged.
- `scripts/check-print-grid.mjs` uses `checks/fixtures/stitch-print-grid.json` to check standard, large, and high-contrast page reconstruction over a 83 × 103 multi-color grid. The fixture crosses both page boundaries, includes a one-cell edge remainder, and checks every source cell appears exactly once.

## Evidence boundary

The regression script is a deterministic repository check, not a browser, print-driver, desktop, mobile, or visual clarity result. Those checks remain **待验证** until the runtime executes them. The supplied `WorkspacePage.tsx` contains no symbol-print entry or call site, so this task could not safely wire a new mode selector into an entry that is not present in the readable/writable source context. The API is therefore implemented as an additive compatibility surface, while entry integration and actual output inspection remain **受阻/待衔接** rather than being claimed as complete.

No independent baseline comparison, PDF visual inspection, live production verification, or real-device verification is claimed here.
