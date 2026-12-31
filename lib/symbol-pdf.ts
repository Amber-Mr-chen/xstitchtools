import { PDFDocument, StandardFonts, rgb, translate } from "pdf-lib";
import { stats, threads, type Chart } from "./chart";
import { designs, sourceLink, licenseLink } from "./designs";
import type { uiStringsFor } from "./ui-strings";

export type SymbolPdfMode = "standard" | "large" | "high-contrast";

export type SymbolPdfOptions = {
  mode?: SymbolPdfMode;
  letter?: boolean;
  color?: boolean;
  layout?: "tiles" | "overlap" | "single";
  legend?: boolean;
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
    const page = doc.addPage(options.letter ? [612, 792] : [595, 842]);

    page.setFont(font);
    page.drawText("XStitchTools    /    " + title, {
      x: 40,
      y: options.letter ? 751 : 796,
      size: 15,
    });
    page.drawText(
      `${s.page} ${doc.getPageCount()}     ${w} x ${h}     ${total} ${s.stitches}`,
      { x: 40, y: 30, size: 10 },
    );
    page.drawLine({
      start: { x: 454, y: 37 },
      end: { x: 526, y: 37 },
      thickness: 1,
    });
    page.drawText("1 inch at 100%", { x: 455, y: 24, size: 9 });
    if (chart.design && doc.getPageCount() === 1) {
      const id = chart.design;
      page.drawText(`Adapted from a photograph by ${designs[id].author}`, {
        x: 315,
        y: options.letter ? 766 : 811,
        size: 8,
      });
      page.drawText(licenseLink(id), {
        x: 315,
        y: options.letter ? 755 : 800,
        size: 8,
      });
      page.drawText(sourceLink(id), {
        x: 315,
        y: options.letter ? 744 : 789,
        size: 6.5,
      });
    }
    if (options.letter && title === s.key)
      page.pushOperators(translate(0, -45));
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
      page.drawText(symbol(id), {
        x: 79,
        y,
        font: mono,
        size: largeSymbols ? 16 : 14,
        color: highContrast ? rgb(0, 0, 0) : undefined,
      });
      page.drawText(`DMC ${t.code}     ${t.name}`, { x: 110, y, size: 11 });
      page.drawText(`${counts.get(id)} ${s.stitches}`, { x: 451, y, size: 11 });
    });
  }
  const single = options.layout === "single",
    overlap = options.layout === "overlap" ? 2 : 0;
  const space = (options.letter ? 580 : 630) - (options.legend ? 95 : 0);
  const step = single
    ? Math.min(500 / w, space / h, 16)
    : largeSymbols
      ? 16
      : 12.5;
  const cols = single ? w : (largeSymbols ? 30 : 40) - overlap,
    rows = single
      ? h
      : Math.min(largeSymbols ? 36 : 50, Math.floor(space / step)) - overlap;
  const across = Math.max(1, Math.ceil((w - overlap) / cols)),
    down = Math.max(1, Math.ceil((h - overlap) / rows)),
    firstPage = doc.getPageCount() + 1;
  for (let row = 0; row < down * rows; row += rows)
    for (let col = 0; col < across * cols; col += cols) {
      const nx = Math.min(cols + overlap, w - col),
        ny = Math.min(rows + overlap, h - row);
      const p = sheet(
        `${s.rows} ${row + 1}-${row + ny}     ${s.cols} ${col + 1}-${col + nx}`,
      );
      const pageNo = doc.getPageCount();
      for (let y = 0; y < down; y++)
        for (let x = 0; x < across; x++) {
          const num = firstPage + y * across + x,
            active = num === pageNo,
            X = 42 + x * 21,
            Y = 96 - y * 7;
          p.drawRectangle({
            x: X,
            y: Y,
            width: 20,
            height: 7,
            color: highContrast
              ? active
                ? rgb(0, 0, 0)
                : rgb(1, 1, 1)
              : active
                ? rgb(0.1, 0.1, 0.1)
                : rgb(0.94, 0.94, 0.94),
            borderColor: rgb(0.35, 0.35, 0.35),
            borderWidth: 0.5,
          });
          p.drawText(String(num), {
            x: X + 5,
            y: Y + 2,
            size: 6,
            color: active ? rgb(1, 1, 1) : rgb(0, 0, 0),
          });
        }
      p.drawText(
        `Page map   /   ${across} across, ${down} down. ${overlap ? "Match the last two rows or columns with the next sheet." : single ? "Overview. Zoom in for small symbols." : "Match adjoining edges without overlap."}`,
        { x: 175, y: 91, size: 9 },
      );
      p.drawText(
        `Design center at column ${(w + 1) / 2}, row ${(h + 1) / 2}.`,
        { x: 175, y: 72, size: 10 },
      );
      if (options.legend)
        ids.forEach((id, i) =>
          p.drawText(`${symbol(id)}  ${threads[id].code}`, {
            x: 45 + (i % 6) * 85,
            y: 190 - Math.floor(i / 6) * 11,
            size: 9,
            font: mono,
          }),
        );
      if (options.letter) p.pushOperators(translate(0, -45));
      const X = (x: number) => 50 + x * step,
        Y = (y: number) => 745 - y * step;
      for (let x = 0; x <= nx; x++) {
        p.drawLine({
          start: { x: X(x), y: Y(0) },
          end: { x: X(x), y: Y(ny) },
          thickness:
            (col + x) % 10
              ? Math.min(0.3, step * 0.05)
              : Math.min(1, step * 0.12),
        });
        if ((x + col) % 10 === 0 && x < nx)
          p.drawText(String(col + x + 1), { x: X(x), y: 753, size: 9 });
      }
      for (let y = 0; y <= ny; y++) {
        p.drawLine({
          start: { x: X(0), y: Y(y) },
          end: { x: X(nx), y: Y(y) },
          thickness:
            (row + y) % 10
              ? Math.min(0.3, step * 0.05)
              : Math.min(1, step * 0.12),
        });
        if (y === ny) break;
        if ((row + y) % 10 === 0)
          p.drawText(String(row + y + 1), { x: 25, y: Y(y) - 10, size: 9 });
        for (let x = 0; x < nx; x++) {
          const id = cells[(row + y) * w + col + x];
          if (id >= 0 && options.color && !highContrast) {
            const [r, g, b] = threads[id].rgb.map((v) => v / 255);
            p.drawRectangle({
              x: X(x) + 0.5,
              y: Y(y + 1) + 0.5,
              width: step - 1,
              height: step - 1,
              color: rgb(r, g, b),
            });
          }
          if (id >= 0)
            p.drawText(symbol(id), {
              x: X(x) + step * 0.24,
              y: Y(y) - step * 0.776,
              font: mono,
              size: step * 0.88,
              color:
                options.color &&
                !highContrast &&
                threads[id].rgb.reduce(
                  (n, v, i) => n + [0.2126, 0.7152, 0.0722][i] * v,
                  0,
                ) < 125
                  ? rgb(1, 1, 1)
                  : rgb(0, 0, 0),
            });
        }
      }
    }
  return new Blob([new Uint8Array(await doc.save())], {
    type: "application/pdf",
  });
}
