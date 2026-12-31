export type InventoryUnit = "skeins" | "meters";

export type InventoryParse =
  | { ok: true; raw: string; value: number; meters: number }
  | { ok: false; raw: string; error: string };

const decimalPattern = /^\d+(?:[.,]\d{1,8})?$/;

/** Parse a stock value without normalising or deleting the visitor's input. */
export function parseInventoryInput(
  raw: string,
  unit: InventoryUnit = "skeins",
): InventoryParse {
  const value = String(raw);
  if (value === "") return { ok: true, raw: value, value: 0, meters: 0 };
  if (!decimalPattern.test(value)) {
    return {
      ok: false,
      raw: value,
      error: "Use up to eight decimal places.",
    };
  }
  const normalized = value.replace(",", ".");
  const parsed = Number(normalized);
  if (
    !Number.isFinite(parsed) ||
    parsed < 0 ||
    parsed > (unit === "meters" ? 800000 : 100000)
  ) {
    return {
      ok: false,
      raw: value,
      error: "Enter a finite, non-negative number in range.",
    };
  }
  return {
    ok: true,
    raw: value,
    value: parsed,
    meters: unit === "skeins" ? parsed * 8 : parsed,
  };
}

export function purchaseSkeins(
  estimatedMeters: number,
  stockMeters: number,
): number {
  if (!Number.isFinite(estimatedMeters) || !Number.isFinite(stockMeters))
    return 0;
  return Math.max(0, Math.ceil((estimatedMeters - stockMeters) / 8));
}

export type InventoryLine = {
  id: number;
  stitches: number;
  estimatedMeters: number;
  stock: InventoryParse;
  stockMeters: number;
  missingMeters: number;
  buy: number;
};

export function inventoryLine(
  id: number,
  stitches: number,
  estimatedMeters: number,
  rawStock: string,
  unit: InventoryUnit,
): InventoryLine {
  const stock = parseInventoryInput(rawStock, unit);
  const stockMeters = stock.ok ? stock.meters : 0;
  return {
    id,
    stitches,
    estimatedMeters,
    stock,
    stockMeters,
    missingMeters: stock.ok ? Math.max(0, estimatedMeters - stockMeters) : 0,
    buy: stock.ok ? purchaseSkeins(estimatedMeters, stockMeters) : 0,
  };
}
