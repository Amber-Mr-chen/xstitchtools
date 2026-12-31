"use client";
import { useEffect, useRef, useState } from "react";
import { compare, stats, threads, type Chart } from "@/lib/chart";
import type { UiStrings } from "@/lib/ui-strings";
function render(canvas: HTMLCanvasElement, chart: Chart) {
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#efe6d5";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.lineCap = "round";
  chart.cells.forEach((v, i) => {
    if (v < 0) return;
    const x = (i % chart.w) * 14,
      y = Math.floor(i / chart.w) * 14;
    c.fillStyle = "#634e3e55";
    c.fillRect(x, y, 2, 2);
    for (const a of [1, 13])
      for (const [width, color, delta] of [
        [6.5, "#43332570", 1],
        [5.8, threads[v].hex, 0],
        [1, "#ffffff3b", -1],
      ] as const) {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(x + 1, y + a + delta);
        c.lineTo(x + 13, y + 14 - a + delta);
        c.stroke();
      }
  });
}
export default function LiveSample({ s }: { s: UiStrings }) {
  const original = useRef<HTMLImageElement>(null),
    left = useRef<HTMLCanvasElement>(null),
    right = useRef<HTMLCanvasElement>(null);
  const [charts, setCharts] = useState<Chart[]>([]),
    [which, select] = useState(0),
    [divide, slide] = useState(43),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const img = original.current!;
    async function paint() {
      await img.decode();
      if (cancelled) return;
      const pair = compare(img, 100, [12, 24], 240);
      render(left.current!, pair[0]);
      render(right.current!, pair[1]);
      setCharts(pair);
    }
    paint().catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const sample = charts[which];
  return (
    <figure className="live-sample">
      <div className="proof">
        <img
          ref={original}
          src="/images/chelsea.png"
          alt="Chelsea, a tabby cat"
          fetchPriority="high"
        />
        {[left, right].map((ref, i) => (
          <canvas
            key={i}
            ref={ref}
            width={1400}
            height={938}
            style={{
              clipPath: `inset(0 0 0 ${i === which && sample ? divide : 100}%)`,
            }}
            aria-hidden={i !== which}
            aria-label={`${i ? 24 : 12}-color cross stitch preview`}
          />
        ))}
        {sample && (
          <>
            <span className="splitLine" style={{ left: `${divide}%` }}>
              <b aria-hidden>‹ ›</b>
            </span>
            <input
              aria-label="Slide to compare photo and stitches"
              type="range"
              min={0}
              max={100}
              value={divide}
              onChange={(e) => slide(+e.target.value)}
            />
          </>
        )}
      </div>
      <figcaption>
        {failed ? (
          "Sample unavailable. Try your own photo."
        ) : sample ? (
          <>
            <div className="sampleChoices">
              <span>Photo &amp; pattern</span>
              <div>
                {charts.map((chart, i) => (
                  <button
                    type="button"
                    aria-pressed={i === which}
                    onClick={() => select(i)}
                    key={i}
                  >
                    {stats(chart).ids.length} {s.colors}
                  </button>
                ))}
              </div>
            </div>
            <div className="sampleInfo">
              <span>
                {sample.w} × {sample.h} stitches · {stats(sample).isolated}{" "}
                {s.isolated}
              </span>
              <a
                data-shipsite-example-credit
                href="https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.chelsea"
                title={s.sampleCredit}
              >
                Photo credit
              </a>
            </div>
          </>
        ) : (
          "Drawing sample patterns…"
        )}
      </figcaption>
    </figure>
  );
}
