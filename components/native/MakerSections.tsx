import { useState } from "react";

export function PhotoMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 58"
      width="64"
      height="58"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="6" y="10" width="46" height="38" rx="6" fill="#fff" />
      <path d="M7 39 20 26l12 12 6-6 13 12" />
      <circle cx="33" cy="21" r="4" stroke="none" fill="#d68b53" />
      <circle cx="51" cy="12" r="11" fill="#225b43" stroke="none" />
      <path stroke="white" d="M46 12h10M51 7v10" />
    </svg>
  );
}
export function PrintPreview() {
  return (
    <section className="printExample">
      <div className="sheets" aria-hidden="true">
        {[0, 1].map((n) => (
          <img
            key={n}
            alt=""
            width={774}
            height={1095}
            loading="lazy"
            decoding="async"
            fetchPriority="low"
            srcSet={`/examples/sheet${n}-view-280.webp 280w, /examples/sheet${n}-view-540.webp 540w`}
            sizes="auto, (max-width: 900px) 38vw, (max-width: 1200px) 21vw, 280px"
            src={`/examples/sheet${n}-view-540.webp`}
          />
        ))}
      </div>
      <div>
        <h2>See what you’ll print</h2>
        <p>
          Each symbol on the chart matches a DMC thread number. The key shows
          how many stitches you’ll make in each color.
        </p>
        <p className="tip">
          Try the 12-color cat pattern. It includes a thread key and six chart
          pages for A4 paper.
        </p>
        <a
          download="Chelsea-cross-stitch.pdf"
          className="textAction"
          href="/examples/chelsea-12.pdf"
        >
          Download sample PDF <span aria-hidden>↓</span>
        </a>
      </div>
    </section>
  );
}
export function FabricPreview() {
  const [count, change] = useState(14);
  const [metric, set] = useState(false);
  const dimension = (n: number, border = false) => {
    const x = (n / count + (border ? 6 : 0)) * (metric ? 2.54 : 1);
    return (border ? Math.ceil(x * 100 - 1e-8) / 100 : x).toFixed(2);
  };
  const size = (border = false) =>
    `${dimension(100, border)} × ${dimension(67, border)} ${metric ? "cm" : "in"}`;
  return (
    <section className="sizeExample">
      <div>
        <h2>How big will it be?</h2>
        <p>
          The cat pattern is 100 stitches wide and 67 stitches tall. Choose a
          fabric count to see how the finished size changes.
        </p>
        <p className="tip">
          14-count Aida has 14 squares per inch. A higher count makes a smaller
          picture.
        </p>
        <a className="textAction" href="/cross-stitch-fabric-calculator/">
          Calculate a custom size <span aria-hidden>→</span>
        </a>
      </div>
      <div className="measurePanel">
        <div className="measureLine">
          <strong>Aida fabric</strong>
          <div>
            {[false, true].map((m) => (
              <button
                type="button"
                key={String(m)}
                aria-pressed={metric === m}
                onClick={() => set(m)}
              >
                {m ? "cm" : "in"}
              </button>
            ))}
          </div>
        </div>
        <div className="counts">
          {[11, 14, 16, 18].map((ct) => (
            <button
              type="button"
              key={ct}
              aria-pressed={count === ct}
              onClick={() => change(ct)}
            >
              {ct} ct
            </button>
          ))}
        </div>
        <div aria-live="polite">
          <div className="measureLine">
            Finished design <strong>{size()}</strong>
          </div>
          <div className="measureLine">
            Cut fabric <strong>{size(true)}</strong>
          </div>
        </div>
        <small>
          Includes {metric ? "7.62 cm" : "3 in"} of extra fabric on each side.
        </small>
      </div>
    </section>
  );
}
