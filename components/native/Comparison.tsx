"use client";
import { successEvent, type PatternSource } from "../Analytics";
import { memo, useState, useEffect, useLayoutEffect, useRef, useMemo } from "react";
import { SavePattern, recordPdf, type Saved } from "./Patterns";
import { Supplies } from "./Supplies";
import { Loupe } from "./Loupe";
import { MyFloss, type Floss } from "./Floss";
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
import { ZoomFrame } from "./ZoomFrame";
import anchorReference from "@/lib/anchor-reference.json";
import { BudgetProof } from './BudgetProof';
// The parent hides the panel. Retain local edits while closed, refresh on reveal.
const PanelBody = memo(function PanelBody({active, children}: {active:boolean; children:React.ReactNode}) {
  return active ? children : null;
}, (_,next) => !next.active);
const Draft = memo(SavePattern);
export function Comparison({
  preserve,
  panel, limits, start, maxWidth, changePhoto, startOver, adjust, fabric,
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
  panel: string;
  preserve: React.RefObject<(() => void) | null>;
  limits: number[];
  start: number;
  maxWidth: number;
  changePhoto: () => void;
  startOver: () => void;
  adjust: (width: number, colors: number, index: number) => void;
  fabric: (count: number) => void;
  customize: (panel: string, button?: HTMLButtonElement) => void;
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
  const [which, select] = useState(saved?.which ?? start),
    [edit, setEdit] = useState(false),
    [brush, setBrush] = useState(-2),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const designs = useMemo(() => hist.map(h => h.current), [hist]);
  const metrics = useMemo(() => designs.map(stats), [designs]);
  const baseColors = useMemo(() => Array.from(new Set(charts[which].cells.filter(id => id >= 0))).sort((a,b) => a-b), [charts,which]);
  const { past, current, future } = hist[which],
    { w, h, cells } = current,
    info = metrics[which];
  const canvas = useRef<HTMLCanvasElement>(null);
  const [zoom, scale] = useState(20),
    [tool, mode] = useState("paint"),
    [focus, highlight] = useState(-1),
    [position, locate] = useState(""),
    [strength, level] = useState(7);
  const marks = new Set(current.done),
    alt = hist[1 - which].current,
    delta = metrics[1-which].isolated - info.isolated;
  const guard = useMemo(() => new Set(current.pins), [current.pins]);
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
  const [width, setWidth] = useState(w);
  const [original, showOriginal] = useState(false);
  const [dragging, setDragging] = useState(false);
  const disabled = locked || busy || !info.total || width !== w;
  const expanded = panel === "Edit";
  const [showAnchor, setShowAnchor] = useState(false);
  const anchorCodes = anchorReference as Record<string, string>;
  function panelButton(name: string, label: string) {
    return <button key={name} type="button" aria-expanded={panel === name}
      aria-controls={name === "Photo" ? "photo-tools" : "pattern-tools"}
      disabled={busy || locked || width !== w}
      onClick={e => {
        customize(panel === name ? "" : name, e.currentTarget);
        if (e.detail === 0 && panel !== name) {
          const id = name === "Photo" ? "photo-tools" : "pattern-tools";
          requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`#${id} .panelHeading button`)?.focus({preventScroll:true}));
        }
      }}>{label}</button>;
  }
  const safeToReplace = () => (hist.every((item,i) => item.current === charts[i]) && strands === 2 && extra === 20 && !price && !letter && !legend && !color && print === "standard" && layout === "tiles") || confirm("Regenerating resets manual edits and custom print or project settings. Continue?");
  useEffect(() => {
    if (locked && !generating) {setWidth(w); return;}
    if (dragging || width === w || locked) return;
    const t = setTimeout(() => {
      if (safeToReplace()) adjust(width, limits[which], which);
      else setWidth(w);
    }, 180);
    return () => clearTimeout(t);
  }, [width, dragging, locked, generating, which, w]);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const chooseColors = (n: number) => {
    const idx = limits.indexOf(n);
    showOriginal(false);
    if (idx >= 0) { select(idx); setBrush(-2); }
    else if (safeToReplace()) adjust(w, n, which);
  };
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
        <div className="firstPattern makerLite">
          <div className="liteArt">
            <ZoomFrame key={original && photo ? "original" : "chart"} label={original && photo ? "Original photo" : `Stitched preview, ${w} by ${h} stitches, ${info.ids.length} colors`}>
              {original && photo ? <img src={photo} alt="Original" /> : <Preview chart={current} />}
            </ZoomFrame>
            <div className="liteLinks">
              {photo && <button aria-pressed={original} onClick={() => showOriginal(!original)}>{original ? "Show pattern" : "Show original"}</button>}
              <button disabled={busy || locked || width !== w} onClick={changePhoto}>{saved && !photo ? "Reopen photo" : "Change photo"}</button>

            </div>
          </div>
          <div className="firstActions">
            {saved && !photo && !locked && <small>Chart restored without its photo. Reopen the photo to change size or colors. Your current chart will be saved separately.</small>}
            <label className="liteRow" htmlFor="liteWidth">Size <span>{width} × {Math.round(h*width/w)} stitches</span></label>
            {photo && <input type="range" aria-label="Width in stitches" id="liteWidth" min="10" max={Math.max(maxWidth,w)} value={width}
              disabled={busy || locked} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);setDragging(true);}}
              onLostPointerCapture={()=>setDragging(false)} onPointerUp={()=>setDragging(false)} onPointerCancel={()=>setDragging(false)}
              onChange={e=>{showOriginal(false);setWidth(+e.target.value);}} />}
            {photo ? <div className="liteRow"><span>Colors<small className="colorHint">{limits[which] <= 12 ? "Simpler" : limits[which] <= 24 ? "Balanced" : limits[which] <= 36 ? "Detailed" : "Most shades"}</small></span><div className="quickColors" role="group" aria-label="Maximum colors">
              {Array.from(new Set([12,24,36,48,limits[which]])).sort((a,b)=>a-b).map(n=><button key={n} type="button" aria-pressed={limits[which]===n}
                disabled={busy || locked || width !== w} onClick={()=>chooseColors(n)}>{n}</button>)}
            </div></div> : <span>{info.ids.length} colors</span>}
            <label className="liteRow">Fabric <small className="fabricHint">{count} stitches/in</small><select aria-label="Fabric count" title="14 ct is a common starting point. Higher counts make smaller stitches." value={count} disabled={busy || locked || width !== w} onChange={e=>fabric(+e.target.value)}>
              {Array.from(new Set([11,14,16,18,20,count])).sort((a,b)=>a-b).map(n=><option key={n} value={n}>{n} ct</option>)}
            </select></label>
            <span role="status" className="finishedSize">{generating || width !== w ? "Updating pattern…" : locked ? "Apply or cancel photo changes" : <><span>{(w/count).toFixed(2)} × {(h/count).toFixed(2)} in</span> · <span>{(w*2.54/count).toFixed(1)} × {(h*2.54/count).toFixed(1)} cm</span> · <span>{info.ids.length} colors</span></>}</span>
            {exportAction}
            <div className="liteLinks">{panelButton("Threads", "View thread list")}{panelButton("Print", "Print options")}</div>
            {error && <p role="alert">{s.error}</p>}
          </div>
        </div>
        <div className="liteLinks liteNav">
          {panelButton("Photo", "Crop & style")}
          {panelButton("Edit", "Pattern editor")}
          {panelButton("Projects", "My projects")}
          {panelButton("Budget", "Fit my budget · Test")}
          <button type="button" disabled={busy || generating || width !== w} onClick={startOver}>Start over</button>
        </div>
      <div className="extraTools" id="pattern-tools" hidden={!panel || panel==="Photo"}>
      <div className="panelHeading"><h2>{{Budget:'Fit my budget',Threads:"DMC threads",Edit:"Pattern editor",Projects:"My projects",Print:"Print options"}[panel]}</h2><button onClick={()=>customize("")}>Close</button></div>
      {panel==='Budget' && !disabled && <BudgetProof chart={current} per={per} stock={inventory.meters} count={count} s={s} strands={strands} extra={extra}/>}
      <div hidden={!expanded}>
      <PanelBody active={expanded}>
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
            const a = metrics[i];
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
              {baseColors.map((id) => (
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
                {baseColors.map((i) => (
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
      </PanelBody>
      </div>
      <div hidden={panel!=="Print"}>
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
        {exportAction}
      </div>
      <div hidden={panel!=="Threads"}>
        <PanelBody active={panel==="Threads"}>
        <label className="anchorOption"><input type="checkbox" checked={showAnchor} onChange={e=>setShowAnchor(e.target.checked)} /> Show Anchor alternatives</label>
        {showAnchor && <small className="shadeNote">Approximate matches for {info.ids.filter(id=>anchorCodes[threads[id].code]).length} of {info.ids.length} colors. Compare real thread in daylight. The PDF and shopping list use DMC. Sources · <a href="https://www.yarntree.com/018anchc.htm" target="_blank" rel="noreferrer">Yarn Tree</a> and <a href="https://www.stitchtastic.com/blog/stch/dmc-to-anchor-thread-conversion-chart/" target="_blank" rel="noreferrer">Stitchtastic</a>.</small>}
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
            {showAnchor && <small className="shadeNote">{anchorCodes[threads[id].code] ? `≈ Anchor ${anchorCodes[threads[id].code]}` : "No verified alternative"}</small>}
          </p>
        ))}
        <MyFloss stock={inventory} />
        </PanelBody>
      </div>
      <div hidden={!expanded}>
      <PanelBody active={expanded}>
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
        <details className="xsClean" onToggle={e => setCleanupOpen(e.currentTarget.open)}>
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
          {cleanupOpen && <Preview chart={clean.chart} />}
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
      </PanelBody>
      </div>
      <div hidden={locked || panel!=="Projects"}>
        <>
          <Draft
            preserve={preserve}
            strands={strands}
            extra={extra}
            source={source}
            saved={saved}
            charts={designs}
            which={which}
            count={count}
          />
        </>
      </div>
      <div hidden={panel!=="Threads"}>
          <PanelBody active={panel==="Threads"}><Supplies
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
          /></PanelBody>
      </div>
      {['Threads','Edit','Print'].includes(panel) && <button type="button" className="panelEnd" onClick={()=>customize('')}>Close {panel==='Threads'?'thread list':panel==='Edit'?'pattern editor':'print options'} ↑</button>}
      </div>
    </div>
  );
}
export function Preview({ chart }: { chart: Chart }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    const tile = document.createElement("canvas");
    tile.width = tile.height = 8;
    const stamp = tile.getContext("2d", {willReadFrequently:true})!;
    stamp.strokeStyle = "rgba(255,255,255,.21)";
    stamp.beginPath();
    stamp.moveTo(0, 0); stamp.lineTo(8, 8);
    stamp.moveTo(8, 0); stamp.lineTo(0, 8);
    const tiles = new Map<number, Uint32Array>();
    const image = ctx.createImageData(chart.w*8, chart.h*8);
    const pixels = new Uint32Array(image.data.buffer);
    chart.cells.forEach((id, i) => {
      if (id < 0) return;
      let block = tiles.get(id);
      if (!block) {
        stamp.fillStyle = threads[id].hex;
        stamp.fillRect(0,0,8,8);
        stamp.stroke();
        block = new Uint32Array(stamp.getImageData(0,0,8,8).data.buffer);
        tiles.set(id,block);
      }
      let dest = Math.floor(i/chart.w)*8*image.width + (i%chart.w)*8;
      for (let row=0;row<64;row+=8,dest+=image.width) {
        for (let col=0;col<8;col++) pixels[dest+col]=block[row+col];
      }
    });
    ctx.putImageData(image,0,0);
  }, [chart]);
  return (
    <canvas aria-hidden ref={ref} width={chart.w * 8} height={chart.h * 8} />
  );
}
