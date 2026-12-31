import { useState } from "react";
import { type Chart, defaults, threads } from "@/lib/chart";
import { type Focus } from "@/lib/project-lab";

// Both panes represent the same normalized rectangle, snapped to chart cells.
export function DetailCheck({
  chart: c,
  url,
  crop,
  areas,
}: {
  chart: Chart;
  url: string;
  crop: typeof defaults;
  areas: Focus[];
}) {
  const [area, pick] = useState(0),
    [span, resize] = useState(18);
  const a = areas[area] ?? areas[0];
  const n = Math.min(span, c.w, c.h);
  const x = Math.max(0, Math.min(c.w - n, Math.floor(a.x * c.w - n / 2))),
    y = Math.max(0, Math.min(c.h - n, Math.floor(a.y * c.h - n / 2)));
  const width = (c.w * 100) / (100 - crop.left - crop.right),
    height = (c.h * 100) / (100 - crop.top - crop.bottom);
  const pins = new Set(c.pins);
  let count = 0;
  const cells = Array.from({ length: n * n }, (_, i) => {
    const col = i % n,
      row = Math.floor(i / n),
      pos = (y + row) * c.w + x + col,
      id = c.cells[pos];
    if (pins.has(pos)) count++;
    return (
      <rect
        key={i}
        x={col}
        y={row}
        width={1}
        height={1}
        fill={threads[id]?.hex ?? "#f9f6ed"}
      />
    );
  });
  return (
    <section className="detailCheck" aria-label="Photo and chart close-up">
      <strong>Check the details</strong>
      {areas.length > 1 && (
        <div>
          {areas.map((_, i) => (
            <button key={i} aria-pressed={i === area} onClick={() => pick(i)}>
              Area {i + 1}
            </button>
          ))}
        </div>
      )}
      <div className="closeups">
        <div>
          Photo
          <div>
            <img
              alt="Photo detail"
              src={url}
              style={{
                width: (width / n) * 100 + "%",
                height: (height / n) * 100 + "%",
                left: (-(x + (crop.left * width) / 100) / n) * 100 + "%",
                top: (-(y + (crop.top * height) / 100) / n) * 100 + "%",
              }}
            />
          </div>
        </div>
        <div>
          Chart
          <svg
            viewBox={`0 0 ${n} ${n}`}
            role="img"
            aria-label="Enlarged stitch colors"
            shapeRendering="crispEdges"
          >
            {cells}
          </svg>
        </div>
      </div>
      <label>
        Detail width · {n} stitches
        <input
          type="range"
          min={Math.min(6, n)}
          max={Math.min(32, c.w, c.h)}
          value={n}
          onChange={(e) => resize(+e.target.value)}
        />
      </label>
      <small>
        Row {y + 1}, column {x + 1} · {count} pinned in view
      </small>
    </section>
  );
}
