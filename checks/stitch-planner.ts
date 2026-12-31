// Run with npx tsx checks/stitch-planner.ts
import assert from "node:assert/strict";
import { threads, shadeGap, type Chart } from "../lib/chart";
import { stitchPlans } from "../lib/stitch-planner";
import { accents } from "../lib/optimize";
const near = threads.findIndex((_, i) => i > 0 && shadeGap(0, i) < 8);
assert(near > 0);
const far = threads.findIndex((_,i)=>shadeGap(0,i)>25);
const stock = { [threads[near].code]: 1, [threads[far].code]: 60 };
const sample: Chart = { w: 10, h: 10, cells: Array(100).fill(far) };
sample.cells[0] = sample.cells[1] = 0;
assert.equal(stitchPlans(sample, stock, 0.5).budget.buy, 0);
assert.equal(stitchPlans(sample, stock, 0.51).budget.buy, 1);
for (const lock of ["done", "pins"])
  assert.equal(
    stitchPlans({ ...sample, [lock]: [1] }, stock, 0.5).budget.buy,
    1,
  );
let seed = 71;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let r = 0; r < 150; r++) {
  const c: Chart = {
    w: 24,
    h: 20,
    cells: Array.from({ length: 480 }, () => Math.floor(random() * 16) - 1),
    pins: [5, 42],
    done: [7, 43],
  };
  const copy = structuredClone(c);
  const { current, easy, budget } = stitchPlans(c, stock, 0.03);
  assert.deepEqual(c, copy);
  for (const option of [easy, budget]) {
    assert(option.isolated <= current.isolated && option.buy <= current.buy);
    for (const i of [...c.pins!, ...c.done!, ...accents(c)])
      assert.equal(c.cells[i], option.chart.cells[i]);
    option.chart.cells.forEach((id, i) => {
      if (c.cells[i] < 0) assert.equal(id, -1);
      else assert(id >= 0 && shadeGap(id, c.cells[i]) <= 12);
    });
  }
}
console.log("Stock thresholds, locks and 150 seeded charts passed");
