import { type Chart, threads, stats } from "./chart";
// Open Cross Stitch v1. Full stitches use zero-based coordinates, palette 0 is fabric.
export function oxs(c: Chart, count: number, strands: number) {
  const { ids } = stats(c),
    marked = new Set(c.done);
  const palette = ids.map(
    (id, i) =>
      `<palette_item index="${i + 1}" number="DMC ${threads[id].code}" color="${threads[id].hex.slice(1)}" strands="${strands}" symbol="${i + 1}"/>`,
  );
  const stitches = c.cells.flatMap((id, i) =>
    id < 0
      ? []
      : [
          `<stitch x="${i % c.w}" y="${Math.floor(i / c.w)}" palindex="${ids.indexOf(id) + 1}"${marked.has(i) ? ' marked="true"' : ""}/>`,
        ],
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<chart><properties oxsversion="1.0" software="XStitchTools" chartwidth="${c.w}" chartheight="${c.h}" palettecount="${ids.length}" stitchesperinch="${count}"/>\n<palette><palette_item index="0" number="cloth" color="FFFFFF"/>\n${palette.join("\n")}\n</palette><fullstitches>\n${stitches.join("\n")}\n</fullstitches></chart>`;
}
function integer(el: Element, key: string, max: number) {
  const v = el.getAttribute(key);
  if (!v || !/^\d+$/.test(v) || +v > max)
    throw Error(`Invalid OXS ${key}. Check dimensions and stitch coordinates.`);
  return +v;
}
export function parseOxs(
  text: string,
): Chart & { fabric?: number; strandCount?: number } {
  if (/<!DOCTYPE|<!ENTITY/i.test(text))
    throw Error("Use plain OXS XML without a document type.");
  const doc = new DOMParser().parseFromString(text, "application/xml");
  const root = doc.documentElement;
  const props = root.querySelector(":scope > properties");
  const full = root.querySelector(":scope > fullstitches");
  if (
    root.localName !== "chart" ||
    !props ||
    !full ||
    doc.querySelector("parsererror") ||
    root.querySelectorAll("fullstitches").length !== 1
  )
    throw Error("Expected one complete OXS chart.");
  for (const section of Array.from(root.children))
    if (
      !["properties", "palette", "fullstitches", "comments"].includes(
        section.localName,
      ) &&
      section.childElementCount
    )
      throw Error(
        `Unsupported OXS section ${section.localName}. Use a full-cross chart without extra stitch types.`,
      );
  const w = integer(props, "chartwidth", 160),
    h = integer(props, "chartheight", 240);
  if (!w || !h) throw Error("Empty chart dimensions.");
  const ids = new Map<number, number>();
  const strands = new Set<number>();
  for (const el of Array.from(
    root.querySelectorAll("palette > palette_item"),
  )) {
    const key = integer(el, "index", 65535);
    if (!key) continue;
    const number = (el.getAttribute("number") || "")
      .trim()
      .replace(/^DMC[ :_-]*/i, "")
      .toUpperCase();
    const id = threads.findIndex((t) => t.code.toUpperCase() === number);
    if (
      id < 0 ||
      ids.has(key) ||
      el.childElementCount ||
      !["nil", "none", ""].includes(
        (el.getAttribute("blendcolor") || "").toLowerCase(),
      )
    )
      throw Error(
        `Check palette entry ${key}. Only single DMC colors are supported.`,
      );
    ids.set(key, id);
    const amount = Number(el.getAttribute("strands"));
    if (Number.isInteger(amount) && amount > 0 && amount <= 6)
      strands.add(amount);
  }
  const cells: number[] = Array(w * h).fill(-1),
    done: number[] = [];
  for (const el of Array.from(full.children)) {
    if (el.localName !== "stitch")
      throw Error("Only full crosses are supported.");
    const pos = integer(el, "x", w - 1) + w * integer(el, "y", h - 1),
      index = integer(el, "palindex", 65535);
    if (!index) continue;
    const id = ids.get(index);
    if (id == null || cells[pos] !== -1)
      throw Error("Missing palette entry or overlapping OXS stitches.");
    cells[pos] = id;
    if (["1", "true"].includes((el.getAttribute("marked") || "").toLowerCase()))
      done.push(pos);
  }
  const c = { w, h, cells, done };
  const n = stats(c).ids.length;
  if (!n || n > 48) throw Error("Use 1–48 DMC shades.");
  const ct = Number(props.getAttribute("stitchesperinch"));
  return {
    ...c,
    fabric: Number.isInteger(ct) && ct >= 6 && ct <= 40 ? ct : undefined,
    strandCount: strands.size === 1 ? [...strands][0] : undefined,
  };
}
