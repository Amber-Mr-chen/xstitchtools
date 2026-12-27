import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { stats, threads, type Chart } from "./chart";
import type { uiStringsFor } from "./ui-strings";

export type SymbolPdfMode = "standard" | "large" | "high-contrast";

export type SymbolPdfOptions = {
  mode?: SymbolPdfMode;
};

export async function symbolPdf(
  chart: Chart,
  count: number,
  s: ReturnType<typeof uiStringsFor>,
  options: SymbolPdfOptions = {},
) {
  const doc = await PDFDocument.create(),
    font = await doc.embedFont(StandardFonts.Helvetica),
    mono = await doc.embedFont(StandardFonts.CourierBold);
  const { w, h, cells } = chart,
    { ids, counts, total } = stats(chart);
  const symbols =
    "ABCDEFGHJKLMNPQRSTUVWXYZ23456789@#$%&*+?=<>{}[]/abcdefghijklmnopqrstuvwxyz";
  const mode = options.mode ?? "standard";
  const largeSymbols = mode === "large";
  const highContrast = mode === "high-contrast";
  const symbol = (id: number) => symbols[ids.indexOf(id)];
  if (ids.length > symbols.length) throw Error("palette");
  function sheet(title: string) {
    const page = doc.addPage([595, 842]);
    page.setFont(font);
    page.drawText("XStitchTools    /    " + title, { x: 40, y: 796, size: 15 });
    page.drawText(
      `${s.page} ${doc.getPageCount()}     ${w} x ${h}     ${total} ${s.stitches}`,
      { x: 40, y: 30, size: 10 },
    );
    return page;
  }
  for (let i = 0; i < Math.max(ids.length, 1); i += 28) {
    const page = sheet(s.key);
    page.drawText(
      `${s.size}: ${(w / count).toFixed(2)} x ${(h / count).toFixed(2)} in    (${count} ct)`,
      { x: 40, y: 764, size: 12 },
    );
    page.drawText(s.print, { x: 40, y: 743, size: 11 });
    ids.slice(i, i + 28).forEach((id, j) => {
      const y = 706 - j * 23,
        t = threads[id],
        [r, g, b] = t.rgb.map((v) => v / 255);
      page.drawRectangle({
        x: 40,
        y: y - 3,
        width: 26,
        height: 16,
        color: highContrast ? rgb(1, 1, 1) : rgb(r, g, b),
        borderWidth: 0.4,
        borderColor: rgb(0.35, 0.35, 0.35),
      });
      page.drawText(symbol(id), { x: 79, y, font: mono, size: largeSymbols ? 16 : 14, color: highContrast ? rgb(0, 0, 0) : undefined });
      page.drawText(`DMC ${t.code}     ${t.name}`, { x: 110, y, size: 11 });
      page.drawText(`${counts.get(id)} ${s.stitches}`, { x: 451, y, size: 11 });
    });
  }
  const across = Math.ceil(w / 40),
    down = Math.ceil(h / 50),
    firstPage = doc.getPageCount() + 1;
  for (let row = 0; row < h; row += 50)
    for (let col = 0; col < w; col += 40) {
      const nx = Math.min(40, w - col),
        ny = Math.min(50, h - row);
      const p = sheet(
        `${s.rows} ${row + 1}-${row + ny}     ${s.cols} ${col + 1}-${col + nx}`,
      );
      const pageNo = doc.getPageCount();
      for (let y = 0; y < down; y++)
        for (let x = 0; x < across; x++) {
          const num = firstPage + y * across + x,
            active = num === pageNo,
            X = 42 + x * 21,
            Y = 95 - y * 13;
          p.drawRectangle({
            x: X,
            y: Y,
            width: 20,
            height: 12,
            color: highContrast
              ? (active ? rgb(0, 0, 0) : rgb(1, 1, 1))
              : active ? rgb(0.1, 0.1, 0.1) : rgb(0.94, 0.94, 0.94),
            borderColor: rgb(0.35, 0.35, 0.35),
            borderWidth: 0.5,
          });
          p.drawText(String(num), {
            x: X + 5,
            y: Y + 3,
            size: 8,
            color: active ? rgb(1, 1, 1) : rgb(0, 0, 0),
          });
        }
      p.drawText(
        `Page map   /   ${across} across, ${down} down. Match adjoining edges without overlap.`,
        { x: 143, y: 91, size: 10 },
      );
      p.drawText(
        `Design center at column ${(w + 1) / 2}, row ${(h + 1) / 2}.`,
        { x: 143, y: 72, size: 10 },
      );
      const X = (x: number) => 50 + x * 12.5,
        Y = (y: number) => 745 - y * 12.5;
      for (let x = 0; x <= nx; x++) {
        p.drawLine({
          start: { x: X(x), y: Y(0) },
          end: { x: X(x), y: Y(ny) },
          thickness: x % 10 ? 0.3 : 1,
        });
        if (x % 10 === 0 && x < nx)
          p.drawText(String(col + x + 1), { x: X(x), y: 753, size: 9 });
      }
      for (let y = 0; y <= ny; y++) {
        p.drawLine({
          start: { x: X(0), y: Y(y) },
          end: { x: X(nx), y: Y(y) },
          thickness: y % 10 ? 0.3 : 1,
        });
        if (y === ny) break;
        if (y % 10 === 0)
          p.drawText(String(row + y + 1), { x: 25, y: Y(y) - 10, size: 9 });
        for (let x = 0; x < nx; x++) {
          const id = cells[(row + y) * w + col + x];
          if (id >= 0)
            p.drawText(symbol(id), {
              x: X(x) + 3,
              y: Y(y) - 9.7,
              font: mono,
              size: largeSymbols ? 14 : 11,
              color: highContrast ? rgb(0, 0, 0) : undefined,
            });
        }
      }
    }
  return new Blob([new Uint8Array(await doc.save())], {
    type: "application/pdf",
  });
}
