"use client";
import { useState } from "react";
import { guides } from "@/lib/guides";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { Container } from "../Layout";
import { matchThread, reduceSingles, stats, threads } from "@/lib/chart";
import type { NativeRouteProps } from "./registry";
export function GuideLinks() {
  return (
    <nav aria-label="Specialty tools" className="guideLinks">
      {guides.map((g) => (
        <a key={g.path} href={g.path}>
          {g.h1}
        </a>
      ))}
    </nav>
  );
}
function Grid({ edit }: { edit: boolean }) {
  const start = [
    1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
    1, 1, 1, 0, 0, 1, 1, 1, 0, 0,
  ];
  const [cells, set] = useState(start);
  const c = { cells, w: 7, h: 5 };
  return (
    <>
      <p>Tap a square to switch colors. {stats(c).isolated} isolated.</p>
      <div
        style={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: "repeat(7,1fr)",
          maxWidth: 390,
        }}
      >
        {cells.map((n, i) => (
          <button
            key={i}
            style={{ background: n ? "#bfd6c1" : "#974323", padding: 0 }}
            aria-label={"Square " + (i + 1)}
            aria-pressed={!n}
            onClick={() => set(cells.map((v, k) => (k === i ? 1 - v : v)))}
          />
        ))}
      </div>
      {!edit && (
        <button onClick={() => set(reduceSingles(c, 5).chart.cells)}>
          Clean sample
        </button>
      )}{" "}
      <button onClick={() => set(start)}>Reset sample</button>
    </>
  );
}
export default function Guide({ config, route }: NativeRouteProps) {
  const g = guides.find((v) => v.path === route.path)!;
  const s = g.slug;
  const [inputs, update] = useState<Record<string, string>>({}),
    [hex, pick] = useState("#a11242");
  const field = (name: string, def: number, min = 1, max = 1000000) => (
    <label key={name}>
      {name}
      <input
        type="number"
        value={inputs[name] ?? def}
        min={min}
        max={max}
        onChange={(e) => update({ ...inputs, [name]: e.target.value })}
      />
    </label>
  );
  const val = (name: string, def: number) => Number(inputs[name] ?? def);
  const ct = val("Fabric count", 14),
    w = val("Width in stitches", 100),
    h = val("Height in stitches", 75),
    n = val("Total stitches", 6700),
    done = val("Completed", 0),
    margin = val("Border in inches", 3),
    rate = val("Stitches per hour", 100);
  let fields,
    answer,
    href = "/";
  const valid = (...ns: number[]) =>
    ns.every((v) => Number.isInteger(v) && v > 0 && v <= 1000000);
  if (s.includes("matcher")) {
    const t = matchThread(
      hex
        .slice(1)
        .match(/../g)!
        .map((k) => parseInt(k, 16)),
    );
    fields = (
      <label>
        Pick a color
        <input
          type="color"
          value={hex}
          onChange={(e) => pick(e.target.value)}
        />
      </label>
    );
    answer = (
      <>
        <i className="dot" style={{ background: t.hex }} /> DMC {t.code} ·{" "}
        {t.name} · {t.hex}
      </>
    );
  } else if (s.includes("progress")) {
    fields = [
      field("Total stitches", 6700),
      field("Completed", 0, 0, n),
      field("Stitches per hour", 100),
      field("Minutes per session", 45),
    ];
    const minutes = val("Minutes per session", 45);
    answer =
      valid(n, rate, minutes) &&
      Number.isInteger(done) &&
      done >= 0 &&
      done <= n
        ? `${n - done} left · ${Math.ceil(((n - done) * 60) / rate / minutes)} sessions`
        : "Check totals and pace.";
    href = "/my-patterns/";
  } else if (s.includes("floss")) {
    fields = [
      field("Total stitches", 6700),
      field("Fabric count", 14, 6, 40),
      field("Strands", 2, 1, 6),
      field("Extra percent", 20, 0, 100),
    ];
    const strands = val("Strands", 2),
      extra = val("Extra percent", 20);
    let m =
      ((((n * (2 * Math.SQRT2 + 2) * 0.0254) / ct) * strands) / 6) *
      (1 + extra / 100);
    answer =
      valid(n, ct, strands) &&
      ct >= 6 &&
      ct <= 40 &&
      strands <= 6 &&
      extra >= 0 &&
      extra <= 100
        ? `${m.toFixed(2)} meters · ${Math.ceil(m / 8)} skeins if all one color`
        : "Check count, strands and allowance.";
  } else if (s.includes("editor") || s.includes("cleaner"))
    fields = <Grid edit={s.includes("editor")} />;
  else if (s.includes("photo") || s.startsWith("pet")) {
    const pet = s.startsWith("pet");
    const ratio = pet ? "Face crop width" : "Photo width";
    fields = [
      field("Width in stitches", 100, 10, 160),
      field(ratio, pet ? 4 : 3),
      field("Image height", pet ? 5 : 2),
    ];
    const x = val(ratio, pet ? 4 : 3),
      y = val("Image height", pet ? 5 : 2),
      rows = Math.max(1, Math.round((y * w) / x));
    if (valid(w, x, y) && w >= 10 && w <= 160 && rows <= 240) {
      answer = `${w} × ${rows} grid · up to ${rows * w} stitches`;
      href = `/?w=${w}&ct=14${pet ? "&portrait=1" : ""}`;
    } else answer = "Choose a width of 10–160 and a crop up to 240 rows.";
  } else {
    const fabric = s.includes("fabric");
    fields = [
      field("Width in stitches", 100),
      field("Height in stitches", 75),
      field("Fabric count", 14, 6, 40),
      ...(fabric ? [field("Border in inches", 3, 0, 20)] : []),
    ];
    const size = (a: number, m = 1) => {
      const v = (a / ct + (fabric ? 2 * margin : 0)) * m;
      return (fabric ? Math.ceil(v * 100 - 1e-8) / 100 : v).toFixed(2);
    };
    answer =
      valid(w, h, ct) && ct >= 6 && ct <= 40 && margin >= 0 && margin <= 20
        ? `${fabric ? "Cut" : "Finished"} · ${size(w)} × ${size(h)} in · ${size(w, 2.54)} × ${size(h, 2.54)} cm`
        : "Check measurements and fabric count.";
  }
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main">
        <Container>
          <h1>{g.h1}</h1>
          <p>{g.description}</p>
          <section className="tutorial">
            <div className="setup">{fields}</div>
            <h2 aria-live="polite">{answer}</h2>
            <p>{g.tip}</p>
            <a className="ss-primary" href={href}>
              {href === "/my-patterns/"
                ? "Open My Patterns"
                : "Make a free pattern"}
            </a>
          </section>
          <GuideLinks />
        </Container>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
