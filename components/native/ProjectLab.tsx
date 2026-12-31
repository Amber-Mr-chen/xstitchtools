function Repair({ m }: { m: Materials }) {
  const [chart, set] = useState<Chart>(),
    [error, warn] = useState(""),
    [mode, choose] = useState("easy");
  const seq = useRef(0);
  const options = useMemo(
    () =>
      chart &&
      stitchPlans(
        chart,
        m.meters,
        metersPerStitch(m.count, m.strands, m.extra),
      ),
    [chart, m],
  );
  const item = options?.[mode as "easy" | "budget" | "current"];
  return (
    <>
      <p>
        Use a CSV grid you have permission to edit. One DMC code per stitch, a
        dot for blank fabric, no header. Up to 160 columns, 240 rows and 48
        colors. PDF scans are not supported.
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
          accept=".csv"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const id = ++seq.current;
            e.target.value = "";
            set(undefined);
            warn("");
            try {
              if (f.size > 1000000) throw Error("CSV must be under 1 MB.");
              const chart = parseGrid(await f.text());
              if (seq.current === id) set(chart);
            } catch (ex) {
              if (seq.current === id) warn((ex as Error).message);
            }
          }}
        />
      </label>
      <p role="alert">{error}</p>
      {options && item && (
        <>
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
          ok++;
        } catch (e) {
          failures.push(`${file.name}: ${(e as Error).message}`);
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      if (token.current !== id) return;
      if (failures.length) output["skipped.txt"] = strToU8(failures.join("\n"));
      if (ok)
        bundle(
          new Blob([new Uint8Array(zipSync(output, { level: 1 }))], {
            type: "application/zip",
          }),
        );
      set(`${ok} of ${files.length} charts ready. ${failures.join(" ")}`);
    } catch {
      set("Could not package these charts. Try fewer files.");
    } finally {
      if (id === token.current) wait(false);
    }
  }
  return (
    <>
      <p>
        Up to six JPEG, PNG or WebP photos. Each gets an A4 PDF, DMC grid and
        thread report. Inventory is estimated independently per chart.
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
      <p>Local processing · 14 ct · 2 strands · 20% extra</p>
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
function Output({ c, m }: { c: Chart; m: Materials }) {
  const [state, set] = useState("");
  return (
    <div className="labOutput">
      <Preview c={c} />
      <Report c={c} m={m} />
      <button
        className="ss-primary"
        disabled={state === "Preparing…"}
        onClick={async () => {
          set("Preparing…");
          try {
            save(await pdf(c, m), "pattern.pdf");
            set("");
          } catch {
            set("Could not export. Try a smaller chart.");
          }
        }}
      >
        Download this PDF
      </button>
      {!c.design && (
        <button onClick={() => csv(chartCSV(c), "DMC-grid")}>
          Export DMC grid
        </button>
      )}
      <span role="status">{state}</span>
    </div>
  );
}
function Caption({ c, m }: { c: Chart; m: Materials }) {
  const [text, change] = useState(""),
    [border, frame] = useState(false),
    ids = stats(c).ids,
    [ink, pick] = useState(ids[0]);
  const colors = Array.from(
    new Set([...ids, threads.findIndex((t) => t.code === "310")]),
  );
  let result: Chart | undefined,
    error = "";
  try {
    result = personalize(c, text, colors.includes(ink) ? ink : ids[0], border);
  } catch (e) {
    error = (e as Error).message;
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
        <select value={ink} onChange={(e) => pick(+e.target.value)}>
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
      <p role="status">{error}</p>
      {result && result !== c && <Output c={result} m={m} />}
    </>
  );
}
function Finder({
  url,
  crop,
  m,
  c,
  initial,
}: {
  url: string;
  crop: typeof defaults;
  m: Materials;
  c: Chart;
  initial: string;
}) {
  const [mode, choose] = useState("Photo"),
    [focus, move] = useState({ x: 0.5, y: 0.5, radius: 0.32 }),
    [width, W] = useState("120"),
    [colors, C] = useState("24"),
    [budget, B] = useState(""),
    [price, P] = useState(initial),
    [hours, H] = useState(""),
    [speed, S] = useState("100");
  const [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [results, set] = useState<Awaited<ReturnType<typeof recommend>>>([]),
    [index, select] = useState(0);
  const token = useRef(0);
  const key = JSON.stringify([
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
      (+price <= 0 && (budget !== "" || price !== "")) ||
      Math.abs(+price * 100 - Math.round(+price * 100)) > 1e-7 ||
      +speed < 1 ||
      (hours !== "" && +hours <= 0)
    ) {
      warn("Check limits. A budget needs a positive price per skein.");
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
          mode,
          maxWidth: +width,
          maxColors: +colors,
          budget: budget === "" ? null : +budget,
          price: +price || 1,
          hours: hours === "" ? null : +hours,
          speed: +speed,
        },
        () => id !== token.current,
      );
      if (id !== token.current) return;
      const picks = list.filter(
        (v, i) =>
          list.findIndex(
            (x) => x.c.w === v.c.w && x.r.ids.length === v.r.ids.length,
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
  const active = results[index];
  return (
    <>
      <p>
        Compare new charts from the cropped photo. Your edits and progress stay
        in the original. Purchases use your inventory, {m.strands} strands and{" "}
        {m.extra}% extra.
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
            style={{ aspectRatio: `${c.w}/${c.h}` }}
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
            <i
              style={{
                left: focus.x * 100 + "%",
                top: focus.y * 100 + "%",
                width: 200 * focus.radius * Math.min(1, c.h / c.w) + "%",
              }}
            />
          </div>
          {(["x", "y", "radius"] as const).map((k) => (
            <label key={k}>
              Focus {k}
              <input
                type="range"
                min={k === "radius" ? 10 : 0}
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
            ["Max width in stitches", width, W],
            ["Max colors", colors, C],
            ["Price per skein", price, P],
            ["Floss budget", budget, B],
            ["Max hours", hours, H],
            ["Stitches per hour", speed, S],
          ] as const
        ).map(([name, value, update]) => (
          <label key={name}>
            {name}
            <input
              type="number"
              min="0"
              step="any"
              placeholder="Optional"
              value={value}
              onChange={(e) => update(e.target.value)}
            />
          </label>
        ))}
      </div>
      <button className="ss-primary" disabled={busy} onClick={run}>
        {busy ? "Comparing…" : "Find my best fit"}
      </button>
      <p role="status">{error}</p>
      {active && (
        <>
          <strong>
            {results[0].over
              ? "No tested chart meets all limits. Closest options below."
              : "Recommended by color similarity, isolated stitches and effort"}
          </strong>
          <p>
            Time uses stitch count only. Allow extra time for thread changes.
            Costs exclude fabric.
          </p>
          <div className="labChoices">
            {results.map(({ c, r, time, cost, over }, i) => (
              <button
                key={i}
                aria-pressed={i === index}
                onClick={() => select(i)}
              >
                {i === 0 && !over ? "Best fit · " : ""}
                {c.w} × {c.h} · {r.ids.length}{" "}
                {r.ids.length === 1 ? "color" : "colors"} · {time.toFixed(1)} h
                · {r.buy} skeins {price ? `· ${cost.toFixed(2)}` : ""}
                {over ? " · Over limit" : ""}
              </button>
            ))}
          </div>
          <Output c={{ ...active.c, design: c.design }} m={m} />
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
  price,
}: {
  c: Chart;
  m: Materials;
  url?: string;
  crop: typeof defaults;
  price: string;
}) {
  const [tab, open] = useState("");
  return (
    <div className="projectLab">
      <details
        onToggle={(e) => {
          if (!e.currentTarget.open) open("");
          else open("Quality report");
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
                  onClick={() => open(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            {tab === "Quality report" ? (
              <>
                <Report c={c} m={m} />
                {!c.design && (
                  <button onClick={() => csv(chartCSV(c), "DMC-grid")}>
                    Export DMC grid
                  </button>
                )}
              </>
            ) : tab === "Name & date" ? (
              <Caption c={c} m={m} />
            ) : url ? (
              <Finder c={c} m={m} url={url} crop={crop} initial={price} />
            ) : (
              <p>
                Choose your photo again to compare sizes. Backups exclude
                photos.
              </p>
            )}
          </>
        )}
      </details>
    </div>
  );
}
