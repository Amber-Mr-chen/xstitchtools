import { useState, useMemo, useRef, useEffect } from "react";
import { type Chart, threads } from "@/lib/chart";
import { stitchPlans } from "@/lib/stitch-planner";

type Inputs = {chart:Chart; meters:Record<string,number>; per:number; price:string; locked:boolean; apply:(c:Chart)=>void};
type Plan = ReturnType<typeof stitchPlans>;
export function StitchPlanner(props: Inputs) {
  const [open, setOpen] = useState(false);
  const {chart, meters, per} = props;
  const key = useMemo(() => ({chart, meters, per}), [chart, meters, per]);
  const [result, setResult] = useState<{key:typeof key; plan:Plan}>();
  const ready = result?.key === key;
  useEffect(() => {
    if (!open || ready) return;
    let worker: Worker | undefined;
    let finished = false;
    function finish(plan: Plan) {
      if (finished) return;
      finished = true;
      worker?.terminate();
      setResult({key, plan});
    }
    const fallback = () => { if (!finished) finish(stitchPlans(key.chart,key.meters,key.per)); };
    const timeout = setTimeout(fallback, 5000);
    try {
      worker = new Worker(new URL("./stitch-plan.worker.ts", import.meta.url));
      worker.onmessage = (event: MessageEvent<Plan>) => finish(event.data);
      worker.onerror = event => { event.preventDefault(); fallback(); };
      worker.postMessage([key.chart, key.meters, key.per]);
    } catch { fallback(); }
    return () => { clearTimeout(timeout); finished = true; worker?.terminate(); };
  }, [key, open, ready]);
  return <details className="stitchPlan" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>Compare a simpler chart</summary>
    {ready ? <PlannerContent {...props} plan={result.plan} /> : open && <p role="status">Comparing stitches and thread costs…</p>}
  </details>;
}

function PlannerContent({
  chart,
  plan,
  price,
  locked,
  apply,
}: Inputs & {plan:Plan}) {
  const { current, easy, budget, protectedCount } = plan;
  const [money, setMoney] = useState(false),
    [mark, setMark] = useState(false),
    [split, slide] = useState(50);
  const canSave = budget.buy < easy.buy,
    selected = canSave && (money || !easy.changed) ? budget : easy;
  const canvas = useRef<HTMLCanvasElement>(null);
  const original = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const { w, h, cells } = chart;
    ctx.fillStyle = "#f3efe6";
    ctx.fillRect(0, 0, w * 6, h * 6);
    const base = original.current?.getContext("2d");
    if (base) { base.fillStyle = "#f3efe6"; base.fillRect(0, 0, w*6, h*6); }
    cells.forEach((v, i) => {
      if (v < 0) return;
      const x = i % w,
        y = Math.floor(i / w),
        next = selected.chart.cells[i];
      if (base) {base.fillStyle = threads[v].hex; base.fillRect(x*6,y*6,6,6);}
      const id = next;
      ctx.fillStyle = threads[id].hex;
      ctx.fillRect(x * 6, y * 6, 6, 6);
      if (mark) {
        ctx.fillStyle = next === v ? "#fffB" : "#ac0052";
        ctx.fillRect(x * 6, y * 6, 6, 6);
      }
    });
  }, [chart, selected, mark]);
  const saved = current.buy - selected.buy;
  if (!selected.changed)
    return (
      <p className="planStatus">
        No simpler version found within the color and detail limits.
      </p>
    );
  return (
    <>
        <small>
          Isolated stitches {current.isolated} → {selected.isolated}
          {budget.buy < current.buy
            ? ` · Best purchase estimate: ${current.buy} → ${budget.buy} skeins`
            : ""}
        </small>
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
            <canvas aria-hidden ref={original} width={chart.w*6} height={chart.h*6}
              style={{position:"absolute",inset:0,pointerEvents:"none",clipPath:`inset(0 ${100-split}% 0 0)`}} />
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
    </>
  );
}
