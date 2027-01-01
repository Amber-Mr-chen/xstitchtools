"use client";
import { useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";
// Lossless exports of the 100 x 67 sample. Recheck against the real maker
// when changing the palette or resampling algorithm.
const charts = [{ colors: 12, isolated: 179 }, { colors: 24, isolated: 363 }];
export default function LiveSample({ s }: { s: UiStrings }) {
  const [which, select] = useState(0),
    [requested, request] = useState(0),
    [ready, setReady] = useState(false),
    [divide, slide] = useState(43),
    [failed, setFailed] = useState(false);

  const sample = charts[which];
  return (
    <figure className="live-sample">
      <div className="proof">
        <img
          src="/images/derived/chelsea.w451.webp"
          width={451} height={300}
          onError={e => { if (!e.currentTarget.src.endsWith('/chelsea.png')) e.currentTarget.src='/images/chelsea.png'; else setFailed(true); }}
          alt="Chelsea, a tabby cat"
          fetchPriority="high"
        />
        {charts.map(({ colors }, i) => (i === 0 || requested === 1 || ready) && (
          <img
            key={i}
            src={`/examples/chelsea-${colors}.webp`}
            alt={`${colors}-color cross stitch preview`}
            onLoad={() => { if (i === 1) { setReady(true); if (requested === 1) select(1); } }}
            onError={() => { if (i === 0) setFailed(true); else request(0); }}
            width={1400}
            height={938}
            style={{
              clipPath: `inset(0 0 0 ${i === which && sample ? divide : 100}%)`,
            }}
            aria-hidden={i !== which}

          />
        ))}
        {!failed && (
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
        ) : (
          <>
            <div className="sampleChoices">
              <span>Photo &amp; pattern</span>
              <div>
                {charts.map((chart, i) => (
                  <button
                    type="button"
                    aria-pressed={i === which}
                    aria-busy={requested === i && which !== i}
                    onClick={() => { request(i); if (!i || ready) select(i); }}
                    key={i}
                  >
                    {chart.colors} {s.colors}{requested === i && which !== i ? "…" : ""}
                  </button>
                ))}
              </div>
            </div>
            <div className="sampleInfo">
              <span>
                100 × 67 stitches · {sample.isolated}{" "}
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
        )}
      </figcaption>
    </figure>
  );
}
