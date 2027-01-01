import { useMemo, useState } from "react";
import { metersPerStitch } from "@/lib/optimize";
import { type Chart, threads, stats } from "@/lib/chart";
import { cutSize } from "@/lib/fabric";
import {
  inventoryLine,
  type InventoryLine,
  type InventoryUnit,
} from "@/lib/inventory";

import { type Floss, quantity } from "./Floss";
import { parseInventoryInput } from "@/lib/inventory";
export function Supplies({
  speed,
  pace,
  daily,
  hours,
  strands,
  setStrands,
  extra,
  setExtra,
  price,
  priceAt,
  chart,
  count,
  inventory,
}: {
  chart: Chart;
  count: number;
  inventory: Floss;
  strands: number;
  setStrands: (n: number) => void;
  extra: number;
  setExtra: (n: number) => void;
  price: string;
  priceAt: (p: string) => void;
  speed: string;
  pace: (s: string) => void;
  daily: string;
  hours: (s: string) => void;
}) {
  const [margin, setMargin] = useState(3),
    [unit, setUnit] = useState<InventoryUnit>("skeins"),
    [draft, setDraft] = useState<Record<number, string>>({});
  const value = (id: number) =>
    draft[id] ?? quantity(inventory.meters[threads[id].code], unit);
  function change(id: number, raw: string) {
    const v = parseInventoryInput(raw, unit);
    setDraft({ ...draft, [id]: raw });
    if (v.ok)
      inventory.save({ ...inventory.meters, [threads[id].code]: v.meters });
  }
  const { w, h } = chart,
    info = useMemo(() => stats(chart), [chart]);
  const [opened, open] = useState(false);
  const lines: InventoryLine[] = info.ids.map((id) => {
    const stitches = info.counts.get(id)!;
    const length = stitches * metersPerStitch(count, strands, extra);
    return inventoryLine(id, stitches, length, value(id), unit);
  });
  const hasErrors = lines.some((line) => !line.stock.ok);
  function csv() {
    if (hasErrors) return;
    const rows = [
      [
        "DMC",
        "Color",
        "Stitches",
        "Estimated meters",
        "Stock " + unit,
        "Missing meters",
        "Buy skeins",
      ],
      ...lines.map((l) => [
        threads[l.id].code,
        threads[l.id].name,
        l.stitches,
        l.estimatedMeters.toFixed(3),
        l.stock.ok ? l.stock.value : "",
        l.missingMeters.toFixed(3),
        l.buy,
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob(
        [
          rows
            .map((r) =>
              r
                .map((v) => '"' + String(v).replaceAll('"', '""') + '"')
                .join(","),
            )
            .join("\r\n"),
        ],
        { type: "text/csv" },
      ),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `DMC-${w}x${h}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return (
    <details className="xsSupply" onToggle={e=>open(e.currentTarget.open)}>
      <summary>Calculate fabric and thread</summary>
      {opened && <>
      <h3>Cut fabric · {count} ct</h3>
      <label>
        Margin per side{" "}
        <select value={margin} onChange={(e) => setMargin(+e.target.value)}>
          {[0, 1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={n}>
              {n} in
            </option>
          ))}
        </select>
      </label>
      <p>
        <b>
          {cutSize(w, count, String(margin))} ×{" "}
          {cutSize(h, count, String(margin))} in
        </b>{" "}
        · {cutSize(w, count, String(margin), true)} ×{" "}
        {cutSize(h, count, String(margin), true)} cm
      </p>
      <div className="brushes">
        <label>
          Strands
          <select value={strands} onChange={(e) => setStrands(+e.target.value)}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Extra floss
          <select value={extra} onChange={(e) => setExtra(+e.target.value)}>
            {[10, 20, 30, 40, 50].map((n) => (
              <option key={n} value={n}>
                {n}%
              </option>
            ))}
          </select>
        </label>
      </div>
      <h3>
        Shopping list ·{" "}
        {hasErrors
          ? "Check quantities"
          : `${lines.reduce((sum, x) => sum + x.buy, 0)} skeins to buy`}
      </h3>
      <div className="brushes">
        <label>
          Price per skein
          <input
            type="number"
            min="0"
            step="0.01"
            value={price}
            onChange={(e) => priceAt(e.target.value)}
          />
        </label>
        <label>
          Stitches per hour
          <input
            type="number"
            min="1"
            value={speed}
            onChange={(e) => pace(e.target.value)}
          />
        </label>
        <label>
          Hours per day
          <input
            type="number"
            min="0.1"
            max="24"
            step="0.1"
            value={daily}
            onChange={(e) => hours(e.target.value)}
          />
        </label>
      </div>
      {price && +price >= 0 && !hasErrors && (
        <p>
          Estimated floss cost in your currency ·{" "}
          {(lines.reduce((n, l) => n + l.buy, 0) * +price).toFixed(2)}
        </p>
      )}
      {+speed >= 1 && +daily >= 0.1 && +daily <= 24 && (
        <p>
          About {((info.total - (chart.done?.length || 0)) / +speed).toFixed(1)}{" "}
          hours left ·{" "}
          {Math.ceil(
            (info.total - (chart.done?.length || 0)) / +speed / +daily,
          )}{" "}
          stitching days at this pace.
        </p>
      )}
      {inventory.warning}
      <p>
        Estimated from all {info.total} full crosses. Stock is converted at 8
        meters per skein; buying is rounded up separately for each color.
      </p>
      <fieldset disabled={hasErrors} onChange={() => setDraft({})}>
        <legend>Stock unit</legend>
        <label>
          <input
            type="radio"
            name="inventory-unit"
            checked={unit === "skeins"}
            onChange={() => setUnit("skeins")}
          />{" "}
          Skeins (8 m each)
        </label>
        <label>
          <input
            type="radio"
            name="inventory-unit"
            checked={unit === "meters"}
            onChange={() => setUnit("meters")}
          />{" "}
          Meters
        </label>
      </fieldset>
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead>
            <tr>
              {[
                "DMC",
                "Sts",
                "Estimated m",
                "Stock",
                "Missing m",
                "Buy skeins",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <td title={threads[l.id].name}>
                  <i style={{ background: threads[l.id].hex }} />
                  {threads[l.id].code}
                </td>
                <td>{l.stitches}</td>
                <td>{l.estimatedMeters.toFixed(3)}</td>
                <td>
                  <input
                    aria-label={`Stock ${threads[l.id].code} in ${unit}`}
                    inputMode="decimal"
                    placeholder="0"
                    value={value(l.id)}
                    onBlur={() => {
                      if (l.stock.ok)
                        setDraft((d) => {
                          const copy = { ...d };
                          delete copy[l.id];
                          return copy;
                        });
                    }}
                    onChange={(e) => change(l.id, e.target.value)}
                  />
                  {!l.stock.ok && <small role="alert">{l.stock.error}</small>}
                </td>
                <td>{l.stock.ok ? l.missingMeters.toFixed(3) : "—"}</td>
                <td>{l.buy}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button onClick={csv} disabled={hasErrors} aria-disabled={hasErrors}>
        Download shopping list · CSV
      </button>
      {hasErrors && (
        <p role="alert">
          Fix the stock values above before exporting the shopping list.
        </p>
      )}
      </>}
    </details>
  );
}
