import { parseOxs, oxs } from "@/lib/chart-exchange";
import { DetailCheck } from "./DetailCheck";
import { saveVariant, parseBackup } from "./Patterns";
function Repair({ m: defaults }: { m: Materials }) {
  const [count, setCount] = useState(defaults.count),
    [extra, setExtra] = useState(defaults.extra),
    [strands, setStrands] = useState(defaults.strands);
  const m = useMemo(
    () => ({ ...defaults, count, strands, extra }),
    [defaults, count, strands, extra],
  );
  const [protectedIds, protect] = useState<number[]>([]);
  const [chart, set] = useState<Chart>(),
    [error, warn] = useState(""),
    [mode, choose] = useState("easy");
  const seq = useRef(0);
  const options = useMemo(
    () =>
      chart &&
      stitchPlans(
        protectedIds.length
          ? {
              ...chart,
              pins: [
                ...new Set([
                  ...(chart.pins || []),
                  ...chart.cells.flatMap((id, i) =>
                    protectedIds.includes(id) ? [i] : [],
                  ),
                ]),
              ],
            }
          : chart,
        m.meters,
        metersPerStitch(m.count, m.strands, m.extra),
      ),
    [chart, m, protectedIds],
  );
  const item = options?.[mode as "easy" | "budget" | "current"];
  return (
    <>
      <p>
        Import a full-cross DMC chart you can edit. Choose OXS, a single
        XStitchTools JSON backup or CSV (one DMC code per stitch, dots for
        blanks, no header). Up to 160 × 240 and 48 colors. No scans, blends or
        fractional stitches. Check fabric count and credits separately.
      </p>
      <button
        onClick={() =>
          csv(
            chartCSV({
              w: 20,
              h: 20,
              cells: Array.from({ length: 400 }, (_, i) =>
                i % 17 === 0 ? 1 : 0,
              ),
            }),
            "sample-grid",
          )
        }
      >
        Download example CSV
      </button>
      <label>
        Open DMC grid
        <input
          type="file"
          accept=".csv,.oxs,.json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const id = ++seq.current;
            e.target.value = "";
            set(undefined);
            warn("");
            try {
              if (f.size > 5000000) throw Error("Choose a chart under 5 MB.");
              const text = await f.text();
              let chart: Chart;
              let allowance = defaults.extra;
              let ct = defaults.count,
                amount = defaults.strands;
              if (/\.oxs$/i.test(f.name)) {
                const { fabric, strandCount, ...grid } = parseOxs(text);
                chart = grid;
                ct = fabric ?? ct;
                amount = strandCount ?? amount;
              } else if (/\.json$/i.test(f.name)) {
                try {
                  const project = parseBackup(text);
                  ct = project.count;
                  allowance = project.extra ?? allowance;
                  amount = project.strands ?? amount;
                  chart = project.charts[project.which];
                  if (!stats(chart).total) throw Error();
                } catch {
                  throw Error("Choose a single project backup with stitches.");
                }
              } else chart = parseGrid(text);
              if (seq.current === id) {
                setCount(ct);
                setExtra(allowance);
                setStrands(amount);
                protect([]);
                choose("easy");
                set(chart);
              }
            } catch (ex) {
              if (seq.current === id) warn((ex as Error).message);
            }
          }}
        />
      </label>
      <p role="alert">{error}</p>
      {options && item && (
        <>
          <div className="labFields">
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
            <label>
              Chart fabric count
              <select value={count} onChange={(e) => setCount(+e.target.value)}>
                {Array.from({ length: 35 }, (_, i) => (
                  <option key={i} value={i + 6}>
                    {i + 6} ct
                  </option>
                ))}
              </select>
            </label>
            <label>
              Strands per stitch
              <select
                value={strands}
                onChange={(e) => setStrands(+e.target.value)}
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          </div>
          <p>
            Check these values before exporting. One strand setting applies to
            all shades. Save a project backup to retain pins and progress.
          </p>
          <p>
            Isolated stitches {options.current.isolated} → {item.isolated} ·
            Purchases {options.current.buy} → {item.buy} skeins · {item.changed}{" "}
            stitches changed
          </p>
          <div className="labTabs">
            {["Original", "Tidy", "Buy less"].map((t, i) => {
              const id = ["current", "easy", "budget"][i];
              return (
                <button
                  key={id}
                  aria-pressed={mode === id}
                  onClick={() => choose(id)}
                >
                  {t}
                </button>
              );
            })}
          </div>
          <details>
            <summary>
              Protect DMC shades · {protectedIds.length} selected
            </summary>
            <p>
              Keep all stitches in these shades. Completed stitches stay fixed.
            </p>
            <div className="shadeLocks">
              {stats(chart!).ids.map((id) => (
                <button
                  key={id}
                  aria-pressed={protectedIds.includes(id)}
                  onClick={() =>
                    protect(
                      protectedIds.includes(id)
                        ? protectedIds.filter((x) => x !== id)
                        : [...protectedIds, id],
                    )
                  }
                >
                  <i style={{ background: threads[id].hex }} />
                  {threads[id].code}
                </button>
              ))}
            </div>
          </details>
          {item.changed > 0 && (
            <details>
              <summary>Review replacements</summary>
              {item.changes.map(([pair, n]) => (
                <div key={pair}>
                  {pair} · {n} stitches
                </div>
              ))}
            </details>
          )}
          <Output c={item.chart} m={m} />
        </>
      )}
    </>
  );
}
function Batch({ m }: { m: Materials }) {
  const [status, set] = useState(""),
    [busy, wait] = useState(false),
    [zip, bundle] = useState<Blob>(),
    [width, W] = useState("100"),
    [colors, C] = useState("24");
  const token = useRef(0);
  useEffect(
    () => () => {
      token.current++;
    },
    [],
  );
  async function processFiles(files: File[]) {
    bundle(undefined);
    if (
      !files.length ||
      files.length > 6 ||
      files.some((f) => f.size > 15000000) ||
      !Number.isInteger(+width) ||
      +width < 10 ||
      +width > 160 ||
      !Number.isInteger(+colors) ||
      +colors < 2 ||
      +colors > 48
    ) {
      set("Choose 1–6 files up to 15 MB each, width 10–160 and 2–48 colors.");
      return;
    }
    const id = ++token.current;
    wait(true);
    try {
      const { zipSync, strToU8 } = await import("fflate");
      const output: Record<string, Uint8Array> = {};
      const failures: string[] = [];
      const completed: Chart[] = [];
      let ok = 0;
      for (const [i, file] of files.entries()) {
        if (token.current !== id) return;
        set(`Preparing ${i + 1} of ${files.length}`);
        const url = URL.createObjectURL(file);
        try {
          if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
            throw Error("Choose JPEG, PNG or WebP.");
          const image = await decodePhoto(url);
          const c = batchChart(image, +width, +colors);
          const name = `${i + 1}-${file.name.replace(/[^a-z0-9_-]/gi, "_").slice(0, 48)}`;
          output[name + ".pdf"] = new Uint8Array(
            await (await pdf(c, m)).arrayBuffer(),
          );
          output[name + "-grid.csv"] = strToU8(chartCSV(c));
          output[name + "-report.csv"] = strToU8(analysis(c, m));
          output[name + ".oxs"] = strToU8(oxs(c, m.count, m.strands));
          completed.push(c);
          ok++;
        } catch (e) {
          failures.push(`${file.name}: ${(e as Error).message}`);
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      if (token.current !== id) return;
      if (failures.length) output["skipped.txt"] = strToU8(failures.join("\n"));
      const list = combinedList(completed, m);
      output["combined-shopping.csv"] = strToU8(
        [
          "DMC,Total stitches,Estimated meters,Stock meters,Buy skeins",
          ...list.map((l) =>
            [l.code, l.n, l.needed.toFixed(3), l.stock, l.buy].join(","),
          ),
        ].join("\n"),
      );
      if (ok)
        bundle(
          new Blob([new Uint8Array(zipSync(output, { level: 1 }))], {
            type: "application/zip",
          }),
        );
      set(
        `${ok} of ${files.length} charts ready. ${ok ? `Combined estimate · ${list.reduce((n, x) => n + x.buy, 0)} skeins to buy. ` : ""}${failures.join(" ")}`,
      );
    } catch {
      set("Could not package these charts. Try fewer files.");
    } finally {
      if (id === token.current) wait(false);
    }
  }
  return (
    <>
      <p>
        Up to six JPEG, PNG or WebP photos. Each gets an A4 PDF, OXS, DMC grid
        and thread report. Use combined-shopping.csv to count your inventory
        once across all charts.
      </p>
      <fieldset disabled={busy}>
        <label>
          Batch width
          <input
            type="number"
            value={width}
            onChange={(e) => {
              W(e.target.value);
              bundle(undefined);
              set("");
            }}
          />
        </label>
        <label>
          Batch colors
          <input
            type="number"
            value={colors}
            onChange={(e) => {
              C(e.target.value);
              bundle(undefined);
              set("");
            }}
          />
        </label>
        <label>
          Choose photos
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              e.target.value = "";
              void processFiles(files);
            }}
          />
        </label>
      </fieldset>
      <p role="status">{status}</p>
      {zip && (
        <button
          className="ss-primary"
          onClick={() => save(zip, "stitch-projects.zip")}
        >
          Download ZIP
        </button>
      )}
    </>
  );
}
export function FileLab({ meters }: { meters: Materials["meters"] }) {
  const m = { meters, count: 14, strands: 2, extra: 20 };
  return (
    <div className="projectLab fileLab">
      <h2>More pattern tools</h2>
      <p>Local processing · Defaults: 14 ct, 2 strands, 20% extra</p>
      <details>
        <summary>Repair a DMC chart</summary>
        <Repair m={m} />
      </details>
      <details>
        <summary>Batch photo to PDF</summary>
        <Batch m={m} />
      </details>
    </div>
  );
}
import { useEffect, useRef, useState, useMemo } from "react";
import { type Chart, drawChart, threads, defaults, stats } from "@/lib/chart";
import {
  type Materials,
  chartCSV,
  report,
  personalize,
  recommend,
  decodePhoto,
  parseGrid,
  batchChart,
} from "@/lib/project-lab";
import { metersPerStitch } from "@/lib/optimize";
import { stitchPlans } from "@/lib/stitch-planner";
import { uiStringsFor } from "@/lib/ui-strings";

function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function csv(text: string, name: string) {
  save(new Blob([text], { type: "text/csv" }), name + ".csv");
}
function analysis(c: Chart, m: Materials) {
  const r = report(c, m);
  return [
    `Width,Height,Stitches,Isolated,Colors,Buy,Fabric,Strands,ExtraPercent,Busiest block`,
    [
      c.w,
      c.h,
      r.total,
      r.isolated,
      r.ids.length,
      r.buy,
      m.count,
      m.strands,
      m.extra,
      r.where.replace(",", ""),
    ].join(","),
    "",
    "DMC,Stitches,Estimated meters,Stock meters,Buy skeins",
    ...r.lines.map((l) =>
      [l.code, l.n, l.needed.toFixed(3), l.stock, l.buy].join(","),
    ),
  ].join("\n");
}
async function pdf(c: Chart, m: Materials) {
  const { symbolPdf } = await import("@/lib/symbol-pdf");
  return symbolPdf(c, m.count, uiStringsFor("en"));
}
function Preview({ c }: { c: Chart }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => drawChart(ref.current!, c), [c]);
  return <canvas ref={ref} aria-label="Stitch preview" />;
}
function Report({ c, m }: { c: Chart; m: Materials }) {
  const r = report(c, m);
  return (
    <>
      <p>
        <strong>
          {c.w} × {c.h} · {r.ids.length}{" "}
          {r.ids.length === 1 ? "color" : "colors"} · {r.total} stitches
        </strong>
        <br />
        {(c.w / m.count).toFixed(1)} × {(c.h / m.count).toFixed(1)} in on{" "}
        {m.count} ct · Est. {r.buy} skeins to buy
      </p>
      <p>
        {r.isolated} isolated (
        {((r.isolated / Math.max(1, r.total)) * 100).toFixed(1)}%).{" "}
        {r.rare.length} shades used for 10 stitches or fewer
        {r.rare.length ? " — DMC " + r.rare.map((l) => l.code).join(", ") : ""}.
      </p>
      <p>
        Most colors in one 10 × 10 block: {r.busiest}, starting at {r.where}.
        Check this area for frequent thread changes.
      </p>
      <button onClick={() => csv(analysis(c, m), "thread-report")}>
        Download report CSV
      </button>
    </>
  );
}
function ChartActions({ c, m }: { c: Chart; m: Materials }) {
  const [error, warn] = useState("");
  return (
    <>
      {!c.design && (
        <>
          <button onClick={() => csv(chartCSV(c), "DMC-grid")}>
            Export DMC grid
          </button>
          <button
            onClick={() =>
              save(
                new Blob([oxs(c, m.count, m.strands)], {
                  type: "application/xml",
                }),
                "chart.oxs",
              )
            }
          >
            Export OXS
          </button>
        </>
      )}
      {c.w >= 10 && stats(c).ids.length <= 48 && (
        <button
          onClick={() => {
            try {
              const id = saveVariant(
                c,
                m.count,
                `Copy · ${c.w} × ${c.h} · ${new Date().toLocaleDateString()}`,
                m.strands,
                m.extra,
              );
              location.assign("/?pattern=" + id + "#maker");
            } catch {
              warn(
                "Unable to save. Export your chart before clearing storage.",
              );
            }
          }}
        >
          Save & edit a copy
        </button>
      )}
      <p>
        Editing a copy saves your existing draft to My Patterns. Photos stay out
        of saved files.
      </p>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
type Limits = {
  candidates: Chart[];
  price: string;
  budget: string;
  cap: number | null;
  speed: number;
  width: number;
  colors: number;
};
function Output({
  limits,
  c,
  m,
  lettering = true,
}: {
  c: Chart;
  m: Materials;
  lettering?: boolean;
  limits?: Limits;
}) {
  const [state, set] = useState("");
  const pending = useRef(0);
  useEffect(() => {
    set("");
    return () => {
      pending.current++;
    };
  }, [c.cells, m.count]);
  return (
    <div className="labOutput">
      <Preview c={c} />
      <Report c={c} m={m} />
      <button
        className="ss-primary"
        disabled={state === "Preparing…"}
        onClick={async () => {
          set("Preparing…");
          const token = ++pending.current;
          try {
            const file = await pdf(c, m);
            if (token !== pending.current) return;
            save(file, "pattern.pdf");
            set("");
          } catch {
            if (token === pending.current)
              set("Could not export. Try a smaller chart.");
          }
        }}
      >
        Download this PDF
      </button>
      <ChartActions c={c} m={m} />
      {lettering && (
        <details>
          <summary>Add a name or date to this version</summary>
          <Caption c={c} m={m} limits={limits} />
        </details>
      )}
      <span role="status">{state}</span>
    </div>
  );
}
function Caption({
  c,
  m,
  limits,
}: {
  c: Chart;
  m: Materials;
  limits?: Limits;
}) {
  const [text, change] = useState(""),
    [fit, refit] = useState(false),
    [border, frame] = useState(false),
    ids = stats(c).ids,
    [ink, pick] = useState(ids[0]);
  const colors = Array.from(
    new Set(
      ids.length < 48
        ? [...ids, threads.findIndex((t) => t.code === "310")]
        : ids,
    ),
  );
  let result: Chart | undefined,
    error = "";
  try {
    result = personalize(c, text, colors.includes(ink) ? ink : ids[0], border);
  } catch (e) {
    error = (e as Error).message;
  }
  if (
    fit &&
    limits &&
    (text.trim() || border) &&
    (!result || assess(result, m, limits).exceeded.length)
  ) {
    result = undefined;
    for (const candidate of limits.candidates) {
      try {
        const option = personalize(
          { ...candidate, design: c.design },
          text,
          colors.includes(ink) ? ink : ids[0],
          border,
        );
        if (!assess(option, m, limits).exceeded.length) {
          result = option;
          error = "Using another tested size or palette for this lettering.";
          break;
        }
      } catch {
        continue;
      }
    }
    if (!result)
      error =
        "No tested chart fits with this lettering. Shorten it, remove the frame or adjust your limits.";
  }
  return (
    <>
      <label>
        Name or date
        <input
          value={text}
          placeholder="Milo · 2026"
          maxLength={32}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      <label>
        Letter & frame color
        <select
          value={colors.includes(ink) ? ink : ids[0]}
          onChange={(e) => pick(+e.target.value)}
        >
          {colors.map((id) => (
            <option key={id} value={id}>
              DMC {threads[id].code} · {threads[id].name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={border}
          onChange={(e) => frame(e.target.checked)}
        />{" "}
        Add a stitched frame
      </label>
      {limits && (
        <label>
          <input
            type="checkbox"
            checked={fit}
            onChange={(e) => refit(e.target.checked)}
          />{" "}
          Refit with lettering within my limits
        </label>
      )}
      <p role="status">{error}</p>
      {result && result !== c && (
        <>
          {limits && <LimitCheck c={result} m={m} limits={limits} />}
          <Output c={result} m={m} lettering={false} />
        </>
      )}
    </>
  );
}
import { availableHours, combinedList, type Focus } from "@/lib/project-lab";
function LimitCheck({
  c,
  m,
  limits: l,
}: {
  c: Chart;
  m: Materials;
  limits: Limits;
}) {
  const { time, cost, exceeded } = assess(c, m, l);
  return (
    <p className="labNote" role="status">
      Personalized chart · {time.toFixed(1)} h{" "}
      {l.price && `· ${cost.toFixed(2)} in floss`}.{" "}
      {exceeded.length
        ? `Over limit for ${exceeded.join(", ")}.`
        : "Within your limits."}
    </p>
  );
}
function assess(c: Chart, m: Materials, l: Limits) {
  const r = report(c, m),
    time = r.total / l.speed,
    cost = Math.round(r.buy * +l.price * 100) / 100;
  const exceeded = [
    l.budget !== "" && cost > +l.budget && "budget",
    l.cap !== null && time > l.cap && "time",
    c.w > l.width && "width",
    r.ids.length > l.colors && "color count",
  ].filter(Boolean);
  return { time, cost, exceeded };
}
type Schedule = {
  price: string;
  P: (s: string) => void;
  speed: string;
  S: (s: string) => void;
  daily: string;
  D: (s: string) => void;
};
function Finder({
  url,
  crop,
  m,
  c,
  schedule: { price, P, speed, S, daily, D },
}: {
  url: string;
  crop: typeof defaults;
  m: Materials;
  c: Chart;
  schedule: Schedule;
}) {
  const [mode, choose] = useState("Photo"),
    [focus, move] = useState({ x: 0.5, y: 0.5, radius: 0.32 }),
    [width, W] = useState("120"),
    [colors, C] = useState("24"),
    [budget, B] = useState(""),
    [deadline, finish] = useState(""),
    [reserve, R] = useState("15"),
    [strength, intensity] = useState(100),
    [others, add] = useState<Focus[]>([]),
    [hours, H] = useState(""),
    [goal, prioritize] = useState("Balanced");
  const now = new Date(),
    today = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  let capacity: number | null = null;
  if (deadline)
    try {
      capacity = availableHours(today, deadline, +daily, +reserve);
    } catch {
      capacity = -1;
    }
  const cap = hours === "" ? capacity : Math.min(+hours, capacity ?? Infinity);
  const [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [results, set] = useState<Awaited<ReturnType<typeof recommend>>>([]),
    [index, select] = useState(0);
  const token = useRef(0);
  const key = JSON.stringify([
    deadline,
    capacity,
    others,
    strength,
    url,
    crop,
    m,
    mode,
    focus,
    width,
    colors,
    budget,
    price,
    hours,
    speed,
  ]);
  useEffect(() => {
    set([]);
    warn("");
    wait(false);
    return () => {
      token.current++;
    };
  }, [key]);
  async function run() {
    if (
      !Number.isInteger(+width) ||
      +width < 10 ||
      +width > 160 ||
      !Number.isInteger(+colors) ||
      +colors < 2 ||
      +colors > 48 ||
      +budget < 0 ||
      (price === "" && budget !== "") ||
      +price < 0 ||
      Math.abs(+price * 100 - Math.round(+price * 100)) > 1e-7 ||
      +speed < 1 ||
      (cap !== null && cap <= 0) ||
      (hours !== "" && +hours <= 0)
    ) {
      warn(
        "Use 10–160 stitches, 2–48 colors, a future or current date and a positive pace. Budgets need a price with up to two decimals.",
      );
      return;
    }
    const id = ++token.current;
    wait(true);
    warn("");
    set([]);
    try {
      const input = await decodePhoto(url);
      const list = await recommend(
        input,
        crop,
        m,
        {
          focus,
          others,
          strength: strength / 100,
          mode,
          maxWidth: +width,
          maxColors: +colors,
          budget: budget === "" ? null : +budget,
          price: price === "" ? 1 : +price,
          hours: cap,
          speed: +speed,
        },
        () => id !== token.current,
        (step, total) => {
          if (id === token.current) warn(`Checking size ${step} of ${total}…`);
        },
      );
      if (id !== token.current) return;
      warn("");
      const picks = list.filter(
        (v, i) =>
          list.findIndex(
            (x) =>
              x.c.w === v.c.w &&
              x.r.ids.length === v.r.ids.length &&
              x.r.buy === v.r.buy &&
              x.r.isolated === v.r.isolated,
          ) === i,
      );
      if (!picks.length) throw Error("No visible stitches. Change the crop.");
      select(0);
      set(picks);
    } catch (e) {
      if (token.current === id) warn((e as Error).message);
    } finally {
      if (token.current === id) wait(false);
    }
  }
  const ranked = useMemo(() => {
    const metric = (x: (typeof results)[number]) =>
      goal === "Lowest cost"
        ? x.r.buy
        : goal === "Fastest"
          ? x.time
          : goal === "Closest colors"
            ? x.error
            : goal === "Fewer stray stitches"
              ? x.r.isolated
              : x.score;
    return [...results].sort(
      (a, b) => a.over - b.over || metric(a) - metric(b) || a.score - b.score,
    );
  }, [results, goal]);
  const active = ranked[index];
  return (
    <>
      <p>
        Compare new charts from the cropped photo. Your edits and progress stay
        in the original. Purchases use your inventory, {m.strands}{" "}
        {m.strands === 1 ? "strand" : "strands"} and {m.extra}% extra.
      </p>
      <label>
        Photo treatment
        <select value={mode} onChange={(e) => choose(e.target.value)}>
          {["Photo", "Pet", "Portrait"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      {mode !== "Photo" && (
        <>
          <p>
            Tap the{" "}
            {mode === "Pet"
              ? "eyes or muzzle to sharpen local contrast"
              : "face to soften similar tones while keeping strong edges"}
            . The circled area gets more weight when comparing charts.
          </p>
          <div
            className="focusBox"
            style={{
              aspectRatio: `${c.w}/${c.h}`,
              width: `min(100%, ${(480 * c.w) / c.h}px)`,
            }}
            onClick={(e) => {
              const b = e.currentTarget.getBoundingClientRect();
              move({
                ...focus,
                x: (e.clientX - b.left) / b.width,
                y: (e.clientY - b.top) / b.height,
              });
            }}
          >
            <img
              alt="Cropped photo"
              src={url}
              style={{
                width: `${10000 / (100 - crop.left - crop.right)}%`,
                height: `${10000 / (100 - crop.top - crop.bottom)}%`,
                left: `${(-100 * crop.left) / (100 - crop.left - crop.right)}%`,
                top: `${(-100 * crop.top) / (100 - crop.top - crop.bottom)}%`,
              }}
            />
            {others.map((a, i) => (
              <i
                key={i}
                style={{
                  boxShadow: "none",
                  borderColor: "#ffd874",
                  zIndex: 1,
                  left: a.x * 100 + "%",
                  top: a.y * 100 + "%",
                  width: 200 * a.radius * Math.min(1, c.h / c.w) + "%",
                }}
              />
            ))}
            <i
              style={{
                left: focus.x * 100 + "%",
                top: focus.y * 100 + "%",
                width: 200 * focus.radius * Math.min(1, c.h / c.w) + "%",
              }}
            />
          </div>
          <button
            disabled={others.length >= 2}
            onClick={() => {
              add([...others, focus]);
              move({ ...focus, x: focus.x < 0.5 ? 0.7 : 0.3 });
            }}
          >
            Add focus area
          </button>
          {others.length > 0 && (
            <button
              onClick={() => {
                move(others[others.length - 1]);
                add(others.slice(0, -1));
              }}
            >
              Remove last area
            </button>
          )}
          <p>
            Move the white circle. Gold circles stay fixed. High-contrast points
            inside these areas are pinned during cleanup.
          </p>
          <label>
            Effect strength · {strength}%
            <input
              type="range"
              min="0"
              max="100"
              value={strength}
              onChange={(e) => intensity(+e.target.value)}
            />
          </label>
          {(["x", "y", "radius"] as const).map((k) => (
            <label key={k}>
              Focus {k}
              <input
                type="range"
                min={k === "radius" ? 5 : 0}
                max={k === "radius" ? 60 : 100}
                value={focus[k] * 100}
                onChange={(e) => move({ ...focus, [k]: +e.target.value / 100 })}
              />
            </label>
          ))}
        </>
      )}
      <div className="labFields">
        {(
          [
            ["Max width in stitches", width, W, 10, 160],
            ["Max colors", colors, C, 2, 48],
            ["Price per skein", price, P, 0, undefined],
            ["Floss budget", budget, B, 0, undefined],
            ["Max hours", hours, H, 0, undefined],
            ["Stitches per hour", speed, S, 1, undefined],
          ] as const
        ).map(([name, value, update, min, max]) => (
          <label key={name}>
            {name}
            <input
              type="number"
              min={min}
              max={max}
              inputMode={max ? "numeric" : "decimal"}
              step={max ? 1 : "any"}
              placeholder={
                max ? `${min}–${max}` : min ? "Required" : "Optional"
              }
              value={value}
              onChange={(e) => update(e.target.value)}
            />
          </label>
        ))}
      </div>
      <label>
        Finish by (optional)
        <input
          type="date"
          min={today}
          value={deadline}
          onChange={(e) => finish(e.target.value)}
        />
      </label>
      {deadline && (
        <>
          <div className="labFields">
            <label>
              Daily stitching hours
              <input
                type="number"
                min="0.1"
                max="24"
                step="0.1"
                value={daily}
                onChange={(e) => D(e.target.value)}
              />
            </label>
            <label>
              Reserve for breaks (%)
              <input
                type="number"
                min="0"
                max="90"
                value={reserve}
                onChange={(e) => R(e.target.value)}
              />
            </label>
          </div>
          <p>
            {cap !== null && cap > 0
              ? `${cap.toFixed(2)} stitching hours available including today, after limits and reserve.`
              : "Check the date and available hours."}
          </p>
        </>
      )}
      <button className="ss-primary" disabled={busy} onClick={run}>
        {busy ? "Comparing…" : "Find my best fit"}
      </button>
      {busy && (
        <button
          onClick={() => {
            token.current++;
            wait(false);
            warn("Comparison stopped. Your chart is unchanged.");
          }}
        >
          Stop comparison
        </button>
      )}
      <p role="status">{error}</p>
      {active && (
        <>
          <strong>
            {ranked[0].over
              ? "No tested chart meets all limits. Closest options below."
              : `${ranked.filter((x) => !x.over).length} options within limits`}
          </strong>
          <p>
            Time uses stitch count only. Allow extra time for thread changes.
            Costs exclude fabric.
          </p>
          <label>
            Prioritize
            <select
              value={goal}
              onChange={(e) => {
                prioritize(e.target.value);
                select(0);
              }}
            >
              {[
                "Balanced",
                "Lowest cost",
                "Fastest",
                "Closest colors",
                "Fewer stray stitches",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <div
            className="labChoices"
            key={goal}
            aria-label="Chart options"
            role="group"
          >
            {ranked.map(({ c, r, time, cost, over }, i) => (
              <button
                key={i}
                aria-pressed={i === index}
                onClick={() => select(i)}
              >
                {i === 0 && !over ? "Best fit · " : ""}
                {c.w} × {c.h} · {r.ids.length}{" "}
                {r.ids.length === 1 ? "color" : "colors"} · {time.toFixed(1)} h
                · {r.buy} {r.buy === 1 ? "skein" : "skeins"}{" "}
                {price ? `· ${cost.toFixed(2)}` : ""}
                {` · ${r.isolated} isolated`}
                {over ? " · Over limit" : ""}
              </button>
            ))}
          </div>
          {mode !== "Photo" && (
            <DetailCheck
              chart={active.c}
              crop={crop}
              url={url}
              areas={[...others, focus]}
            />
          )}
          <p className="labNote">
            {budget !== "" &&
              (active.cost > +budget
                ? `${(active.cost - +budget).toFixed(2)} over budget. `
                : `${(+budget - active.cost).toFixed(2)} left in budget. `)}
            {cap !== null &&
              (active.time > cap
                ? `${Math.ceil((active.time - cap) * 60)} min over time. `
                : `${Math.floor((cap - active.time) * 60)} min to spare. `)}
            {active.c.pins?.length
              ? `${active.c.pins.length} contrast points protected.`
              : ""}
          </p>
          <Output
            limits={{
              candidates: ranked.map((v) => v.c),
              price,
              budget,
              cap,
              speed: +speed,
              width: +width,
              colors: +colors,
            }}
            c={{ ...active.c, design: c.design }}
            m={m}
          />
        </>
      )}
    </>
  );
}
export function ProjectLab({
  c,
  m,
  url,
  crop,
  schedule,
}: {
  c: Chart;
  m: Materials;
  url?: string;
  crop: typeof defaults;
  schedule: Schedule;
}) {
  const [tab, open] = useState("");
  const [mounted, mount] = useState<string[]>([]);
  return (
    <div className="projectLab">
      <details
        onToggle={(e) => {
          if (e.currentTarget.open && !tab) open("Quality report");
        }}
      >
        <summary>Quality report, custom fit & lettering</summary>
        <p>Try a separate version without replacing your draft.</p>
        {tab && (
          <>
            <div className="labTabs">
              {["Quality report", "Size & budget", "Name & date"].map((t) => (
                <button
                  key={t}
                  aria-pressed={t === tab}
                  onClick={() => {
                    mount(previous => previous.includes(t) ? previous : [...previous,t]);
                    open(t);
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
            <div hidden={tab !== "Quality report"}>
              <Report c={c} m={m} />
              <ChartActions c={c} m={m} />
            </div>
            <div hidden={tab !== "Name & date"}>
              {mounted.includes("Name & date") && <Caption c={c} m={m} />}
            </div>
            <div hidden={tab !== "Size & budget"}>
              {mounted.includes("Size & budget") && (url ? (
                <Finder c={c} m={m} url={url} crop={crop} schedule={schedule} />
              ) : (
                <p>
                  Choose your photo again to compare sizes. Backups exclude
                  photos.
                </p>
              ))}
            </div>
          </>
        )}
      </details>
    </div>
  );
}
