import { useEffect, useRef, useState, useMemo } from "react";
import {
  economize,
  background,
  accents,
  metersPerStitch,
} from "@/lib/optimize";
import {
  stats,
  threads,
  closestThread,
  type Chart,
  defaults,
} from "@/lib/chart";
function bounds({ w, h, cells }: Chart) {
  let l = w,
    r = -1,
    t = h,
    b = -1;
  cells.forEach((id, i) => {
    if (id < 0) return;
    const x = i % w,
      y = Math.floor(i / w);
    l = Math.min(l, x);
    r = Math.max(r, x);
    t = Math.min(t, y);
    b = Math.max(b, y);
  });
  return { l, t, width: r - l + 1, height: b - t + 1 };
}
import { StitchPlanner } from "./StitchPlanner";
// Integer-aligned transparent tiles retain the crossover, highlight and edge shadow.
// One tile per thread in the current draw instead of six strokes per stitch.
function stitchTiles(ids: number[]) {
  const tile = document.createElement("canvas");
  tile.width = Math.max(1,ids.length) * 16;
  tile.height = 16;
  const ctx = tile.getContext("2d")!;
  ctx.translate(2, 2);
  ctx.lineCap = "round";
  for (const id of ids) {
  ctx.fillStyle = "#dfd6c5";
  ctx.fillRect(0, 0, 1.3, 1.3);
  for (const a of [1,11]) {
    ctx.beginPath();
    ctx.moveTo(1, a);
    ctx.lineTo(11, 12-a);
    for (const [size, color] of [[4.9,"#38271944"],[4,threads[id].hex],[1,"#ffffff44"]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = size;
      ctx.stroke();
    }
  }
  ctx.translate(16, 0);
  }
  return tile;
}
export function Loupe({
  price,
  strands,
  extra,
  exportAction,
  alternate,
  meters,
  chart,
  photo,
  crop,
  count,
  clean,
  guard,
  protect,
  apply,
  locked,
}: {
  chart: Chart;
  alternate: Chart;
  price: string;
  strands: number;
  extra: number;
  exportAction: React.ReactNode;
  meters: Record<string, number>;
  photo?: string;
  crop: typeof defaults;
  count: number;
  clean: Chart;
  guard: Set<number>;
  protect: (s: Set<number>) => void;
  apply: (c: Chart) => void;
  locked: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null),
    root = useRef<HTMLDivElement>(null);
  const [zoom, scale] = useState(1),
    [view, show] = useState("Stitches"),
    [full, expand] = useState(false),
    [chosen, pick] = useState(-1),
    [replacement, replace] = useState(-1),
    [threshold, limit] = useState(30),
    [pin, pinning] = useState(false);
  const [split, compare] = useState("Off"),
    [divider, slide] = useState(50),
    [target, setTarget] = useState(8),
    [gap, setGap] = useState(6),
    [edge, setEdge] = useState(0),
    [tolerance, setTolerance] = useState(4);
  const keep = useMemo(
    () => new Set([...(chart.done || []), ...guard]),
    [chart, guard],
  );
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [backgroundOpen, setBackgroundOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const needMerge = reviewOpen || view === "After merge";
  const needBudget = budgetOpen || view === "Budget preview";
  const needCut = backgroundOpen || view === "Background preview";
  const plan = useMemo(
    () => needBudget ?
      economize(
        chart,
        keep,
        meters,
        metersPerStitch(count, strands, extra),
        target,
        gap,
        threshold,
      ) : null,
    [needBudget, chart, keep, meters, count, target, gap, threshold, strands, extra],
  );
  const cut = useMemo(
    () => needCut ? background(chart, edge, tolerance, keep) : chart,
    [needCut, chart, edge, tolerance, keep],
  );
  const { w, h, cells } = chart,
    { ids, counts, total } = useMemo(() => stats(chart), [chart]),
    box = useMemo(() => bounds(chart), [chart]),
    done = new Set(chart.done);
  const sorted = ids.slice().sort((a, b) => counts.get(a)! - counts.get(b)!);
  const src = ids.includes(chosen) ? chosen : sorted[0];
  const other = ids.filter((i) => i !== src);
  const dst = other.includes(replacement)
    ? replacement
    : other.length
      ? closestThread(src, other)
      : -1;
  const changed = (id: number, i: number) =>
    id === src && !done.has(i) && !guard.has(i) && dst >= 0;
  const merged = useMemo(() => !needMerge ? chart : ({
    ...chart,
    cells: cells.map((id, i) => (changed(id, i) ? dst : id)),
  }), [needMerge, chart, src, dst, guard]);
  const cutTotal = useMemo(() => needCut ? stats(cut).total : total, [needCut,cut,total]);
  const planIsolated = useMemo(() => plan ? stats(plan.chart).isolated : 0, [plan]);
  const mergeInfo = useMemo(() => needMerge ? {
    changes: merged.cells.reduce((sum,id,i) => sum + Number(id !== chart.cells[i]),0),
    colors: stats(merged).ids.length,
  } : null, [needMerge,merged,chart]);
  const display = view === "Budget preview" ? plan?.chart ?? chart :
    view === "Background preview" ? cut : view === "After merge" ? merged :
    view === "After cleanup" ? clean : chart;
  const locateId = view === "Locate" ? src : -1;
  useEffect(() => {
    const el = overlay.current;
    if (!el || split === "Off") return;
    const ctx = el.getContext("2d")!;
    ctx.fillStyle = "#f9f5ec";
    ctx.fillRect(0, 0, el.width, el.height);
    if (split === "Photo" && photo) {
      const img = new Image();
      img.onload = () => {
        const a = img.naturalWidth / 100,
          b = img.naturalHeight / 100;
        ctx.drawImage(
          img,
          crop.left * a,
          crop.top * b,
          (100 - crop.left - crop.right) * a,
          (100 - crop.top - crop.bottom) * b,
          0,
          0,
          el.width,
          el.height,
        );
      };
      img.src = photo;
      return () => {
        img.onload = null;
      };
    }
    const data = split === "Other palette" ? alternate : chart;
    data.cells.forEach((v, i) => {
      if (v < 0) return;
      ctx.fillStyle = threads[v].hex;
      ctx.fillRect((i % w) * 12, Math.floor(i / w) * 12, 12, 12);
    });
  }, [chart, alternate, photo, crop, split]);
  useEffect(() => {
    if (!full) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") expand(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [full]);
  useEffect(() => {
    const el = ref.current!;
    const c = el.getContext("2d")!;
    c.fillStyle = "#f9f5ec";
    c.fillRect(0, 0, el.width, el.height);
    if (view === "Original" && photo) {
      const img = new Image();
      img.onload = () => {
        const a = img.naturalWidth / 100,
          b = img.naturalHeight / 100;
        c.drawImage(
          img,
          crop.left * a,
          crop.top * b,
          (100 - crop.left - crop.right) * a,
          (100 - crop.top - crop.bottom) * b,
          0,
          0,
          el.width,
          el.height,
        );
      };
      img.src = photo;
      return () => {
        img.onload = null;
      };
    }
    c.lineCap = "round";
    const tiles = view === "Stitches" ? stitchTiles(ids) : null;
    const positions = new Map(ids.map((id,i) => [id,i*16]));
    function paintCell(v: number, i: number) {
      if (v < 0) return;
      const x = (i % w) * 12,
        y = Math.floor(i / w) * 12;
      const id = display.cells[i];
      if (id < 0) return;
      if (tiles) {
        c.drawImage(tiles, positions.get(id)!,0,16,16,x-2,y-2,16,16);
      } else {
        let fade = false;
        if (view === "Locate") fade = v !== locateId;
        if (view === "Isolated") {
          for (let j = -1; j <= 1; j++)
            for (let k = -1; k <= 1; k++)
              if (
                (j || k) &&
                (i % w) + k >= 0 &&
                (i % w) + k < w &&
                cells[i + j * w + k] === v
              )
                fade = true;
        }
        c.fillStyle = fade
          ? "#eeeae2"
          : view === "Isolated"
            ? "#ae3037"
            : threads[id].hex;
        c.fillRect(x, y, 12, 12);
        if (view === "After cleanup" && v !== id) {
          c.fillStyle = "#ffb930";
          c.fillRect(x, y, 4, 4);
        }
      }
      if (guard.has(i)) {
        c.strokeStyle = "#15b9b5";
        c.lineWidth = 2;
        c.strokeRect(x + 1, y + 1, 10, 10);
      }
    }
    // Give input and layout time between batches. Never let a previous view
    // paint into a newer palette after switching or unmounting.
    let cursor = 0, frame = 0;
    const draw = () => {
      const deadline = performance.now() + 7;
      do {
        const end = Math.min(cells.length, cursor + 256);
        for (;cursor < end; cursor++) paintCell(cells[cursor],cursor);
      } while (cursor < cells.length && performance.now() < deadline);
      if (cursor < cells.length) frame = requestAnimationFrame(draw);
      else el.setAttribute("aria-busy", "false");
    };
    el.setAttribute("aria-busy", "true");
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); el.removeAttribute("aria-busy"); };
  }, [chart, view, guard, locateId, photo, crop, display, ids]);
  return (
    <div ref={root} className={"loupe" + (full ? " expanded" : "")}>
      <div className="brushes">
        <select
          aria-label="Preview style"
          value={view}
          onChange={(e) => show(e.target.value)}
        >
          {[
            "Stitches",
            "Blocks",
            ...(photo ? ["Original"] : []),
            "Isolated",
            "After cleanup",
            "Locate",
            "After merge",
            "Budget preview",
            "Background preview",
          ].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <button
          disabled={zoom === 1}
          onClick={() => scale(zoom - 1)}
          aria-label="Zoom out"
        >
          −
        </button>
        <button onClick={() => scale(1)}>{zoom}×</button>
        <button
          disabled={zoom === 8}
          onClick={() => scale(zoom + 1)}
          aria-label="Zoom in"
        >
          +
        </button>
        <button onClick={() => expand(!full)}>
          {full ? "Close" : "Full screen"}
        </button>
      </div>
      <div className="brushes">
        <label>
          Compare with{" "}
          <select
            aria-label="Compare with"
            value={split}
            onChange={(e) => {
              compare(e.target.value);
              pinning(false);
            }}
          >
            <option>Off</option>
            {photo && <option>Photo</option>}
            <option>Other palette</option>
            <option>Current blocks</option>
          </select>
        </label>
        {split !== "Off" && (
          <input
            aria-label="Comparison divider"
            type="range"
            min={0}
            max={100}
            value={divider}
            onChange={(e) => slide(+e.target.value)}
          />
        )}
      </div>
      <div
        className="lens"
        onScroll={(e) => {
          const el = e.currentTarget;
          el.style.setProperty("--shift", el.scrollLeft + "px");
        }}
      >
        <div style={{ position: "relative", width: zoom * 100 + "%" }}>
          <canvas
            ref={ref}
            width={w * 12}
            height={h * 12}
            aria-label={"Chart preview · " + view}
            style={{ width: "100%", maxWidth: "none", height: "auto" }}
            onDoubleClick={() => {
              if (!pin) scale(zoom === 1 ? 3 : 1);
            }}
            onClick={(e) => {
              if (!pin || view === "Original") return;
              const r = e.currentTarget.getBoundingClientRect(),
                i =
                  Math.floor(((e.clientY - r.top) * h) / r.height) * w +
                  Math.floor(((e.clientX - r.left) * w) / r.width);
              if (cells[i] < 0) return;
              const s = new Set(guard);
              if (s.has(i)) s.delete(i);
              else s.add(i);
              protect(s);
            }}
          />
          {split !== "Off" && (
            <canvas
              ref={overlay}
              width={w * 12}
              height={h * 12}
              aria-hidden
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                pointerEvents: "none",
                clipPath: `inset(0 calc(${100 - divider / zoom}% - var(--shift,0px)) 0 0)`,
              }}
            />
          )}
        </div>
      </div>
      <small>
        {view === "Isolated"
          ? "Red squares have no matching neighbors."
          : view === "After cleanup"
            ? "Gold dots mark proposed replacements."
            : view === "Locate" && src != null
              ? "Showing DMC " + threads[src].code
              : "Simulated colors. Check real floss in daylight."}
      </small>
      {exportAction}
      {!full && (
        <StitchPlanner
          chart={chart}
          meters={meters}
          per={metersPerStitch(count, strands, extra)}
          price={price}
          locked={locked}
          apply={(next) => {
            show("Stitches");
            compare("Off");
            apply(next);
          }}
        />
      )}
      <div className="brushes">
        <button
          aria-pressed={pin}
          onClick={() => {
            pinning(!pin);
            compare("Off");
            if (view === "Original") show("Blocks");
          }}
        >
          {pin ? "Finish protecting" : "Protect details"}
        </button>
        {!!guard.size && (
          <button onClick={() => protect(new Set())}>
            Clear {guard.size} pins
          </button>
        )}
      </div>
      {pin && (
        <small>
          Tap squares to protect them from edits, merging and cleanup. Pins are
          saved with this palette. Tap again to release.
        </small>
      )}
      {box.width > 0 && (box.width < w || box.height < h) && (
        <p>
          Stitched area · {box.width} × {box.height} stitches ·{" "}
          {(box.width / count).toFixed(2)} × {(box.height / count).toFixed(2)}{" "}
          in. Blank margins excluded.
        </p>
      )}
      <details className="optimizer" onToggle={e=>setBackgroundOpen(e.currentTarget.open)}>
        <summary>Protect highlights &amp; remove background</summary>
        {backgroundOpen && <>
        <button
          disabled={locked}
          onClick={() => protect(new Set([...guard, ...accents(chart)]))}
        >
          Pin contrast details
        </button>
        <p>
          Detect small light and dark accents such as eye reflections. Check the
          teal outlines before editing.
        </p>
        <label>
          Background corner
          <select
            value={edge}
            onChange={(e) => {
              setEdge(+e.target.value);
              show("Background preview");
            }}
          >
            {[0, w - 1, (h - 1) * w, w * h - 1].map((v, i) => (
              <option key={i} value={v}>
                {["Top left", "Top right", "Bottom left", "Bottom right"][i]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Color tolerance · {tolerance}
          <input
            type="range"
            value={tolerance}
            min={0}
            max={30}
            onChange={(e) => {
              setTolerance(+e.target.value);
              show("Background preview");
            }}
          />
        </label>
        <p>
          Remove {total - cutTotal} connected stitches.
          Pinned and finished squares stay in place.
        </p>
        <button onClick={() => show("Background preview")}>
          Preview cutout
        </button>{" "}
        <button
          disabled={
            locked ||
            !cutTotal ||
            !cells.some((v, i) => v !== cut.cells[i])
          }
          onClick={() => {
            apply(cut);
            show("Blocks");
          }}
        >
          Remove background
        </button>
        </>}
      </details>
      {ids.length > 1 && (
        <details className="optimizer" onToggle={e=>setBudgetOpen(e.currentTarget.open)}>
          <summary>Reduce shopping list{plan ? ` · ${plan.before} skeins` : ""}</summary>
          {plan && <>
          <p>
            Estimate uses your stock, {strands}{" "}
            {strands === 1 ? "strand" : "strands"} and {extra}% extra. Only
            similar shades in this chart are combined. Pin highlights before
            applying.
          </p>
          <label>
            Target skeins to buy
            <input
              type="number"
              min="0"
              value={target}
              onChange={(e) =>
                setTarget(Math.max(0, Math.floor(+e.target.value)))
              }
            />
          </label>
          <label>
            Merge shades up to this many stitches
            <input
              type="number"
              min="1"
              value={threshold}
              onChange={(e) => limit(Math.max(1, Math.floor(+e.target.value)))}
            />
          </label>
          <label>
            Maximum shade difference · {gap} (OKLab × 100)
            <input
              type="range"
              min={1}
              max={25}
              value={gap}
              onChange={(e) => setGap(+e.target.value)}
            />
          </label>
          <p aria-live="polite">
            {plan.before} → {plan.buy} skeins · {planIsolated}{" "}
            isolated stitches.{" "}
            {plan.buy > target ? "Target unavailable with these limits." : ""}{" "}
            {plan.changes.join(" · ")}
          </p>
          <button
            onClick={() => {
              compare("Current blocks");
              show("Budget preview");
              pinning(false);
            }}
          >
            Compare savings
          </button>{" "}
          <button
            disabled={locked || !plan.changes.length}
            onClick={() => {
              apply(plan.chart);
              compare("Off");
              show("Blocks");
            }}
          >
            Apply color plan
          </button>
          </>}
        </details>
      )}
      {ids.length > 1 && (
        <details onToggle={e=>setReviewOpen(e.currentTarget.open)}>
          <summary>
            Review thread colors ·{" "}
            {sorted.filter((i) => counts.get(i)! < threshold).length} under{" "}
            {threshold} stitches
          </summary>
          {mergeInfo && <>
          <label>
            Flag colors below
            <input
              type="number"
              min={1}
              max={38400}
              value={threshold}
              onChange={(e) =>
                limit(Math.max(1, Math.min(38400, +e.target.value)))
              }
            />
          </label>
          <label>
            Find shade
            <select
              value={src}
              onChange={(e) => {
                pick(+e.target.value);
                replace(-1);
                show("Locate");
              }}
            >
              {sorted.map((i) => (
                <option key={i} value={i}>
                  {counts.get(i)! < threshold ? "• " : ""}DMC {threads[i].code}{" "}
                  · {counts.get(i)} sts
                </option>
              ))}
            </select>
          </label>
          <label>
            Replace with
            <select
              value={dst}
              onChange={(e) => {
                replace(+e.target.value);
                show("After merge");
              }}
            >
              {other.map((i) => (
                <option key={i} value={i}>
                  DMC {threads[i].code} · {threads[i].name}
                </option>
              ))}
            </select>
          </label>
          <p>
            <i className="dot" style={{ background: threads[src].hex }} /> →{" "}
            <i className="dot" style={{ background: threads[dst].hex }} />{" "}
            {mergeInfo.changes} changes · {mergeInfo.colors}{" "}
            colors after merging. Stitched and protected cells stay in place.
          </p>
          <div className="brushes">
            <button onClick={() => show("Locate")}>Locate</button>
            <button onClick={() => show("After merge")}>Preview merge</button>
            <button
              disabled={locked || !mergeInfo.changes}
              onClick={() => {
                apply(merged);
                show("Stitches");
                replace(-1);
              }}
            >
              Merge shade
            </button>
          </div>
          </>}
        </details>
      )}
    </div>
  );
}
