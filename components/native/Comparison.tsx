"use client";
import { successEvent, type PatternSource } from "../Analytics";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { SavePattern, recordPdf, type Saved } from "./Patterns";
import { Supplies } from "./Supplies";
import { reduceSingles } from "@/lib/chart";
import { track } from "@/lib/shipsite-events";
import { stats, threads, type Chart } from "@/lib/chart";
import type { UiStrings } from "@/lib/ui-strings";

type History = { past: Chart[]; current: Chart; future: Chart[] };
export function Comparison({
  source,
  saved,
  charts,
  count,
  s,
  locked,
  generating,
  restore,
}: {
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
  const clean = reduceSingles(current, strength);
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
  }, [edit, current, w, h, cells, focus]);
  function change(index: number) {
    if (index < 0 || index >= cells.length) return;
    locate(
      `Row ${1 + Math.floor(index / w)} · Column ${1 + (index % w)} · ${cells[index] < 0 ? "Blank" : "DMC " + threads[cells[index]].code}`,
    );
    if (
      tool === "move" ||
      zoom === 0 ||
      locked ||
      (focus >= 0 && cells[index] !== focus)
    )
      return;
    if (tool === "mark") {
      if (cells[index] < 0) return;
      if (marks.has(index)) marks.delete(index);
      else marks.add(index);
      commit({ ...current, done: [...marks] });
      return;
    }
    if (brush === -2) {
      setBrush(cells[index]);
      return;
    }
    if (brush === cells[index]) return;
    const next = cells.slice();
    next[index] = brush;
    update({
      past: [...past.slice(-49), current],
      current: {
        w,
        h,
        cells: next,
        done: current.done?.filter((i) => i !== index),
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
    [locked, current, count],
  );
  const disabled = locked || busy || !info.total;
  async function download() {
    if (disabled || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(false);
    try {
      const { symbolPdf } = await import("@/lib/symbol-pdf");
      if (!pending.current) return;
      const pdf = await symbolPdf(current, count, s);
      if (!pending.current) return;
      const url = URL.createObjectURL(pdf);
      const a = document.createElement("a");
      a.href = url;
      a.download = `XStitchTools-${w}x${h}-${which + 1}.pdf`;
      a.click();
      successEvent("pdf_download", source);
      recordPdf(current, which);
      track("export", { tool: "stitch-pair", format: "pdf" });
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      if (pending.current) setError(true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="comparison" data-tool-output="stitch-pair">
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
                <Preview chart={c} />
                <strong>
                  {i + 1}: {a.ids.length}{" "}
                  {a.ids.length === 1 ? "color" : s.colors}
                </strong>
                <span>
                  {a.total} {s.stitches}
                </span>
                <span>
                  {a.isolated} {s.isolated}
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
              onChange={(e) => setBrush(+e.target.value)}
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
            <progress max={info.total || 1} value={marks.size} />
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
                height: "auto",
                display: "block",
              }}
              width={w * 20}
              height={h * 20}
              aria-label={s.edit}
              onClick={(e) => {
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
      <p>
        {w} × {h} {s.stitches}. {s.size}: {(w / count).toFixed(2)} ×{" "}
        {(h / count).toFixed(2)} in ({count} ct)
      </p>
      <div className="brushes">
        <button
          onClick={() => {
            setEdit(!edit);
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
              scale(20);
            }}
          >
            Stitch mode
          </button>
        )}
        <button
          className="ss-primary"
          disabled={disabled}
          aria-busy={busy}
          onClick={download}
        >
          {busy ? "…" : s.pdf}
        </button>
      </div>
      {error && <p role="alert">{s.error}</p>}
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
              ? `Palette ${delta > 0 ? which + 1 : 2 - which} has ${Math.abs(delta)} fewer isolated ${Math.abs(delta) === 1 ? "stitch" : "stitches"}. An isolated stitch has no same-color neighbor touching its sides or corners within the chart. Fewer scattered stitches can mean fewer thread changes. Compare small details like eye highlights before choosing.`
              : "Both versions have the same number of isolated stitches."}
        </p>
      )}
      {!locked && !!info.isolated && (
        <details className="xsClean">
          <summary>Clean up isolated stitches</summary>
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
      <div hidden={locked}>
        <>
          <SavePattern
            source={source}
            saved={saved}
            charts={hist.map((v) => v.current)}
            which={which}
            count={count}
          />
          <Supplies chart={current} count={count} />
        </>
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
