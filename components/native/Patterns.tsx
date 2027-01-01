"use client";
import type { PatternSource } from "../Analytics";
import { useState, useEffect } from "react";
import { stats, threads, type Chart } from "@/lib/chart";
import { Field, Fields, Section } from "../Layout";
import { stockKey, validateStock, useFloss, MyFloss } from "./Floss";
import { metersPerStitch } from "@/lib/optimize";
import { purchaseSkeins } from "@/lib/inventory";
import { ids as designIds } from "@/lib/designs";

const prefix = "xstitch:pattern:1:",
  logKey = "xstitch:downloads:1";
const storageError =
  "Device storage is full or unavailable. Enable site storage or free up space. You can still download PDFs and export a backup from the maker.";
export type Pattern = {
  strands?: number;
  extra?: number;
  source?: PatternSource;
  name: string;
  charts: Chart[];
  count: number;
  which: number;
  progress: number;
  updated: number;
};
export type Saved = Pattern & { id: string };
const integer = (v: number, min: number, max: number) =>
  Number.isInteger(v) && v >= min && v <= max;
function validate(p: Pattern): Pattern {
  if (
    typeof p.name !== "string" ||
    !p.name.trim() ||
    p.name.length > 64 ||
    !integer(p.which, 0, 1) ||
    !integer(p.count, 6, 40) ||
    !integer(p.progress, 0, 100) ||
    !Array.isArray(p.charts) ||
    p.charts.length !== 2 ||
    !integer(p.updated, 1, 8640000000000000)
  )
    throw Error();
  const charts = p.charts.map(
    ({ w, h, cells, done, activity, zoom, focus, pins, design }) => {
      if (
        !integer(w, 10, 160) ||
        !integer(h, 1, 240) ||
        !Array.isArray(cells) ||
        cells.length !== w * h ||
        !cells.every((i) => integer(i, -1, threads.length - 1)) ||
        stats({ w, h, cells }).ids.length > 48
      )
        throw Error();
      if (
        done !== undefined &&
        (!Array.isArray(done) ||
          done.length > cells.length ||
          !done.every((i) => integer(i, 0, cells.length - 1) && cells[i] >= 0))
      )
        throw Error();
      const days = activity
        ? Object.fromEntries(
            Object.entries(activity)
              .filter(
                ([k, v]) =>
                  /^\d{4}-\d{1,2}-\d{1,2}$/.test(k) &&
                  integer(v, -38400, 38400),
              )
              .slice(-31),
          )
        : undefined;
      return {
        w,
        h,
        cells,
        activity: days,
        design: design && designIds.includes(design) ? design : undefined,
        pins: Array.isArray(pins)
          ? [
              ...new Set(
                pins.filter((i) => integer(i, 0, w * h - 1) && cells[i] >= 0),
              ),
            ]
          : undefined,
        zoom: zoom && [10, 20, 30, 40].includes(zoom) ? zoom : undefined,
        focus: focus != null && cells.includes(focus) ? focus : undefined,
        done: done ? Array.from(new Set(done)) : undefined,
      };
    },
  );
  if (charts[0].w !== charts[1].w || charts[0].h !== charts[1].h) throw Error();
  return {
    source:
      p.source === "sample" || p.source === "upload" ? p.source : undefined,
    charts,
    name: p.name.trim(),
    which: p.which,
    count: p.count,
    strands: integer(p.strands ?? 0, 1, 6) ? p.strands : 2,
    extra: [10, 20, 30, 40, 50].includes(p.extra ?? 0) ? p.extra : 20,
    progress: p.progress,
    updated: p.updated,
  };
}
export const draftKey = "xstitch:draft:1";
export function readDraft() {
  return validate(JSON.parse(localStorage.getItem(draftKey) || "null"));
}
export function loadPattern(id: string): Saved {
  return {
    ...validate(JSON.parse(localStorage.getItem(prefix + id) || "null")),
    id,
  };
}
function store(p: Pattern, id = crypto.randomUUID() as string) {
  localStorage.setItem(prefix + id, JSON.stringify(validate(p)));
  return id;
}
function portable(p: Pattern) {
  return {
    format: "XStitchTools-1",
    ...validate(p),
    charts: p.charts.map((c) => ({
      ...c,
      cells: c.cells.map((i) => threads[i]?.code ?? null),
    })),
  };
}
function backup(p: Pattern) {
  downloadJson(portable(p), p.name);
}
function downloadJson(data: unknown, name: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function saveVariant(
  c: Chart,
  count: number,
  name: string,
  strands: number,
  extra: number,
) {
  window.dispatchEvent(new Event("xstitch:flush"));
  const draft = localStorage.getItem(draftKey);
  if (draft) {
    const original = readDraft();
    let exists = false;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (
        k?.startsWith(prefix) &&
        localStorage.getItem(k) === JSON.stringify(original)
      ) {
        exists = true;
        break;
      }
    }
    if (!exists) store(original);
  }
  return store({
    name,
    charts: [c, c],
    strands,
    extra,
    count,
    which: 0,
    progress: Math.round(
      ((c.done?.length || 0) * 100) / Math.max(1, stats(c).total),
    ),
    updated: Date.now(),
    source: c.design ? "sample" : "upload",
  });
}
export function parseBackup(text: string) {
  const p = JSON.parse(text);
  if (
    p.format !== "XStitchTools-1" ||
    !Array.isArray(p.charts) ||
    p.charts.length !== 2
  )
    throw Error();
  const ids = new Map(threads.map((t, i) => [t.code, i]));
  for (const c of p.charts)
    c.cells = c.cells.map((code: string | null) =>
      code === null ? -1 : ids.get(code),
    );
  return validate(p);
}
function downloads(): string[] {
  const list = JSON.parse(localStorage.getItem(logKey) || "[]");
  if (!Array.isArray(list) || !list.every((item) => typeof item === "string"))
    throw Error();
  return list;
}
export function recordPdf(chart: Chart, which: number, mode: string) {
  const line = `${new Date().toLocaleString()} · ${mode} PDF · ${chart.w} × ${chart.h} · Palette ${which + 1} · ${stats(chart).ids.length} colors`;
  try {
    localStorage.setItem(
      logKey,
      JSON.stringify([line, ...downloads()].slice(0, 30)),
    );
  } catch {
    /* PDF download works without storage */
  }
}
export function SavePattern({
  preserve,
  strands,
  extra,
  source,
  saved,
  charts,
  which,
  count,
}: {
  preserve: React.RefObject<(() => void) | null>;
  source?: PatternSource;
  saved?: Saved;
  strands: number;
  extra: number;
  charts: Chart[];
  which: number;
  count: number;
}) {
  const [name, setName] = useState(saved?.name || ""),
    [progress, setProgress] = useState(String(saved?.progress ?? 0)),
    [active, setActive] = useState(saved),
    [message, setMessage] = useState("");
  useEffect(
    () => setMessage(""),
    [charts[0], charts[1], which, name, progress, count, strands, extra],
  );
  const [note, setNote] = useState("");
  const marks = charts[which].done;
  const pct = marks
    ? Math.round((100 * marks.length) / Math.max(1, stats(charts[which]).total))
    : progress;
  useEffect(() => {
    const persist = () => {
      try {
        localStorage.setItem(
          draftKey,
          JSON.stringify({
            source,
            name: name.trim() || "Untitled draft",
            strands,
            extra,
            charts,
            count,
            which,
            progress: integer(+pct, 0, 100) ? +pct : 0,
            updated: Date.now(),
          }),
        );
        setNote("Draft saved in this browser · Photo excluded");
      } catch {
        setNote("Draft unavailable. Export a backup before leaving.");
      }
    };
    if (
      saved?.id &&
      saved.charts[0] === charts[0] &&
      saved.charts[1] === charts[1] &&
      saved.which === which &&
      saved.count === count &&
      saved.strands === strands &&
      saved.extra === extra &&
      saved.name === name &&
      saved.progress === +pct
    ) {
      setNote("Saved project · Photo excluded");
      return;
    }
    let pending = true;
    const flush = () => {
      if (pending) {
        persist();
        pending = false;
      }
    };
    const timer = setTimeout(flush, 150);
    window.addEventListener("pagehide", flush);
    window.addEventListener("xstitch:flush", flush);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("xstitch:flush", flush);
    };
  }, [charts[0], charts[1], name, which, count, pct, source, strands, extra]);
  useEffect(() => {
    preserve.current = () => {
      if (pct === "" || !integer(+pct, 0, 100)) throw Error();
      store({source, strands, extra, charts, count, which, progress:+pct, updated:Date.now(), name:name.trim() || "Restored chart"});
    };
    return () => { preserve.current = null; };
  }, [preserve, source, strands, extra, charts, count, which, pct, name]);
  function save(action: "copy" | "update" | "backup") {
    if (!name.trim() || pct === "" || !integer(+pct, 0, 100)) {
      setMessage("Enter a name and a whole percentage from 0 to 100.");
      return;
    }
    const p = {
      source,
      strands,
      extra,
      name: name.trim(),
      charts,
      count,
      which,
      progress: +pct,
      updated: Date.now(),
    };
    if (action === "backup") {
      backup(p);
      return;
    }
    try {
      if (action === "update" && active) {
        const previous = localStorage.getItem(prefix + active.id);
        if (!previous || JSON.parse(previous).updated !== active.updated) {
          setMessage(
            "This project changed or was deleted. Save as new to keep these edits.",
          );
          return;
        }
      }
      const id = store(p, action === "update" ? active?.id : undefined);
      setActive({ ...p, id });
      setMessage("Saved on this device.");
    } catch {
      setMessage(storageError);
    }
  }
  return (
    <>
      <small>{note}</small>
      <details>
        <summary>
          {active?.id ? "Save changes" : "Save pattern"} · On this device
        </summary>
        <p>
          Save both edited charts, the selected palette and your stitching
          progress in this browser. No photo or undo history. Save again after
          editing.
        </p>
        <Fields columns={2}>
          <Field htmlFor="pattern-name" label="Pattern name">
            <input
              id="pattern-name"
              maxLength={64}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field htmlFor="progress" label="Stitched (%)">
            <input
              id="progress"
              type="number"
              min={0}
              max={100}
              value={pct}
              readOnly={!!marks}
              onChange={(e) => setProgress(e.target.value)}
            />
          </Field>
        </Fields>
        <div className="brushes">
          {active?.id && (
            <button onClick={() => save("update")}>Update pattern</button>
          )}
          <button onClick={() => save("copy")}>
            {active?.id ? "Save as new" : "Save on this device"}
          </button>
          <button onClick={() => save("backup")}>Export backup</button>
        </div>
        <p role="status">{message}</p>
        <a href="/my-patterns/">My Patterns</a>
      </details>
      <details>
        <summary>Move to another device</summary>
        <p>Download both charts and your progress. Transfer the file privately, then open My Patterns → Import backup on the other device. Original photos and undo history stay out of the file.</p>
        <button type="button" disabled={pct === "" || !integer(+pct,0,100)} onClick={() => backup({source, strands, extra, charts, count, which, progress:+pct, updated:Date.now(), name:name.trim() || "My pattern"})}>Download transfer file</button>
      </details>
    </>
  );
}
export function Library() {
  const [patterns, setPatterns] = useState<Saved[]>(),
    [log, setLog] = useState<string[]>([]),
    [message, setMessage] = useState("");
  function refresh() {
    try {
      const items: Saved[] = [];
      let damaged = false;
      for (const key of Object.keys(localStorage))
        if (key.startsWith(prefix))
          try {
            items.push(loadPattern(key.slice(prefix.length)));
          } catch {
            damaged = true;
          }
      setPatterns(items.sort((a, b) => b.updated - a.updated));
      setLog(downloads());
      if (damaged)
        setMessage(
          "Some saved data could not be read. Import a backup to restore it.",
        );
    } catch {
      setMessage(storageError);
    }
  }
  useEffect(() => {
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);
  const stock = useFloss();
  const [selected, select] = useState<string[]>([]);
  const needs = new Map<number, number>();
  for (const p of patterns || []) {
    if (!selected.includes(p.id)) continue;
    const c = p.charts[p.which],
      done = new Set(c.done);
    const counts = new Map<number, number>();
    c.cells.forEach((v, i) => {
      if (v >= 0 && !done.has(i)) counts.set(v, (counts.get(v) || 0) + 1);
    });
    const per = metersPerStitch(p.count, p.strands ?? 2, p.extra ?? 20);
    counts.forEach((n, id) => needs.set(id, (needs.get(id) || 0) + n * per));
  }
  async function importLibrary(file: File) {
    const added: string[] = [];
    try {
      if (file.size > 25000000) throw Error();
      const data = JSON.parse(await file.text());
      if (
        data.format !== "XStitchLibrary-1" ||
        !Array.isArray(data.patterns) ||
        data.patterns.length > 500
      )
        throw Error();
      const entries: Pattern[] = data.patterns.map((p: unknown) =>
        parseBackup(JSON.stringify(p)),
      );
      const amounts = validateStock(data.meters);
      if (
        !confirm(
          `Add ${entries.length} saved projects as new copies and update ${Object.keys(amounts).length} stock quantities? Other projects and shades stay unchanged.`,
        )
      )
        return;
      const merged = { ...stock.meters, ...amounts };
      for (const item of entries) added.push(store(item));
      localStorage.setItem(stockKey, JSON.stringify(merged));
      stock.save(merged);
      refresh();
      setMessage("Library imported.");
    } catch {
      for (const id of added) localStorage.removeItem(prefix + id);
      setMessage("Unable to import. Check library file and available storage.");
    }
  }
  async function restore(file: File) {
    let p: Pattern;
    try {
      if (file.size > 1500000) throw Error();
      p = parseBackup(await file.text());
    } catch {
      setMessage(
        "Invalid backup. Choose a JSON backup exported by XStitchTools.",
      );
      return;
    }
    try {
      store({ ...p, updated: Date.now() });
      setMessage("Imported as a new pattern.");
      refresh();
    } catch {
      setMessage(storageError);
    }
  }
  return (
    <>
      <Section title="On this device" id="library">
        <p>
          Only this browser can see these patterns. Clearing site data removes
          them. Export a backup before switching browsers or devices. Anyone
          with the JSON file can open both charts and see your project name and
          progress.
        </p>
        <MyFloss stock={stock} />
        <details>
          <summary>Transfer library &amp; stock</summary>
          <p>
            Move all named projects, stitch marks, pins and floss to a different
            browser. Photos and unsaved drafts are excluded. Keep the file
            private.
          </p>
          <button
            onClick={() =>
              downloadJson(
                {
                  format: "XStitchLibrary-1",
                  patterns: patterns?.map(portable) || [],
                  meters: stock.meters,
                },
                "My-stitch-library",
              )
            }
          >
            Export library
          </button>
          <label>
            Import library
            <input
              type="file"
              accept=".json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importLibrary(f);
                e.target.value = "";
              }}
            />
          </label>
        </details>
        <Field label="Import backup as a new pattern" htmlFor="restore">
          <input
            id="restore"
            type="file"
            accept=".json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void restore(f);
            }}
          />
        </Field>
        <p role="status">{message}</p>
        {patterns?.length === 0 && (
          <p>
            No saved patterns yet. <a href="/#maker">Make a chart</a>, then
            choose Save pattern under the preview.
          </p>
        )}
        {!!patterns?.length && (
          <details>
            <summary>Plan floss across projects</summary>
            <p>
              Uses each project’s fabric, strands and extra floss. Stitches
              marked complete are excluded. Stock is counted once per shade.
              This estimate does not change your inventory.
            </p>
            {patterns.map((p) => (
              <label key={p.id} style={{ display: "block" }}>
                <input
                  type="checkbox"
                  checked={selected.includes(p.id)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...selected, p.id]
                        : selected.filter((k) => k !== p.id),
                    )
                  }
                />{" "}
                {p.name} · {p.count} ct · {p.strands}{" "}
                {p.strands === 1 ? "strand" : "strands"} · {p.extra}% extra
              </label>
            ))}
            {!!needs.size && (
              <table>
                <thead>
                  <tr>
                    <th>DMC</th>
                    <th>Need (m)</th>
                    <th>Stock (m)</th>
                    <th>Buy (skeins)</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from(needs, ([i, n]) => {
                    const code = threads[i].code,
                      v = stock.meters[code] || 0;
                    return (
                      <tr key={code}>
                        <td>{code}</td>
                        <td>{n.toFixed(2)}</td>
                        <td>{v}</td>
                        <td>{purchaseSkeins(n, v)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </details>
        )}
        {patterns?.map((p) => {
          const c = p.charts[p.which];
          return (
            <article key={p.id} className="page-intro">
              <h3>{p.name}</h3>
              <p>
                {c.w} × {c.h} stitches · {p.count} ct · Palette {p.which + 1} ·
                Saved {new Date(p.updated).toLocaleString()}
              </p>
              <p>
                <progress
                  value={p.progress}
                  max={100}
                  aria-label="Stitching progress"
                />{" "}
                {p.charts[p.which].done
                  ? `${p.charts[p.which].done!.length} / ${stats(p.charts[p.which]).total} stitched · ${p.progress === 0 && p.charts[p.which].done!.length ? "<1" : p.progress}%`
                  : `${p.progress}% stitched`}
              </p>
              <div className="brushes">
                <a
                  className="ss-primary"
                  href={"/?pattern=" + encodeURIComponent(p.id) + "#maker"}
                >
                  Continue editing
                </a>
                <button onClick={() => backup(p)}>Export backup</button>
                <button
                  onClick={() => {
                    if (confirm(`Delete “${p.name}” from this browser?`))
                      try {
                        localStorage.removeItem(prefix + p.id);
                        setMessage("Pattern deleted.");
                        refresh();
                      } catch {
                        setMessage(storageError);
                      }
                  }}
                >
                  Delete
                </button>
              </div>
            </article>
          );
        })}
      </Section>
      <Section id="downloads" title="Download history">
        <p>
          Last 30 PDF downloads started in this browser. Files are not stored
          here.
        </p>
        {log.length ? (
          <>
            <ol>
              {log.map((v, i) => (
                <li key={i}>{v}</li>
              ))}
            </ol>
            <div className="brushes">
              <button
                onClick={() => {
                  try {
                    localStorage.removeItem(logKey);
                    refresh();
                  } catch {
                    setMessage(storageError);
                  }
                }}
              >
                Clear history
              </button>
            </div>
          </>
        ) : (
          <p>No downloads recorded.</p>
        )}
      </Section>
      <Section id="services" title="Accounts and orders">
        <p>
          Google sign-in, profiles, cloud storage, orders and subscription
          management are not available yet. Nothing syncs automatically. The
          standard chart and thread list are free without an account.
        </p>
      </Section>
    </>
  );
}
