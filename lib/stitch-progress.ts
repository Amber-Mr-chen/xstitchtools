import type { Chart } from "./chart";

/** A chart cell is stitchable only when it contains a non-negative thread id. */
export function effectiveCellIndices(chart: Pick<Chart, "cells">): number[] {
  return chart.cells.reduce<number[]>((indices, cell, index) => {
    if (cell >= 0) indices.push(index);
    return indices;
  }, []);
}

export type StitchProgress = {
  hasRecord: boolean;
  completed: number;
  total: number;
  remaining: number;
  percent: number;
};

/**
 * Calculate actual progress from marked cell coordinates. An empty `done` array
 * is still a real record and therefore means zero completed cells, not an
 * estimate. Invalid or blank coordinates are ignored without changing the
 * source chart.
 */
export function stitchProgress(chart: Pick<Chart, "cells" | "done">): StitchProgress {
  const valid = new Set(effectiveCellIndices(chart));
  const hasRecord = chart.done !== undefined;
  const completed = hasRecord
    ? new Set(chart.done).size === 0
      ? 0
      : Array.from(new Set(chart.done)).filter((index) => valid.has(index)).length
    : 0;
  const total = valid.size;
  return {
    hasRecord,
    completed,
    total,
    remaining: Math.max(0, total - completed),
    percent: total ? Math.round((completed / total) * 100) : 0,
  };
}

export type ColorProgress = StitchProgress & { color: number };

/** Progress for one thread id, excluding blank and transparent cells. */
export function colorProgress(
  chart: Pick<Chart, "cells" | "done">,
  color: number,
): ColorProgress {
  const indices = chart.cells.reduce<number[]>((result, cell, index) => {
    if (cell === color) result.push(index);
    return result;
  }, []);
  const valid = new Set(indices);
  const hasRecord = chart.done !== undefined;
  const completed = hasRecord
    ? Array.from(new Set(chart.done)).filter((index) => valid.has(index)).length
    : 0;
  const total = indices.length;
  return {
    color,
    hasRecord,
    completed,
    total,
    remaining: Math.max(0, total - completed),
    percent: total ? Math.round((completed / total) * 100) : 0,
  };
}

/** Return the first palette color with an unfinished effective cell. */
export function nextUnfinishedColor(
  chart: Pick<Chart, "cells" | "done">,
  colors?: readonly number[],
): number | null {
  const ids = colors ?? Array.from(new Set(chart.cells.filter((cell) => cell >= 0)));
  for (const color of ids) {
    if (colorProgress(chart, color).remaining > 0) return color;
  }
  return null;
}

/** Keep old saves usable while making the presence of a zero-length record explicit. */
export function normalizeDone(chart: Chart): Chart {
  if (chart.done === undefined) return chart;
  const valid = new Set(effectiveCellIndices(chart));
  return { ...chart, done: Array.from(new Set(chart.done)).filter((index) => valid.has(index)) };
}
