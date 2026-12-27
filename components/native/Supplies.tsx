import { useState } from "react";
import { type Chart, threads, stats } from "@/lib/chart";
import { cutSize } from "@/lib/fabric";
import {
  inventoryLine,
  type InventoryLine,
  type InventoryUnit,
} from "@/lib/inventory";

export function Supplies({ chart, count }: { chart: Chart; count: number }) {
  const [strands, setStrands] = useState(2),
    [margin, setMargin] = useState(3),
    [extra, setExtra] = useState(20),
    [unit, setUnit] = useState<InventoryUnit>("skeins"),
    [stock, setStock] = useState<Record<number, string>>({});
  const { w, h } = chart,
    info = stats(chart);
  const lines: InventoryLine[] = info.ids.map((id) => {
    const stitches = info.counts.get(id)!;
    const length =
      (((stitches * (2 * Math.SQRT2 + 2) * 0.0254) / count) *
        strands *
        (1 + extra / 100)) /
      6;
    return inventoryLine(id, stitches, length, stock[id] || "", unit);
  });
  const hasErrors = lines.some((line) => !line.stock.ok);
  function csv() {
    if (hasErrors) return;
    const rows = [
      ["DMC", "Color", "Stitches", "Estimated meters", "Stock " + unit, "Missing meters", "Buy skeins"],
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
        [rows.map((r) => r.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(",")).join("\r\n")],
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
    <details className="xsSupply">
      <summary>Calculate fabric and thread</summary>
      <h3>Cut fabric · {count} ct</h3>
      <label>
        Margin per side{" "}
        <select value={margin} onChange={(e) => setMargin(+e.target.value)}>
          {[0, 1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} in</option>)}
        </select>
      </label>
      <p><b>{cutSize(w, count, String(margin))} × {cutSize(h, count, String(margin))} in</b>{" "}· {cutSize(w, count, String(margin), true)} × {cutSize(h, count, String(margin), true)} cm</p>
      <div className="brushes">
        <label>Strands<select value={strands} onChange={(e) => setStrands(+e.target.value)}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}</select></label>
        <label>Extra floss<select value={extra} onChange={(e) => setExtra(+e.target.value)}>{[10, 20, 30, 40, 50].map((n) => <option key={n} value={n}>{n}%</option>)}</select></label>
      </div>
      <h3>Shopping list · {lines.reduce((sum, x) => sum + x.buy, 0)} skeins to buy</h3>
      <p>Estimated from all {info.total} full crosses. Stock is converted at 8 meters per skein; buying is rounded up separately for each color.</p>
      <fieldset>
        <legend>Stock unit</legend>
        <label><input type="radio" name="inventory-unit" checked={unit === "skeins"} onChange={() => setUnit("skeins")} /> Skeins (8 m each)</label>
        <label><input type="radio" name="inventory-unit" checked={unit === "meters"} onChange={() => setUnit("meters")} /> Meters</label>
      </fieldset>
      <table>
        <thead><tr>{["DMC", "Sts", "Estimated m", "Stock", "Missing m", "Buy skeins"].map((k) => <th key={k}>{k}</th>)}</tr></thead>
        <tbody>{lines.map((l) => <tr key={l.id}>
          <td title={threads[l.id].name}><i style={{ background: threads[l.id].hex }} />{threads[l.id].code}</td>
          <td>{l.stitches}</td><td>{l.estimatedMeters.toFixed(3)}</td>
          <td>
            <input aria-label={`Stock ${threads[l.id].code} in ${unit}`} inputMode="decimal" placeholder="0" value={stock[l.id] || ""} onChange={(e) => setStock({ ...stock, [l.id]: e.target.value })} />
            {!l.stock.ok && <small role="alert">{l.stock.error}</small>}
          </td>
          <td>{l.stock.ok ? l.missingMeters.toFixed(3) : "—"}</td><td>{l.buy}</td>
        </tr>)}</tbody>
      </table>
      <button onClick={csv} disabled={hasErrors} aria-disabled={hasErrors}>Download shopping list · CSV</button>
      {hasErrors && <p role="alert">Fix the stock values above before exporting the shopping list.</p>}
    </details>
  );
}
