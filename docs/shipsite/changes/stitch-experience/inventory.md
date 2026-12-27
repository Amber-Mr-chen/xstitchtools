# Inventory implementation record

## Scope

This preview adds `lib/inventory.ts` as the single parser/conversion/purchase-calculation path used by the supplies shopping list. Existing fabric sizing, strands, waste, stitch counts, chart data, and CSV download structure are retained.

## Parsing contract

- Empty stock is treated as zero for the existing optional field.
- Accepted values are non-negative integers or decimals with at most two digits after `.` or one unambiguous decimal `,`.
- The original string is retained in React state and is never corrected by deleting characters.
- Signs, scientific notation, multiple separators, mixed separators, non-finite values, overflow, and other characters produce an English inline error.
- Stock in skeins is converted to meters using 8 meters per skein. Stock in meters is used directly.

## Calculation contract

`missingMeters = max(0, estimatedMeters - stockMeters)` and `buySkeins = max(0, ceil(missingMeters / 8))`. The same `InventoryLine` values feed the table and CSV. The existing estimated-meter formula continues to include strands and extra floss, and fabric cut calculation remains delegated to `cutSize`.

For an estimated 13.144 meters, the intended stock-in-skeins matrix is: 0 → 2 skeins, 0.5 → 2, 1 → 1, 1.5 → 1, and 2 → 0. This source record is an acceptance target, not a claim that the runtime or a device has independently executed it.

## Verification record

- Deterministic parser cases required by the task: valid decimals, comma decimals, negative values, exponent notation, empty input, repeated separators, invalid characters, and overflow. Status: **待验证 by runtime/CI**.
- Desktop and mobile input, inline error, unit switch, CSV blocking, and CSV unit consistency: **待验证**. No真机 result is claimed.
- Production/live verification: **待验证** and delegated to Shipsite; deployment target remains `xstitchtools.online` / `xstitchtools`.
