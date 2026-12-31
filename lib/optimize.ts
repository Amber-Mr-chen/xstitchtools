import { type Chart, shadeGap, stats, threads } from "./chart";
import { purchaseSkeins } from "./inventory";
export const metersPerStitch = (count: number, strands = 2, extra = 20) =>
  ((((2 * Math.SQRT2 + 2) * 0.0254) / count) * strands * (1 + extra / 100)) / 6;
// Small, high-contrast light or dark islands, including catchlights and pupils.
export function accents({ w, h, cells }: Chart) {
  const keep = new Set<number>();
  const light = threads.map(
    (t) => t.rgb[0] * 0.213 + t.rgb[1] * 0.715 + t.rgb[2] * 0.072,
  );
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x,
        v = light[cells[p]];
      if (v == null) continue;
      let darker = 0,
        lighter = 0;
      for (const j of [-w - 1, -w, 1 - w, -1, 1, w - 1, w, w + 1]) {
        const diff = v - light[cells[p + j]];
        if (diff > 40) darker++;
        if (diff < -40) lighter++;
      }
      if (darker >= 6 || lighter >= 6) keep.add(p);
    }
  return keep;
}
// Only remove pixels connected to the selected border shade, never interior islands.
export function background(
  c: Chart,
  start: number,
  tolerance: number,
  keep: Set<number>,
) {
  const { w, h, cells } = c,
    seed = cells[start],
    next = cells.slice(),
    queue = [start];
  if (seed == null || seed < 0) return c;
  while (queue.length) {
    const i = queue.pop()!;
    if (next[i] < 0 || keep.has(i) || shadeGap(seed, next[i]) > tolerance)
      continue;
    next[i] = -1;
    if (i % w > 0) queue.push(i - 1);
    if (i % w < w - 1) queue.push(i + 1);
    if (i >= w) queue.push(i - w);
    if (i < w * (h - 1)) queue.push(i + w);
  }
  return { ...c, cells: next };
}
export function economize(
  chart: Chart,
  keep: Set<number>,
  meters: Record<string, number>,
  per: number,
  budget: number,
  gap: number,
  limit: number,
) {
  const { counts, ids } = stats(chart);
  const map = new Map(ids.map((id) => [id, id]));
  const fixed = new Set(Array.from(keep, (i) => chart.cells[i]));
  const qty = (i: number) => counts.get(i) || 0;
  const cost = (id: number, n = qty(id)) =>
    purchaseSkeins(n * per, meters[threads[id].code] || 0);
  const before = ids.reduce((sum, id) => sum + cost(id), 0);
  let buy = before;
  const changes: string[] = [];
  while (counts.size > 1 && buy > budget) {
    let best: { a: number; b: number; score: number; save: number } | undefined;
    for (const a of counts.keys()) {
      if (fixed.has(a) || qty(a) > limit) continue;
      for (const b of counts.keys()) {
        if (a === b || shadeGap(a, b) > gap) continue;
        const save = cost(a) + cost(b) - cost(b, qty(a) + qty(b));
        if (save <= 0) continue;
        // Check original shades too, so a sequence of merges cannot drift past the limit.
        if (
          [...map].some(([id, target]) => target === a && shadeGap(id, b) > gap)
        )
          continue;
        const score = (qty(a) * (1 + shadeGap(a, b) ** 2)) / save;
        if (!best || score < best.score) best = { a, b, score, save };
      }
    }
    if (!best) break;
    const { a, b, save } = best;
    buy -= save;
    counts.set(b, qty(a) + qty(b));
    counts.delete(a);
    for (const [id, target] of map) if (target === a) map.set(id, b);
  }
  for (const [a, b] of map)
    if (a !== b) changes.push(`${threads[a].code} → ${threads[b].code}`);
  return {
    before,
    buy,
    changes,
    chart: { ...chart, cells: chart.cells.map((id) => map.get(id) ?? id) },
  };
}
