import { useEffect, useState, useMemo } from "react";
import { threads } from "@/lib/chart";
import { parseInventoryInput, type InventoryUnit } from "@/lib/inventory";
const key = "xstitch.stock.meters.1";
export { key as stockKey, validate as validateStock };
type Amounts = Record<string, number>;
const codes = new Map(threads.map((t, i) => [t.code, i]));
function validate(d: Amounts) {
  if (
    !d ||
    Array.isArray(d) ||
    typeof d !== "object" ||
    Object.entries(d).some(
      ([k, v]) => !codes.has(k) || !Number.isFinite(v) || v < 0 || v > 800000,
    )
  )
    throw Error();
  return d;
}
export function useFloss() {
  const [meters, set] = useState<Amounts>({}),
    [warning, warn] = useState("");
  useEffect(() => {
    function sync() {
      try {
        set(validate(JSON.parse(localStorage.getItem(key) || "{}")));
      } catch {
        warn("Local storage unavailable. Export your stock before leaving.");
      }
    }
    function onChange(e: StorageEvent) {
      if (!e.key || e.key === key) sync();
    }
    sync();
    window.addEventListener("storage", onChange);
    return () => window.removeEventListener("storage", onChange);
  }, []);
  function save(d: Amounts) {
    validate(d);
    set(d);
    try {
      localStorage.setItem(key, JSON.stringify(d));
      warn("");
    } catch {
      warn("Storage unavailable. Export your stock before leaving.");
    }
  }
  const ids = Object.keys(meters)
    .filter((k) => meters[k] > 0)
    .map((k) => codes.get(k)!);
  return { meters, save, ids, warning };
}
export type Floss = ReturnType<typeof useFloss>;
export function quantity(m: number, unit: InventoryUnit) {
  return m ? String(+(m / (unit === "meters" ? 1 : 8)).toFixed(8)) : "";
}
export function MyFloss({ stock }: { stock: Floss }) {
  const [opened, open] = useState(false);
  const [code, pick] = useState("310"),
    [amount, write] = useState("1"),
    [unit, choose] = useState<InventoryUnit>("skeins"),
    [message, say] = useState("");
  const normalized = code.trim().toUpperCase();
  const suggestions = useMemo(() => {
    if (!opened) return [];
    const term = normalized.toLowerCase();
    return threads.filter(t => t.code.toLowerCase().startsWith(term) || t.name.toLowerCase().includes(term)).slice(0, 40);
  }, [opened, normalized]);
  function add() {
    const v = parseInventoryInput(amount, unit);
    if (!codes.has(normalized) || !v.ok || !amount || v.meters > 800000)
      return say("Enter a listed DMC code and a valid quantity.");
    stock.save({ ...stock.meters, [normalized]: v.meters });
    say("Updated DMC " + normalized);
  }
  async function load(file: File) {
    try {
      if (file.size > 50000) throw Error();
      const lines = (await file.text()).trim().split(/\r?\n/);
      if (lines.shift()?.trim().toLowerCase() !== "dmc,meters") throw Error();
      const d: Amounts = {};
      for (const line of lines) {
        const [k, v, ...rest] = line.split(",");
        if (
          rest.length ||
          !codes.has(k) ||
          !/^\d+(\.\d{1,8})?$/.test(v) ||
          k in d
        )
          throw Error();
        d[k] = Number(v);
      }
      validate(d);
      if (
        lines.length &&
        confirm(
          "Update " +
            lines.length +
            " DMC quantities? Other colors stay unchanged.",
        )
      ) {
        stock.save({ ...stock.meters, ...d });
        say("Stock imported.");
      }
    } catch {
      say(
        "Check the CSV. Use DMC,meters as the header and one line per shade.",
      );
    }
  }
  return (
    <details className="stock" onToggle={e=>open(e.currentTarget.open)}>
      <summary>My floss · {stock.ids.length} colors</summary>
      <p>
        Saved in this browser. Set the total you own. One skein is 8 meters.
      </p>
      <div className="brushes">
        <label>
          DMC code
          <input
            list="codes"
            value={code}
            onChange={(e) => pick(e.target.value)}
          />
        </label>
        <datalist id="codes">
          {suggestions.map((t) => (
            <option key={t.code} value={t.code}>
              {t.name}
            </option>
          ))}
        </datalist>
        <label>
          Quantity
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => write(e.target.value)}
          />
        </label>
        <select
          aria-label="Quantity unit"
          value={unit}
          onChange={(e) => choose(e.target.value as InventoryUnit)}
        >
          <option value="skeins">Skeins</option>
          <option value="meters">Meters</option>
        </select>
        <button type="button" onClick={add}>
          Set stock
        </button>
      </div>
      <p role="status">
        {message} {stock.warning}
      </p>
      {stock.ids.map((i) => {
        const t = threads[i];
        return (
          <div key={i}>
            <i className="dot" style={{ background: t.hex }} /> {t.code} ·{" "}
            {stock.meters[t.code]} m{" "}
            <button
              type="button"
              onClick={() => stock.save({ ...stock.meters, [t.code]: 0 })}
            >
              Remove {t.code}
            </button>
          </div>
        );
      })}
      <a
        download="my-floss.csv"
        href={
          "data:text/csv;charset=utf-8," +
          encodeURIComponent(
            [
              "DMC,meters",
              ...stock.ids.map(
                (i) =>
                  threads[i].code +
                  "," +
                  quantity(stock.meters[threads[i].code], "meters"),
              ),
            ].join("\r\n"),
          )
        }
      >
        Export stock CSV
      </a>
      <label>
        Import stock CSV (DMC,meters)
        <input
          type="file"
          accept=".csv"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void load(f);
            e.target.value = "";
          }}
        />
      </label>
    </details>
  );
}
