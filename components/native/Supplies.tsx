import { useState } from "react";
import { type Chart, threads, stats } from "@/lib/chart";
import { cutSize } from "@/lib/fabric";
export function Supplies({ chart, count }: { chart: Chart; count: number }) {
  const [strands, setStrands] = useState(2),
    [margin, setMargin] = useState(3),
    [extra, setExtra] = useState(20),
    [stock, setStock] = useState<Record<number, string>>({});
  const { w, h } = chart,
    info = stats(chart);
  const lines = info.ids.map((id) => {
    const stitches = info.counts.get(id)!;
    const length =
      (((stitches * (2 * Math.SQRT2 + 2) * 0.0254) / count) *
        strands *
        (1 + extra / 100)) /
      6;
    const have = Math.max(0, Math.floor(+stock[id] || 0));
    return {
      id,
      stitches,
      length,
      have,
      buy: Math.max(0, Math.ceil(length / 8) - have),
    };
  });
  function csv() {
    const rows = [
      ["DMC", "Color", "Stitches", "Meters", "Owned skeins", "Buy skeins"],
      ...lines.map((l) => [
        threads[l.id].code,
        threads[l.id].name,
        l.stitches,
        l.length.toFixed(3),
        l.have,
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
    <details className="xsSupply">
      <summary>Calculate fabric and thread</summary>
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
        Shopping list · {lines.reduce((sum, x) => sum + x.buy, 0)} skeins to buy
      </h3>
      <p>
        Estimated from all {info.total} full crosses, rounded up per color to 8
        m skeins. Allow more for long jumps. Enter whole skeins on hand for this
        session.
      </p>
      <table>
        <thead>
          <tr>
            {["DMC", "Sts", "m", "Own", "Buy"].map((k) => (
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
              <td>{(Math.ceil(l.length * 100) / 100).toFixed(2)}</td>
              <td>
                <input
                  aria-label={"Owned DMC " + threads[l.id].code}
                  inputMode="numeric"
                  placeholder="0"
                  value={stock[l.id] || ""}
                  onChange={(e) =>
                    setStock({
                      ...stock,
                      [l.id]: e.target.value.replace(/\D/g, "").slice(0, 3),
                    })
                  }
                />
              </td>
              <td>{l.buy}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button onClick={csv}>Download shopping list · CSV</button>
    </details>
  );
}
