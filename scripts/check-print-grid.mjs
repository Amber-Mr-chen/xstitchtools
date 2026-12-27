import { readFileSync } from "node:fs";

const fixturePath = new URL("../checks/fixtures/stitch-print-grid.json", import.meta.url);
const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
const { width, height, rows, pageWidth, pageHeight, palette } = fixture;

if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
  throw new Error("fixture dimensions must be positive integers");
}
if (!Array.isArray(rows) || !rows.length || !Array.isArray(palette) || palette.length < 3) {
  throw new Error("fixture must contain rows and a multi-color palette");
}

function expandRows() {
  const cells = [];
  for (const row of rows) {
    if (!Number.isInteger(row.repeat) || row.repeat < 1 || !Array.isArray(row.runs)) {
      throw new Error("invalid row run in fixture");
    }
    const expanded = [];
    for (const run of row.runs) {
      if (!Number.isInteger(run.id) || !Number.isInteger(run.count) || run.count < 1) {
        throw new Error("invalid cell run in fixture");
      }
      expanded.push(...Array(run.count).fill(run.id));
    }
    if (expanded.length !== width) throw new Error(`row width ${expanded.length} does not match ${width}`);
    for (let n = 0; n < row.repeat; n++) cells.push(...expanded);
  }
  if (cells.length !== width * height) throw new Error(`fixture height ${cells.length / width} does not match ${height}`);
  return cells;
}

function paginate() {
  const pages = [];
  for (let row = 0; row < height; row += pageHeight) {
    for (let col = 0; col < width; col += pageWidth) {
      const page = [];
      for (let y = row; y < Math.min(row + pageHeight, height); y++) {
        for (let x = col; x < Math.min(col + pageWidth, width); x++) page.push(y * width + x);
      }
      pages.push({ row, col, cells: page });
    }
  }
  return pages;
}

function verify(mode, cells, pages) {
  const seen = new Map();
  for (const page of pages) {
    for (const index of page.cells) {
      if (index < 0 || index >= cells.length) throw new Error(`${mode}: out-of-range cell ${index}`);
      seen.set(index, (seen.get(index) || 0) + 1);
    }
  }
  const missing = [];
  const duplicate = [];
  for (let index = 0; index < cells.length; index++) {
    if (!seen.has(index)) missing.push(index);
    if (seen.get(index) > 1) duplicate.push(index);
  }
  if (missing.length || duplicate.length) {
    throw new Error(`${mode}: missing=${missing.length} duplicate=${duplicate.length}`);
  }
  const colors = new Set(cells.filter((id) => id >= 0));
  if (colors.size < 3) throw new Error(`${mode}: fixture is not multi-color`);
  return { mode, pages: pages.length, cells: cells.length, colors: colors.size };
}

const cells = expandRows();
const pages = paginate();
const results = ["standard", "large", "high-contrast"].map((mode) => verify(mode, cells, pages));
console.log(JSON.stringify({ fixture: fixturePath.pathname, results }, null, 2));
