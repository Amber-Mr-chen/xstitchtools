"use client";
import { successEvent, type PatternSource } from "../Analytics";
import { useState, useEffect, useLayoutEffect, useRef, useMemo } from "react";
import { SavePattern, recordPdf, type Saved } from "./Patterns";
import { Supplies } from "./Supplies";
import { Loupe } from "./Loupe";
import type { Floss } from "./Floss";
import type { SymbolPdfMode } from "@/lib/symbol-pdf";
import type { defaults } from "@/lib/chart";
import { reduceSingles, dayKey } from "@/lib/chart";
import { metersPerStitch } from "@/lib/optimize";
import { purchaseSkeins } from "@/lib/inventory";
import { track } from "@/lib/shipsite-events";
import { stats, threads, type Chart } from "@/lib/chart";
import type { UiStrings } from "@/lib/ui-strings";

type History = { past: Chart[]; current: Chart; future: Chart[] };
import { ProjectLab } from "./ProjectLab";
export function Comparison({
  expanded,
  customize,
  inventory,
  photo,
  crop,
  source,
  saved,
  charts,
  count,
  s,
  locked,
  generating,
  restore,
}: {
  expanded: boolean;
  customize: () => void;
  inventory: Floss;
  photo?: string;
  crop: typeof defaults;
  source?: PatternSource;
  saved?: Saved;
  charts: Chart[];
  count: number;
  s: UiStrings;
  locked: boolean;
  generating: boolean;
  restore: () => void;
}) {
  const [hist, setHist] = useState<History[]>(() =>
    charts.map((current) => ({ past: [], current, future: [] })),
  );
  const [which, select] = useState(saved?.which ?? 0),
    [edit, setEdit] = useState(false),
    [brush, setBrush] = useState(-2),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const { past, current, future } = hist[which],
    { w, h, cells } = current,
    info = stats(current);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [zoom, scale] = useState(20),
    [tool, mode] = useState("paint"),
    [focus, highlight] = useState(-1),
    [position, locate] = useState(""),
    [strength, level] = useState(7);
  const marks = new Set(current.done),
    alt = hist[1 - which].current,
    delta = stats(alt).isolated - info.isolated;
  const guard = new Set(current.pins);
  const [strands, setStrands] = useState(saved?.strands ?? 2),
    [extra, setExtra] = useState(saved?.extra ?? 20),
    [price, priceAt] = useState("");
  const [speed, pace] = useState("100"),
    [daily, hours] = useState("1");
  const per = metersPerStitch(count, strands, extra);
  const [readOnly, freeze] = useState(false),
    [continuous, drag] = useState(false),
    [local, region] = useState(false);
  const stroke = useRef<{
    pointer: number;
    cells: number[];
    last: number;
    chart: Chart;
  } | null>(null);
  const [revision, redraw] = useState(0);

  function draw(e: React.PointerEvent<HTMLCanvasElement>) {
    const line = stroke.current;
    if (!line || line.pointer !== e.pointerId || line.chart !== current) return;
    const box = e.currentTarget.getBoundingClientRect(),
      x = Math.floor(((e.clientX - box.left) * w) / box.width),
      y = Math.floor(((e.clientY - box.top) * h) / box.height);
    if (x < 0 || x >= w || y < 0 || y >= h) {
      line.last = -1;
      return;
    }
    const a = line.last < 0 ? x : line.last % w,
      b = line.last < 0 ? y : Math.floor(line.last / w),
      steps = Math.max(1, Math.abs(a - x), Math.abs(b - y));
    const ctx = e.currentTarget.getContext("2d")!;
    for (let n = 1; n <= steps; n++) {
      const u = Math.round(a + ((x - a) * n) / steps),
        v = Math.round(b + ((y - b) * n) / steps);
      for (
        let j = Math.max(0, v - radius);
        j <= Math.min(v + radius, h - 1);
        j++
      )
        for (
          let k = Math.max(0, u - radius);
          k <= Math.min(w - 1, u + radius);
          k++
        ) {
          const i = j * w + k;
          if (
            guard.has(i) ||
            marks.has(i) ||
            (focus >= 0 && cells[i] !== focus)
          )
            continue;
          line.cells[i] = brush;
          ctx.fillStyle = threads[brush]?.hex || "#fafafa";
          ctx.fillRect(k * 20, j * 20, 19, 19);
        }
    }
    line.last = y * w + x;
  }
  const [print, format] = useState<SymbolPdfMode>("standard"),
    [letter, paper] = useState(false),
    [color, ink] = useState(false),
    [layout, arrange] = useState<"tiles" | "single" | "overlap">("tiles"),
    [legend, repeat] = useState(false),
    [radius, resize] = useState(0),
    [anchor, corner] = useState(-1),
    [dim, shade] = useState(false),
    [preview, proof] = useState("");
  const clean = useMemo(
    () => reduceSingles(current, strength, new Set(current.pins)),
    [current, strength],
  );
  useEffect(() => {
    corner(-1);
    stroke.current = null;
    locate("");
    highlight(-1);
  }, [which, locked]);
  useEffect(() => {
    if (focus >= 0 && !cells.includes(focus)) highlight(-1);
  }, [focus, cells]);
  const canDraw =
    continuous &&
    tool === "paint" &&
    brush !== -2 &&
    radius >= 0 &&
    !!zoom &&
    !locked &&
    !readOnly;
  useEffect(() => {
    proof("");
  }, [current, count, print, letter, color, locked, layout, legend]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(() => {
    if (!edit) return;
    const i = current.done?.at(-1);
    const pane = canvas.current?.parentElement;
    if (i != null && pane)
      pane.scrollTo({
        left: (i % w) * zoom - pane.clientWidth / 2,
        top: Math.floor(i / w) * zoom - pane.clientHeight / 2,
      });
  }, [edit, zoom]);
  const commit = (c: Chart) =>
    update({ past: [...past.slice(-49), current], current: c, future: [] });
  const update = (next: History) =>
    setHist(hist.map((v, i) => (i === which ? next : v)));
  useEffect(() => {
    if (!edit || !canvas.current) return;
    const ctx = canvas.current.getContext("2d")!;
    ctx.fillStyle = "#fafafa";
    ctx.fillRect(0, 0, w * 20, h * 20);
    cells.forEach((id, i) => {
      if (id < 0) return;
      ctx.fillStyle = `rgb(${threads[id].rgb.join(",")})`;
      ctx.globalAlpha = focus < 0 || id === focus ? 1 : 0.18;
      ctx.fillRect((i % w) * 20, Math.floor(i / w) * 20, 19, 19);
      ctx.globalAlpha = 1;
      if (marks.has(i)) {
        ctx.fillStyle = "white";
        ctx.strokeStyle = "#17352c";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(
          (i % w) * 20 + 10,
          Math.floor(i / w) * 20 + 10,
          5,
          0,
          2 * Math.PI,
        );
        ctx.fill();
        ctx.stroke();
      }
    });
  }, [edit, current, w, h, cells, focus, revision]);
  function change(index: number) {
    if (index < 0 || index >= cells.length) return;
    locate(
      `Row ${1 + Math.floor(index / w)} · Column ${1 + (index % w)} · ${cells[index] < 0 ? "Blank" : "DMC " + threads[cells[index]].code}`,
    );
    if (
      tool === "move" ||
      readOnly ||
      zoom === 0 ||
      locked ||
      (focus >= 0 && cells[index] !== focus)
    )
      return;
    if (tool === "mark") {
      if (cells[index] < 0) return;
      if (marks.has(index)) marks.delete(index);
      else marks.add(index);
      const today = dayKey();
      const activity = {
        ...current.activity,
        [today]: (current.activity?.[today] || 0) + (marks.has(index) ? 1 : -1),
      };
      commit({ ...current, done: [...marks], activity, zoom, focus });
      return;
    }
    if (local) {
      const result = reduceSingles(current, strength, guard);
      const next = cells.slice();
      let changed = 0;
      for (const pos of result.changed) {
        if (
          Math.abs((pos % w) - (index % w)) <= 5 &&
          Math.abs(Math.floor(pos / w) - Math.floor(index / w)) <= 5 &&
          (focus < 0 || cells[pos] === focus)
        ) {
          next[pos] = result.chart.cells[pos];
          changed++;
        }
      }
      if (changed) commit({ ...current, cells: next });
      locate(`Cleaned ${changed} stitches in this area.`);
      return;
    }
    if (brush === -2) {
      setBrush(cells[index]);
      return;
    }
    if (radius === -1 && anchor < 0) {
      corner(index);
      return;
    }
    const next = cells.slice();
    const x = index % w,
      y = Math.floor(index / w),
      ax = anchor % w,
      ay = Math.floor(anchor / w);
    const rect = radius === -1;
    for (
      let j = rect ? Math.min(y, ay) : Math.max(0, y - radius);
      j <= (rect ? Math.max(y, ay) : Math.min(h - 1, y + radius));
      j++
    ) {
      for (
        let k = rect ? Math.min(x, ax) : Math.max(0, x - radius);
        k <= (rect ? Math.max(x, ax) : Math.min(w - 1, x + radius));
        k++
      ) {
        const pos = j * w + k;
        if (
          !marks.has(pos) &&
          !guard.has(pos) &&
          (focus < 0 || cells[pos] === focus)
        )
          next[pos] = brush;
      }
    }
    corner(-1);
    if (next.every((v, i) => v === cells[i])) return;
    update({
      past: [...past.slice(-49), current],
      current: {
        ...current,
        w,
        h,
        cells: next,
        done: current.done,
      },
      future: [],
    });
  }
  // Invalidate a pending PDF on input changes, regeneration or unmount.
  const pending = useRef(false);
  useLayoutEffect(
    () => () => {
      pending.current = false;
    },
    [locked, current, count, print, letter, color, layout, legend],
  );
  const disabled = locked || busy || !info.total;
  const [visited, setVisited] = useState(expanded);
  useEffect(() => { if (expanded) setVisited(true); }, [expanded]);
  const colorCounts = hist.map(({current: chart}) => stats(chart).ids.length);
  async function download(proofOnly = false) {
    if (disabled || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(false);
    try {
      const { symbolPdf } = await import("@/lib/symbol-pdf");
      if (!pending.current) return;
      const pdf = await symbolPdf(current, count, s, {
        mode: print,
        layout,
        legend,
        letter,
        color,
      });
      if (!pending.current) return;
      const url = URL.createObjectURL(pdf);
      if (proofOnly) {
        proof(url);
        return;
      }
      const a = document.createElement("a");
      a.href = url;
      a.download = `XStitchTools-${w}x${h}-${which + 1}.pdf`;
      a.click();
      successEvent("pdf_download", source);
      recordPdf(
        current,
        which,
        `${letter ? "Letter" : "A4"} · ${print} · ${layout}`,
      );
      track("export", { tool: "stitch-pair", format: "pdf" });
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      if (pending.current) setError(true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const exportAction = (
    <button
      className="ss-primary directPdf"
      disabled={disabled}
      aria-busy={busy}
      onClick={() => download()}
    >
      {busy ? "Preparing PDF…" : "Download free PDF"}
    </button>
  );
  return (
    <div className="comparison" data-tool-output="stitch-pair">
        <div className="firstPattern">
          <div className="firstCanvas" role="img" aria-label={`Stitched preview, ${w} by ${h} stitches, ${info.ids.length} colors`}>
            <Preview chart={current} />
          </div>
          <div className="firstActions">
            <span>{w} × {h} stitches · {(w / count).toFixed(2)} × {(h / count).toFixed(2)} in</span>
            <div className="quickColors" role="group" aria-label="Thread colors">
              {colorCounts.map((n, i) => {
                return <button key={i} type="button" aria-pressed={i === which}
                  disabled={busy || locked || edit} onClick={() => {select(i); setBrush(-2);}}>
                  {n} {n === 1 ? "color" : "colors"}{colorCounts[1-i] === n ? ` (${i+1})` : ""}
                </button>;
              })}
            </div>
            {exportAction}
            <small>Chart + DMC thread list · No sign-up</small>
            {error && <p role="alert">{s.error}</p>}
            <button type="button" className="firstOptions" aria-expanded={expanded} disabled={busy || locked} onClick={customize}>{expanded ? "Hide tools −" : "More tools +"}</button>
          </div>
        </div>
      <div className="extraTools" hidden={!expanded}>
      {(expanded || visited) && <>
      {locked && (
        <div className="brushes">
          <p role="status">
            <strong>Last generated</strong> ·{" "}
            {generating
              ? "Updating…"
              : "Update or restore settings to download this PDF."}
          </p>
          <button type="button" disabled={generating} onClick={restore}>
            Restore settings
          </button>
        </div>
      )}
      {!edit ? (
        <div className="versions" role="radiogroup" aria-label={s.revisions}>
          {hist.map(({ current: c }, i) => {
            const a = stats(c);
            const buy = a.ids.reduce(
              (total, id) =>
                total +
                purchaseSkeins(
                  a.counts.get(id)! * per,
                  inventory.meters[threads[id].code] || 0,
                ),
              0,
            );
            return (
              <button
                key={i}
                role="radio"
                aria-checked={which === i}
                tabIndex={which === i ? 0 : -1}
                onKeyDown={(e) => {
                  if (
                    [
                      "ArrowUp",
                      "ArrowLeft",
                      "ArrowRight",
                      "ArrowDown",
                    ].includes(e.key)
                  ) {
                    e.preventDefault();
                    const next = 1 - i;
                    select(next);
                    setBrush(-2);
                    (
                      e.currentTarget.parentElement!.children[
                        next
                      ] as HTMLElement
                    ).focus();
                  }
                }}
                onClick={() => {
                  select(i);
                  setBrush(-2);
                }}
              >
                <strong>
                  Palette {i + 1} · {a.ids.length}{" "}
                  {a.ids.length === 1 ? "color" : s.colors}
                </strong>
                <span className="paletteStrip" aria-hidden>
                  {a.ids.slice(0, 8).map((id) => (
                    <i key={id} style={{ background: threads[id].hex }} />
                  ))}
                </span>
                <span>
                  {a.total} {s.stitches} · {a.isolated} isolated
                </span>
                <span className="buyEstimate">
                  {buy
                    ? `Est. ${buy} ${buy === 1 ? "skein" : "skeins"} to buy`
                    : "Stock covers estimate"}
                  {price && +price >= 0
                    ? ` · ${(buy * Number(price)).toFixed(2)}`
                    : ""}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <>
          <div className="brushes">
            <select
              aria-label={s.thread}
              value={brush}
              onChange={(e) => {
                setBrush(+e.target.value);
                corner(-1);
                region(false);
              }}
            >
              <option value={-2}>{s.pick}</option>
              <option value={-1}>{s.erase}</option>
              {stats(charts[which]).ids.map((id) => (
                <option key={id} value={id}>
                  {s.paint}: DMC {threads[id].code} {threads[id].name}
                </option>
              ))}
            </select>
            <button
              disabled={!past.length}
              onClick={() =>
                update({
                  past: past.slice(0, -1),
                  current: past[past.length - 1],
                  future: [current, ...future],
                })
              }
            >
              {s.undo}
            </button>
            <button
              disabled={!future.length}
              onClick={() =>
                update({
                  past: [...past, current],
                  current: future[0],
                  future: future.slice(1),
                })
              }
            >
              {s.redo}
            </button>
          </div>
          <div className="xsMode">
            <div className="brushes">
              {[
                ["move", "Pan"],
                ["paint", "Edit"],
                ["mark", "Mark stitched"],
              ].map(([k, title]) => (
                <button
                  key={k}
                  aria-pressed={tool === k}
                  onClick={() => {
                    mode(k);
                    if (!zoom) scale(20);
                  }}
                >
                  {title}
                </button>
              ))}
              <select
                aria-label="Zoom"
                value={zoom}
                onChange={(e) => scale(+e.target.value)}
              >
                {[0, 10, 20, 30, 40].map((v) => (
                  <option key={v} value={v}>
                    {v ? `${v * 5}%` : "Fit chart"}
                  </option>
                ))}
              </select>
              <select
                aria-label="Highlight thread"
                value={focus}
                onChange={(e) => highlight(+e.target.value)}
              >
                <option value={-1}>All threads</option>
                {stats(charts[which]).ids.map((i) => (
                  <option key={i} value={i}>
                    DMC {threads[i].code}
                  </option>
                ))}
              </select>
            </div>
            <small>
              {!zoom
                ? "Overview only · Zoom in to edit"
                : tool === "mark"
                  ? "Tap a stitch to mark it. White dots show progress."
                  : tool === "move"
                    ? "Scroll to move. Tap to inspect a stitch."
                    : "Pick a color, then tap to edit."}{" "}
              {position}
            </small>
            {tool === "paint" && (
              <label>
                Brush size
                <select
                  value={radius}
                  onChange={(e) => {
                    resize(+e.target.value);
                    corner(-1);
                  }}
                >
                  <option value={0}>Single stitch</option>
                  <option value={1}>3 × 3</option>
                  <option value={2}>5 × 5</option>
                  <option value={-1}>Rectangle · tap two corners</option>
                </select>
              </label>
            )}
            {anchor >= 0 && (
              <button onClick={() => corner(-1)}>Cancel rectangle</button>
            )}
            <button
              aria-pressed={readOnly}
              onClick={() => {
                freeze(!readOnly);
                corner(-1);
              }}
            >
              {readOnly ? "Unlock canvas" : "Lock canvas"}
            </button>
            {tool === "paint" && (
              <div className="brushes">
                <button
                  disabled={radius < 0 || brush === -2}
                  aria-pressed={continuous}
                  onClick={() => {
                    drag(!continuous);
                    region(false);
                  }}
                >
                  Continuous brush
                </button>
                <button
                  aria-pressed={local}
                  onClick={() => {
                    region(!local);
                    drag(false);
                    corner(-1);
                  }}
                >
                  Clean 11 × 11 area
                </button>
              </div>
            )}
            {readOnly && (
              <small>
                Canvas locked. Tap to inspect without making changes.
              </small>
            )}
            {canDraw && (
              <small>Drag to paint. Switch to Pan to move the chart.</small>
            )}
            <details>
              <summary>Weekly progress</summary>
              {Array.from({ length: 7 }, (_, i) => dayKey(i)).map((d) => (
                <div key={d}>
                  {d}{" "}
                  <meter
                    min={0}
                    max={Math.max(1, ...Object.values(current.activity || {}))}
                    value={Math.max(0, current.activity?.[d] || 0)}
                  />{" "}
                  {current.activity?.[d] || 0}
                </div>
              ))}
            </details>
            <button aria-pressed={dim} onClick={() => shade(!dim)}>
              Dim chart
            </button>
            <progress max={info.total || 1} value={marks.size} />
            <small>
              Net marks today · {current.activity?.[dayKey()] || 0} · Last 7
              days ·{" "}
              {Array.from(
                { length: 7 },
                (_, n) => current.activity?.[dayKey(n)] || 0,
              ).reduce((a, b) => a + b, 0)}
            </small>
            <b>
              {marks.size} / {info.total} stitched ·{" "}
              {
                cells.filter(
                  (id, i) =>
                    id >= 0 && (focus === -1 || id === focus) && !marks.has(i),
                ).length
              }{" "}
              remaining {focus >= 0 ? "in this color" : ""}
            </b>
          </div>
          {zoom > 0 && (
            <button
              className="xsJump"
              aria-label="Jump to a spot on the chart"
              onClick={(e) => {
                const pane = canvas.current?.parentElement;
                if (!pane) return;
                const box = e.currentTarget.getBoundingClientRect();
                const x = e.detail ? (e.clientX - box.left) / box.width : 0.5,
                  y = e.detail ? (e.clientY - box.top) / box.height : 0.5;
                pane.scrollTo({
                  left: x * w * zoom - pane.clientWidth / 2,
                  top: y * h * zoom - pane.clientHeight / 2,
                });
                locate(
                  `Row ${Math.min(h, 1 + Math.floor(y * h))} · Column ${Math.min(w, 1 + Math.floor(x * w))}`,
                );
              }}
            >
              <Preview chart={current} />
            </button>
          )}
          {zoom > 0 && <small>Tap the small map to jump to a stitch.</small>}
          <div className="editArea">
            <canvas
              ref={canvas}
              style={{
                width: zoom ? zoom * w : "100%",
                touchAction: canDraw ? "none" : "auto",
                filter: dim ? "brightness(.72)" : "none",
                height: "auto",
                display: "block",
              }}
              width={w * 20}
              height={h * 20}
              aria-label={s.edit}
              onPointerDown={(e) => {
                if (!canDraw || !e.isPrimary || e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                stroke.current = {
                  pointer: e.pointerId,
                  last: -1,
                  cells: cells.slice(),
                  chart: current,
                };
                draw(e);
              }}
              onPointerMove={draw}
              onPointerUp={(e) => {
                const line = stroke.current;
                if (!line || line.pointer !== e.pointerId) return;
                draw(e);
                stroke.current = null;
                if (
                  canDraw &&
                  current === line.chart &&
                  line.cells.some((v, i) => v !== cells[i])
                )
                  commit({ ...current, cells: line.cells });
                else redraw((n) => n + 1);
              }}
              onLostPointerCapture={(e) => {
                if (stroke.current?.pointer === e.pointerId) {
                  stroke.current = null;
                  redraw((n) => n + 1);
                }
              }}
              onClick={(e) => {
                if (canDraw) return;
                const b = e.currentTarget.getBoundingClientRect();
                change(
                  Math.floor(((e.clientY - b.top) * h) / b.height) * w +
                    Math.floor(((e.clientX - b.left) * w) / b.width),
                );
              }}
            />
          </div>
          <p>
            {info.total} {s.stitches}, {info.ids.length}{" "}
            {info.ids.length === 1 ? "color" : s.colors}, {info.isolated}{" "}
            {s.isolated}
          </p>
        </>
      )}
      {!edit && (
        <>
          <Loupe
            price={price}
            strands={strands}
            extra={extra}
            exportAction={exportAction}
            alternate={alt}
            meters={inventory.meters}
            chart={current}
            clean={clean.chart}
            guard={guard}
            protect={(pins) => {
              if (!locked) commit({ ...current, pins: [...pins] });
            }}
            apply={commit}
            locked={locked}
            count={count}
            photo={photo}
            crop={crop}
          />
          {!locked && !!info.total && (
            <ProjectLab
              key={which}
              c={current}
              m={{ meters: inventory.meters, count, strands, extra }}
              url={photo}
              crop={crop}
              schedule={{ price, P: priceAt, speed, S: pace, daily, D: hours }}
            />
          )}
          {past.length > 0 && (
            <button
              onClick={() =>
                update({
                  current: past[past.length - 1],
                  past: past.slice(0, -1),
                  future: [current, ...future],
                })
              }
            >
              Undo chart edit
            </button>
          )}
        </>
      )}
      <p>
        {w} × {h} {s.stitches}. {s.size}: {(w / count).toFixed(2)} ×{" "}
        {(h / count).toFixed(2)} in ({count} ct)
      </p>
      <div className="brushes">
        <button
          onClick={() => {
            setEdit(!edit);
            corner(-1);
            mode("paint");
            highlight(-1);
            locate("");
          }}
        >
          {edit ? s.back : s.edit}
        </button>
        {!edit && (
          <button
            onClick={() => {
              setEdit(true);
              mode("mark");
              scale(current.zoom ?? 20);
              highlight(current.focus ?? -1);
            }}
          >
            Stitch mode
          </button>
        )}
        {edit && exportAction}
      </div>
      {error && <p role="alert">{s.error}</p>}
      <details>
        <summary>Print settings &amp; PDF preview</summary>
        <div className="brushes">
          <select
            aria-label="Paper"
            value={letter ? "Letter" : "A4"}
            onChange={(e) => paper(e.target.value === "Letter")}
          >
            <option>A4</option>
            <option>Letter</option>
          </select>
          <select
            aria-label="Symbols"
            value={print}
            onChange={(e) => format(e.target.value as SymbolPdfMode)}
          >
            <option value="standard">Standard</option>
            <option value="large">Large symbols</option>
            <option value="high-contrast">High contrast</option>
          </select>
          <label>
            <input
              type="checkbox"
              checked={color && print !== "high-contrast"}
              disabled={print === "high-contrast"}
              onChange={(e) => ink(e.target.checked)}
            />{" "}
            Color grid
          </label>
          <select
            aria-label="Page layout"
            value={layout}
            onChange={(e) => arrange(e.target.value as typeof layout)}
          >
            <option value="tiles">Tiled pages</option>
            <option value="overlap">Two-stitch overlap</option>
            <option value="single">Fit grid on one page</option>
          </select>
          <label>
            <input
              type="checkbox"
              checked={legend}
              onChange={(e) => repeat(e.target.checked)}
            />{" "}
            Repeat DMC key
          </label>
          <button disabled={disabled} onClick={() => download(true)}>
            Preview PDF
          </button>
        </div>
        <p>
          Print at 100%. Check the one-inch line.{" "}
          {layout === "single"
            ? "The grid scales to fit. Symbols may be small. The key prints separately."
            : layout === "overlap"
              ? "Align two shared rows or columns. Stitch them only once."
              : "Join sheets edge to edge."}
        </p>
        {preview && (
          <a href={preview} target="_blank" rel="noopener">
            Open full PDF preview ↗
          </a>
        )}
      </details>
      <details>
        <summary>
          {s.key} ({info.ids.length})
        </summary>
        {info.ids.map((id) => (
          <p key={id}>
            <i
              style={{
                display: "inline-block",
                width: 18,
                height: 18,
                background: `rgb(${threads[id].rgb.join(",")})`,
              }}
            />{" "}
            DMC {threads[id].code} {threads[id].name}: {info.counts.get(id)}{" "}
            {s.stitches}
          </p>
        ))}
      </details>
      {!edit && (
        <p className="xsHint">
          {cells.every((id, i) => id === alt.cells[i])
            ? "Both palettes match. Edit either copy independently."
            : delta
              ? `Palette ${delta > 0 ? which + 1 : 2 - which} has ${Math.abs(delta)} fewer isolated ${Math.abs(delta) === 1 ? "stitch" : "stitches"}. Check small details before choosing.`
              : "Both versions have the same number of isolated stitches."}
        </p>
      )}
      {!locked && !!info.isolated && (
        <details className="xsClean">
          <summary>Clean up isolated stitches</summary>
          <p>
            An isolated stitch has no matching color in the eight squares around
            it. Reducing these stitches can save thread changes.
          </p>
          <label>
            Strength{" "}
            <select value={strength} onChange={(e) => level(+e.target.value)}>
              <option value="8">Light</option>
              <option value="7">Balanced</option>
              <option value="5">Strong</option>
            </select>
          </label>
          <Preview chart={clean.chart} />
          <p>
            Preview · {clean.changed.length} replacements with the surrounding
            shade. Check highlights. Stitched cells stay untouched.
          </p>
          <button
            disabled={!clean.changed.length}
            onClick={() => {
              commit(clean.chart);
              setBrush(-2);
            }}
          >
            Apply cleanup
          </button>{" "}
          <button
            disabled={!past.length}
            onClick={() =>
              update({
                current: past[past.length - 1],
                past: past.slice(0, -1),
                future: [current, ...future],
              })
            }
          >
            Undo last change
          </button>
        </details>
      )}
      </>}
      <div hidden={locked}>
        <>
          <SavePattern
            strands={strands}
            extra={extra}
            source={source}
            saved={saved}
            charts={hist.map((v) => v.current)}
            which={which}
            count={count}
          />
          {(expanded || visited) && <Supplies
            chart={current}
            count={count}
            inventory={inventory}
            {...{
              strands,
              setStrands,
              extra,
              setExtra,
              price,
              priceAt,
              speed,
              pace,
              daily,
              hours,
            }}
          />}
        </>
      </div>
      </div>
    </div>
  );
}
export function Preview({ chart }: { chart: Chart }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    ctx.clearRect(0, 0, chart.w * 8, chart.h * 8);
    chart.cells.forEach((id, i) => {
      if (id < 0) return;
      const x = (i % chart.w) * 8,
        y = Math.floor(i / chart.w) * 8;
      ctx.fillStyle = `rgb(${threads[id].rgb.join(",")})`;
      ctx.fillRect(x, y, 8, 8);
      ctx.strokeStyle = "rgba(255,255,255,.21)";
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 8, y + 8);
      ctx.moveTo(x + 8, y);
      ctx.lineTo(x, y + 8);
      ctx.stroke();
    });
  }, [chart]);
  return (
    <canvas aria-hidden ref={ref} width={chart.w * 8} height={chart.h * 8} />
  );
}
