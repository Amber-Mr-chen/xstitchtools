import { type Chart, threads, stats, shadeGap } from "./chart";
import { purchaseSkeins } from "./inventory";
import { accents } from "./optimize";

// Evaluate the whole shopping list. Two individually cheap substitutions may
// compete for the same partial skein, so update quantities after each move.
export function stitchPlans(
  chart: Chart,
  stock: Record<string, number>,
  per: number,
) {
  const protectedCells = new Set([
    ...accents(chart),
    ...(chart.pins || []),
    ...(chart.done || []),
  ]);
  const { w, h, cells } = chart;
  const owned = (id: number) => stock[threads[id].code] || 0;
  const cost = (id: number, n: number) => purchaseSkeins(n * per, owned(id));
  const summarize = (c: Chart) => {
    const s = stats(c);
    const changes = new Map<string, number>();
    let changed = 0;
    c.cells.forEach((id, i) => {
      if (id === cells[i]) return;
      changed++;
      const key = `${threads[cells[i]].code} → ${threads[id].code}`;
      changes.set(key, (changes.get(key) || 0) + 1);
    });
    return {
      chart: c,
      changed,
      changes: [...changes].sort((a, b) => b[1] - a[1]),
      isolated: s.isolated,
      buy: s.ids.reduce((a, id) => a + cost(id, s.counts.get(id)!), 0),
    };
  };
  const current = summarize(chart);
  // Only join a neighboring run. Never remove fabric blanks or move a
  // purchase across an 8 m boundary just to tidy a single stitch.
  function tidy(input: Chart) {
    const out = input.cells.slice(),
      { counts } = stats(input);
    out.forEach((id, i) => {
      if (id < 0 || protectedCells.has(i)) return;
      const x = i % w,
        y = Math.floor(i / w),
        near = new Map<number, number>();
      for (let r = Math.max(0, y - 1); r <= Math.min(y + 1, h - 1); r++)
        for (
          let col = Math.max(0, x - 1);
          col <= Math.min(w - 1, x + 1);
          col++
        ) {
          const j = r * w + col;
          if (j === i) continue;
          const t = out[j];
          if (t === id) return;
          if (t >= 0) near.set(t, (near.get(t) || 0) + 1);
        }
      let winner = -1,
        best = Infinity;
      for (const [t, n] of near) {
        const qty = counts.get(t)!;
        const gap = shadeGap(cells[i], t);
        if (n < 2 || gap > 8 || cost(t, qty + 1) > cost(t, qty)) continue;
        const score = gap / (1 + n * 0.12);
        if (score < best) {
          best = score;
          winner = t;
        }
      }
      if (winner >= 0) {
        counts.set(id, counts.get(id)! - 1);
        counts.set(winner, counts.get(winner)! + 1);
        out[i] = winner;
      }
    });
    return { ...input, cells: out };
  }
  const easy = summarize(tidy(chart));
  // Consider unused stash colors too. Replace whole shades only, without
  // chaining substitutions, and keep the total edit area bounded.
  const { counts, ids } = stats(chart);
  const fixed = new Set([...protectedCells].map((i) => cells[i]));
  const candidates = new Set([
    ...ids,
    ...threads.flatMap((_, i) => (owned(i) > 0 ? [i] : [])),
  ]);
  const swaps = new Map<number, number>();
  let allowance = Math.floor(stats(chart).total * 0.12);
  const offers = ids
    .flatMap((a) => {
      const qty = counts.get(a)!;
      if (fixed.has(a) || !cost(a, qty)) return [];
      return [...candidates].flatMap((b) => {
        if (a === b) return [];
        const gap = shadeGap(a, b);
        if (gap > (qty <= 100 ? 12 : 5)) return [];
        return [{ a, b, qty, score: qty * (1 + gap * gap) }];
      });
    })
    .sort((a, b) => a.score - b.score);
  for (const { a, b, qty } of offers) {
    if (swaps.has(a) || swaps.has(b) || fixed.has(a) || qty > allowance)
      continue;
    const n = counts.get(b) || 0;
    if (cost(a, qty) + cost(b, n) <= cost(b, n + qty)) continue;
    counts.set(b, n + qty);
    fixed.add(b);
    swaps.set(a, b);
    allowance -= qty;
  }
  const saving = summarize(
    tidy({ ...chart, cells: cells.map((id) => swaps.get(id) ?? id) }),
  );
  const budget =
    saving.buy < easy.buy && saving.isolated <= current.isolated
      ? saving
      : easy;
  return { current, easy, budget, protectedCount: protectedCells.size };
}
