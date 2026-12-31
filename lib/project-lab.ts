import { type Chart, stats, threads, compare, defaults, rows } from "./chart";
import { metersPerStitch } from "./optimize";
import { purchaseSkeins } from "./inventory";
import { stitchPlans } from "./stitch-planner";
export type Materials = {
  meters: Record<string, number>;
  count: number;
  strands: number;
  extra: number;
};
export function report(c: Chart, m: Materials) {
  const s = stats(c),
    per = metersPerStitch(m.count, m.strands, m.extra);
  const lines = s.ids.map((id) => {
    const code = threads[id].code,
      n = s.counts.get(id)!,
      stock = m.meters[code] || 0;
    return {
      code,
      n,
      stock,
      needed: n * per,
      buy: purchaseSkeins(n * per, stock),
    };
  });
  let busiest = 0,
    where = "";
  for (let y = 0; y < c.h; y += 10)
    for (let x = 0; x < c.w; x += 10) {
      const set = new Set<number>();
      for (let r = y; r < Math.min(c.h, y + 10); r++)
        for (let col = x; col < Math.min(c.w, x + 10); col++) {
          const id = c.cells[r * c.w + col];
          if (id >= 0) set.add(id);
        }
      if (set.size > busiest) {
        busiest = set.size;
        where = `row ${y + 1}, column ${x + 1}`;
      }
    }
  return {
    ...s,
    lines,
    buy: lines.reduce((t, l) => t + l.buy, 0),
    rare: lines.filter((l) => l.n <= 10),
    busiest,
    where,
  };
}
export function chartCSV(c: Chart) {
  return Array.from({ length: c.h }, (_, y) =>
    c.cells
      .slice(y * c.w, (y + 1) * c.w)
      .map((id) => (id < 0 ? "." : threads[id].code))
      .join(","),
  ).join("\n");
}
export function parseGrid(text: string): Chart {
  const codes = new Map(threads.map((t, i) => [t.code.toUpperCase(), i]));
  const grid = text
    .replace(/^\uFEFF/, "")
    .trimEnd()
    .split(/\r?\n/)
    .map((row) => row.split(","));
  const w = grid[0].length,
    h = grid.length;
  if (!w || w > 160 || h > 240 || grid.some((row) => row.length !== w))
    throw Error("Use equal row lengths, up to 160 columns and 240 rows.");
  const cells = grid.flatMap((row, y) =>
    row.map((raw, x) => {
      const s = raw.trim().toUpperCase();
      if (!s || s === ".") return -1;
      const id = codes.get(s);
      if (id == null)
        throw Error(`Unknown DMC at row ${y + 1}, column ${x + 1}.`);
      return id;
    }),
  );
  const c = { w, h, cells };
  const info = stats(c);
  if (!info.total || info.ids.length > 48) throw Error("Use 1–48 DMC shades.");
  return c;
}
export function personalize(
  c: Chart,
  text: string,
  id: number,
  border: boolean,
) {
  const caption = text.trim();
  if (!caption && !border) return c;
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 20;
  const ctx = canvas.getContext("2d")!;
  ctx.font = "bold 14px Arial, sans-serif";
  ctx.textBaseline = "top";
  ctx.textAlign = "center";
  const pad = border ? 4 : 1,
    w = Math.max(c.w, Math.ceil(ctx.measureText(caption).width) + 2) + pad * 2,
    h = c.h + pad * 2 + (caption ? 21 : 0);
  if (w > 160 || h > 240)
    throw Error(
      "Shorten the message or start with a smaller chart. The finished chart must fit 160 × 240.",
    );
  ctx.fillText(caption, w / 2, 1);
  const data = ctx.getImageData(0, 0, w, 20).data;
  const cells = Array(w * h).fill(-1);
  const move = (i: number) =>
    (Math.floor(i / c.w) + pad) * w + (i % c.w) + Math.floor((w - c.w) / 2);
  c.cells.forEach((v, i) => (cells[move(i)] = v));
  if (caption)
    for (let i = 0; i < w * 20; i++)
      if (data[i * 4 + 3] > 100) cells[(pad + c.h + 1) * w + i] = id;
  if (border)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (Math.min(x, y, w - x - 1, h - y - 1) === 1) cells[y * w + x] = id;
  return {
    ...c,
    cells,
    w,
    h,
    done: c.done?.map(move),
    pins: c.pins?.map(move),
    focus: undefined,
  };
}
export async function decodePhoto(url: string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  if (img.naturalHeight * img.naturalWidth > 40000000)
    throw Error("Image exceeds 40 megapixels.");
  return img;
}
export type Focus = { x: number; y: number; radius: number };
// Manual focus avoids guessing faces. Smooth similar tones while preserving
// strong edges, or sharpen local luminance for eyes and fur.
export async function prepare(
  img: HTMLImageElement,
  crop: typeof defaults,
  mode: string,
  f: Focus,
) {
  const cw = (img.naturalWidth * (100 - crop.left - crop.right)) / 100,
    ch = (img.naturalHeight * (100 - crop.top - crop.bottom)) / 100;
  const canvas = document.createElement("canvas"),
    w = (canvas.width = 640),
    h = (canvas.height = Math.round((ch / cw) * w));
  if (h > 2400 || h < 2) throw Error("Crop to a less extreme aspect ratio.");
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(
    img,
    (img.naturalWidth * crop.left) / 100,
    (img.naturalHeight * crop.top) / 100,
    cw,
    ch,
    0,
    0,
    w,
    h,
  );
  const data = ctx.getImageData(0, 0, w, h),
    p = data.data;
  if (mode !== "Photo") {
    const raw = p.slice();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const d =
          Math.hypot(x - f.x * w, y - f.y * h) / (f.radius * Math.min(w, h));
        if (d >= 1) continue;
        const i = (y * w + x) * 4;
        if (raw[i + 3] <= crop.alpha) continue;
        const sums = [0, 0, 0];
        let n = 0;
        for (let dy = -6; dy <= 6; dy += 3)
          for (let dx = -6; dx <= 6; dx += 3) {
            if (y + dy < 0 || y + dy >= h || x + dx < 0 || x + dx >= w)
              continue;
            const j = i + 4 * (dy * w + dx);
            if (raw[j + 3] <= crop.alpha) continue;
            if (
              mode === "Portrait" &&
              Math.abs(raw[j] - raw[i]) +
                Math.abs(raw[j + 1] - raw[i + 1]) +
                Math.abs(raw[j + 2] - raw[i + 2]) >
                110
            )
              continue;
            for (let k = 0; k < 3; k++) sums[k] += raw[j + k];
            n++;
          }
        const amount = Math.min(1, (1 - d) * 4);
        for (let k = 0; k < 3; k++)
          p[i + k] +=
            amount *
            (mode === "Portrait" ? 0.82 : -0.85) *
            (sums[k] / n - raw[i + k]);
      }
  }
  ctx.putImageData(data, 0, 0);
  return { photo: await decodePhoto(canvas.toDataURL()), p, w, h };
}
export type Request = {
  maxWidth: number;
  maxColors: number;
  budget: number | null;
  price: number;
  mode: string;
  focus: Focus;
  hours: number | null;
  speed: number;
};
export async function recommend(
  img: HTMLImageElement,
  crop: typeof defaults,
  m: Materials,
  req: Request,
  cancel: () => boolean,
) {
  const { photo, p, w, h } = await prepare(img, crop, req.mode, req.focus);
  const max = Math.min(160, req.maxWidth, Math.floor((w * 240) / h));
  if (max < 10) throw Error("Allow more width or crop the photo.");
  const results: {
    c: Chart;
    r: ReturnType<typeof report>;
    cost: number;
    time: number;
    over: number;
    score: number;
  }[] = [];
  const widths = new Set(
    [0.55, 0.78, 1].map((f) => Math.max(10, Math.floor(max * f))),
  );
  if (req.hours !== null) {
    let fit = Math.min(
      max,
      Math.floor(Math.sqrt((req.hours * req.speed * w) / h)),
    );
    while (fit > 10 && fit * Math.round((fit * h) / w) > req.hours * req.speed)
      fit--;
    widths.add(Math.max(10, fit));
  }
  const owned = threads.flatMap((t, i) => (m.meters[t.code] > 0 ? [i] : []));
  for (const width of widths) {
    await new Promise((r) => setTimeout(r, 15));
    if (cancel()) return [];
    const limits = [
      ...new Set(
        [
          6,
          12,
          24,
          req.maxColors,
          ...(req.budget === null
            ? []
            : [Math.max(2, Math.floor(req.budget / req.price + 1e-8))]),
        ].map((x) => Math.min(x, req.maxColors)),
      ),
    ];
    let charts: Chart[];
    try {
      charts = compare(photo, width, limits, 240, cropForPhoto(crop.alpha));
      if (owned.length && req.budget !== null) {
        const stash = compare(
          photo,
          width,
          [2, req.maxColors],
          240,
          cropForPhoto(crop.alpha),
          false,
          owned,
        );
        if (stats(stash[1]).ids.length > 1) charts.push(stash[1]);
      }
    } catch (e) {
      if (e instanceof Error && e.message === "empty") continue;
      throw e;
    }
    for (const chart of charts) {
      const plans = stitchPlans(
        chart,
        m.meters,
        metersPerStitch(m.count, m.strands, m.extra),
      );
      for (const option of new Set([plans.current, plans.easy, plans.budget])) {
        const c = option.chart,
          r = report(c, m);
        const cost = Math.round(r.buy * req.price * 100) / 100,
          time = r.total / req.speed;
        let error = 0,
          n = 0;
        for (let y = 0; y < h; y += 4)
          for (let x = 0; x < w; x += 4) {
            const i = (y * w + x) * 4,
              id =
                c.cells[
                  Math.floor((y * c.h) / h) * c.w + Math.floor((x * c.w) / w)
                ];
            if (p[i + 3] <= crop.alpha && id < 0) continue;
            const weight =
              req.mode !== "Photo" &&
              Math.hypot(x - req.focus.x * w, y - req.focus.y * h) <
                req.focus.radius * Math.min(w, h)
                ? 3
                : 1;
            n += weight;
            error +=
              weight *
              (id < 0 || p[i + 3] <= crop.alpha
                ? 255
                : threads[id].rgb.reduce(
                    (a, v, k) => a + Math.abs(v - p[i + k]),
                    0,
                  ) / 3);
          }
        const over =
          Math.max(0, cost - (req.budget ?? Infinity)) / req.price +
          Math.max(0, time - (req.hours ?? Infinity));
        results.push({
          c,
          r,
          cost,
          time,
          over,
          score:
            error / Math.max(1, n) +
            (r.isolated / r.total) * 40 +
            r.total / 10000 +
            r.buy * 0.09,
        });
      }
    }
  }
  return results.sort((a, b) => a.over - b.over || a.score - b.score);
}
const cropForPhoto = (alpha: number) => ({ ...defaults, alpha });
export function batchChart(
  img: HTMLImageElement,
  width: number,
  colors: number,
) {
  if (rows(img.naturalWidth, img.naturalHeight, width, defaults) > 240)
    throw Error("Too tall. Reduce the width.");
  return compare(img, width, [colors], 240)[0];
}
