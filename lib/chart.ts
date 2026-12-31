// Approximate RGB reference: craft-color-codes, CC-BY-4.0. See About for attribution.
import ref from "./dmc.json";
export const threads = ref
  .slice()
  .sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true }));
export type Chart = {
  design?: import("./designs").Design;
  w: number;
  h: number;
  cells: number[];
  done?: number[];
  pins?: number[];
  activity?: Record<string, number>;
  zoom?: number;
  focus?: number;
};
export function dayKey(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() - offset);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join("-");
}
export function trimAlpha(image: HTMLImageElement, alpha: number) {
  const c = document.createElement("canvas");
  const ratio = Math.min(
    1,
    1600 / Math.max(image.naturalWidth, image.naturalHeight),
  );
  const w = (c.width = Math.max(1, Math.round(image.naturalWidth * ratio))),
    h = (c.height = Math.max(1, Math.round(image.naturalHeight * ratio)));
  const ctx = c.getContext("2d")!;
  ctx.drawImage(image, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  let left = w,
    right = w,
    top = h,
    bottom = h;
  for (let i = 0; i < w * h; i++)
    if (pixels[4 * i + 3] > alpha) {
      const x = i % w,
        y = Math.floor(i / w);
      left = Math.min(left, x);
      right = Math.min(right, w - x - 1);
      top = Math.min(top, y);
      bottom = Math.min(bottom, h - y - 1);
    }
  const pct = (v: number, n: number) => Math.min(49, Math.floor((100 * v) / n));
  return left === w
    ? { ...defaults, alpha }
    : {
        left: pct(left, w),
        right: pct(right, w),
        top: pct(top, h),
        bottom: pct(bottom, h),
        alpha,
      };
}
export const defaults = { left: 0, right: 0, top: 0, bottom: 0, alpha: 8 };
export function rows(
  width: number,
  height: number,
  w: number,
  c: typeof defaults,
) {
  return Math.max(
    1,
    Math.round(
      (w * height * (100 - c.top - c.bottom)) /
        (width * (100 - c.left - c.right)),
    ),
  );
}
export function reduceSingles(
  chart: Chart,
  min: number,
  protectedCells = new Set<number>(),
) {
  const { cells, w, h } = chart,
    done = new Set(chart.done),
    changed: number[] = [];
  const result = cells.map((id, i) => {
    if (id < 0 || done.has(i) || protectedCells.has(i)) return id;
    const votes = new Map<number, number>();
    for (
      let y = Math.max(0, Math.floor(i / w) - 1);
      y <= Math.min(h - 1, Math.floor(i / w) + 1);
      y++
    )
      for (
        let x = Math.max(0, (i % w) - 1);
        x <= Math.min(w - 1, (i % w) + 1);
        x++
      ) {
        const j = y * w + x;
        if (i === j) continue;
        const v = cells[j];
        if (v === id) return id;
        if (v >= 0) votes.set(v, (votes.get(v) || 0) + 1);
      }
    for (const [v, n] of votes)
      if (n >= min) {
        changed.push(i);
        return v;
      }
    return id;
  });
  return { chart: { ...chart, cells: result }, changed };
}
export function stats({ cells, w, h }: Chart) {
  const counts = new Map<number, number>();
  let total = 0,
    isolated = 0;
  cells.forEach((v, i) => {
    if (v < 0) return;
    total++;
    counts.set(v, (counts.get(v) || 0) + 1);
    const x = i % w,
      y = Math.floor(i / w);
    for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++)
      for (let k = Math.max(0, x - 1); k <= Math.min(w - 1, x + 1); k++)
        if (j * w + k !== i && cells[j * w + k] === v) return;
    isolated++;
  });
  return {
    total,
    isolated,
    ids: Array.from(counts.keys()).sort((a, b) => a - b),
    counts,
  };
}
// Weighted farthest-point seeding, then discrete Lloyd iterations on the thread catalogue.
function linear(n: number) {
  const a = n / 255;
  return a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4;
}
function lab(rgb: number[]) {
  const [r, g, b] = rgb.map(linear),
    l = Math.cbrt(0.412221 * r + 0.536333 * g + 0.051446 * b),
    m = Math.cbrt(0.211903 * r + 0.6807 * g + 0.107397 * b),
    s = Math.cbrt(0.088302 * r + 0.281719 * g + 0.629979 * b);
  return [
    0.210454 * l + 0.793618 * m - 0.004072 * s,
    1.977998 * l - 2.428592 * m + 0.450594 * s,
    0.025904 * l + 0.782772 * m - 0.808676 * s,
  ];
}
const palette = threads.map((t) => lab(t.rgb));
const distance = (a: number[], b: number[]) =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const all = palette.map((_, i) => i);
export function shadeGap(a: number, b: number) {
  return Math.sqrt(distance(palette[a], palette[b])) * 100;
}
function nearest(c: number[], ids = all) {
  let min = Infinity,
    id = -1;
  for (const i of ids) {
    const d = distance(c, palette[i]);
    if (d < min) {
      min = d;
      id = i;
    }
  }
  return id;
}
export function closestThread(id: number, ids: number[]) {
  return nearest(palette[id], ids);
}
import { samplePhoto } from "./resample";
export function compare(
  image: HTMLImageElement,
  w: number,
  limits: number[],
  maxHeight: number,
  c = defaults,
  crisp = false,
  stock: number[] = [],
  importance?: (x: number, y: number) => number,
) {
  const a = image.naturalWidth,
    b = image.naturalHeight,
    h = rows(a, b, w, c);
  if (h > maxHeight) throw Error("height");
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  if (crisp)
    ctx.drawImage(
      image,
      (a * c.left) / 100,
      (b * c.top) / 100,
      (a * (100 - c.left - c.right)) / 100,
      (b * (100 - c.top - c.bottom)) / 100,
      0,
      0,
      w,
      h,
    );
  const data = crisp
    ? ctx.getImageData(0, 0, w, h).data
    : samplePhoto(image, w, h, c);
  const pixels = Array.from({ length: w * h }, (_, i) =>
    data[i * 4 + 3] <= c.alpha
      ? null
      : lab([data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]),
  );
  const weights = new Map<number, number>();
  const priority = importance
    ? pixels.map((_, i) =>
        importance(((i % w) + 0.5) / w, (Math.floor(i / w) + 0.5) / h),
      )
    : undefined;
  for (const [i, p] of pixels.entries())
    if (p) {
      const id = nearest(p);
      weights.set(id, (weights.get(id) || 0) + (priority?.[i] ?? 1));
    }
  if (!weights.size) throw Error("empty");
  return limits.map((limit, index) => {
    const choices = index === 1 && stock.length ? stock : all;
    let ids: number[] = [];
    const remaining = new Map(weights);
    if (choices !== all) {
      remaining.clear();
      for (const [i, p] of pixels.entries())
        if (p) {
          const id = nearest(p, choices);
          remaining.set(id, (remaining.get(id) || 0) + (priority?.[i] ?? 1));
        }
    }
    while (ids.length < limit && remaining.size) {
      let best = -1,
        score = -1;
      for (const [i, n] of remaining) {
        const value = ids.length
          ? distance(palette[i], palette[nearest(palette[i], ids)]) *
            Math.sqrt(n)
          : n;
        if (value > score) {
          best = i;
          score = value;
        }
      }
      remaining.delete(best);
      ids.push(best);
    }
    for (let round = 0; round < 6; round++) {
      const sums = new Map<number, number[]>();
      for (const [i, p] of pixels.entries())
        if (p) {
          const k = nearest(p, ids),
            sum = sums.get(k) || [0, 0, 0, 0];
          const factor = priority?.[i] ?? 1;
          for (let j = 0; j < 3; j++) sum[j] += p[j] * factor;
          sum[3] += factor;
          sums.set(k, sum);
        }
      const next = Array.from(
        new Set(
          Array.from(sums.values(), (s) =>
            nearest(
              s.slice(0, 3).map((n) => n / s[3]),
              choices,
            ),
          ),
        ),
      );
      if (next.join() === ids.join()) break;
      ids = next;
    }
    return { w, h, cells: pixels.map((p) => (p ? nearest(p, ids) : -1)) };
  });
}
export function drawChart(
  canvas: HTMLCanvasElement,
  chart: Chart,
  edit = false,
) {
  const { w, h, cells } = chart,
    unit = edit
      ? 18
      : Math.max(2, Math.min(22, Math.floor(1800 / Math.max(w, h))));
  canvas.width = w * unit;
  canvas.height = h * unit;
  const c = canvas.getContext("2d")!;
  c.lineCap = "round";
  c.lineWidth = unit * 0.42;
  cells.forEach((id, i) => {
    if (id < 0) return;
    const x = (i % w) * unit,
      y = Math.floor(i / w) * unit;
    c.fillStyle = c.strokeStyle = threads[id].hex;
    c.globalAlpha = edit || unit < 5 ? 1 : 0.75;
    c.fillRect(x, y, unit, unit);
    c.globalAlpha = 1;
    if (unit >= 5) {
      const a = 0.2 * unit,
        b = 0.8 * unit;
      c.beginPath();
      c.moveTo(x + a, y + a);
      c.lineTo(x + b, y + b);
      c.moveTo(x + b, y + a);
      c.lineTo(x + a, y + b);
      c.stroke();
    }
  });
  if (edit) {
    c.strokeStyle = "#202e39";
    for (let k = 0; k <= Math.max(w, h); k++) {
      c.lineWidth = k % 10 ? 0.45 : 1.8;
      c.beginPath();
      c.moveTo(0, k * unit);
      c.lineTo(w * unit, k * unit);
      c.moveTo(k * unit, 0);
      c.lineTo(k * unit, h * unit);
      c.stroke();
    }
  }
}

export function matchThread(rgb: number[]) {
  return threads[nearest(lab(rgb))];
}
