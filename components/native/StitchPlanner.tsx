import { useState, useMemo, useRef, useEffect } from "react";
import { type Chart, threads } from "@/lib/chart";
import { stitchPlans } from "@/lib/stitch-planner";

export function StitchPlanner({
  chart,
  meters,
  per,
  price,
  locked,
  apply,
}: {
  chart: Chart;
  meters: Record<string, number>;
  per: number;
  price: string;
  locked: boolean;
  apply: (c: Chart) => void;
}) {
  const { current, easy, budget, protectedCount } = useMemo(
    () => stitchPlans(chart, meters, per),
    [chart, meters, per],
  );
  const [money, setMoney] = useState(false),
    [mark, setMark] = useState(false),
    [split, slide] = useState(50);
  const canSave = budget.buy < easy.buy,
    selected = canSave && (money || !easy.changed) ? budget : easy;
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const { w, h, cells } = chart;
    ctx.fillStyle = "#f3efe6";
    ctx.fillRect(0, 0, w * 6, h * 6);
    cells.forEach((v, i) => {
      if (v < 0) return;
      const x = i % w,
        y = Math.floor(i / w),
        next = selected.chart.cells[i];
      const id = mark || x >= (w * split) / 100 ? next : v;
      ctx.fillStyle = threads[id].hex;
      ctx.fillRect(x * 6, y * 6, 6, 6);
      if (mark) {
        ctx.fillStyle = next === v ? "#fffB" : "#ac0052";
        ctx.fillRect(x * 6, y * 6, 6, 6);
      }
    });
  }, [chart, selected, mark, split]);
  const saved = current.buy - selected.buy;
  if (!selected.changed)
    return (
      <p className="planStatus">
        No simpler version found within the color and detail limits.
      </p>
    );
  return (
    <details className="stitchPlan">
      <summary>
        Compare a simpler chart{" "}
        <small>
          Isolated stitches {current.isolated} → {selected.isolated}
          {budget.buy < current.buy
            ? ` · Best purchase estimate: ${current.buy} → ${budget.buy} skeins`
            : ""}
        </small>
      </summary>
      {canSave && easy.changed > 0 && (
        <div className="brushes">
          <button aria-pressed={!money} onClick={() => setMoney(false)}>
            Tidy stray stitches
          </button>
          <button aria-pressed={money} onClick={() => setMoney(true)}>
            Buy less floss
          </button>
        </div>
      )}
      <div className="planNumbers" aria-live="polite">
        <div>
          Isolated stitches
          <strong>
            {current.isolated} → {selected.isolated}
          </strong>
        </div>
        <div>
          Skeins to buy
          <strong>
            {current.buy} → {selected.buy}
          </strong>
        </div>
        {price && +price > 0 && (
          <div>
            Est. savings<strong>{(saved * +price).toFixed(2)}</strong>
          </div>
        )}
      </div>
      <p>
        {mark
          ? "Pink marks every changed stitch."
          : "Drag to compare your chart (left) with the suggestion (right)."}
      </p>
      <div
        className="planImage"
        style={{
          aspectRatio: `${chart.w}/${chart.h}`,
          maxWidth: `min(100%,${(390 * chart.w) / chart.h}px)`,
        }}
      >
        <canvas
          ref={canvas}
          width={chart.w * 6}
          height={chart.h * 6}
          aria-label="Chart comparison"
        />
        {!mark && (
          <>
            <b style={{ left: split + "%" }} aria-hidden>
              ↔
            </b>
            <input
              type="range"
              min={0}
              max={100}
              aria-label="Compare current and simpler chart"
              value={split}
              onChange={(e) => slide(+e.target.value)}
            />
          </>
        )}
      </div>
      <label>
        <input
          type="checkbox"
          checked={mark}
          onChange={(e) => setMark(e.target.checked)}
        />{" "}
        Highlight {selected.changed} changed stitches
      </label>
      <p>
        {protectedCount} high-contrast, pinned or finished stitches held in
        place. Check eyes and fine edges before applying. Estimates use your
        saved floss.
      </p>
      <details>
        <summary>Review DMC changes</summary>
        {selected.changes.map(([key, n]) => (
          <div key={key}>
            {key} · {n} {n === 1 ? "stitch" : "stitches"}
          </div>
        ))}
      </details>
      <button
        className="ss-primary"
        disabled={locked}
        onClick={(e) => {
          e.currentTarget.closest("details")!.open = false;
          apply(selected.chart);
          setMark(false);
        }}
      >
        Apply to this palette
      </button>
      <p>
        PDF and shopping list stay unchanged until you apply. You can undo this
        edit.
      </p>
    </details>
  );
}
