import { useEffect, useRef, useState } from "react";
import {
  designs,
  ids,
  licenseLink,
  sourceLink,
  type Design,
} from "@/lib/designs";

export function Samples({
  onPick,
}: {
  onPick: (file: File, id: Design) => void;
}) {
  const [loading, setLoading] = useState<Design>();
  const [error, setError] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function open(id: Design) {
    active.current?.abort();
    const controller = (active.current = new AbortController());
    setLoading(id);
    setError(false);
    try {
      const response = await fetch(`/examples/${id}.jpg`, {
        signal: controller.signal,
      });
      if (!response.ok) throw Error();
      const photo = await response.blob();
      if (!controller.signal.aborted)
        onPick(
          new File([photo], designs[id].title + ".jpg", { type: "image/jpeg" }),
          id,
        );
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (!controller.signal.aborted) setLoading(undefined);
    }
  }
  return (
    <section className="patternGallery">
      <h2>Pick a pattern to try</h2>
      <p>Choose a stitch preview to open the chart and its DMC thread list.</p>
      <div className="designs">
        {ids.map((id) => (
          <button
            type="button"
            key={id}
            onClick={() => open(id)}
            aria-busy={loading === id}
          >
            <img
              width={1000}
              height={800}
              loading="lazy"
              fetchPriority="low"
              decoding="async"
              srcSet={`/examples/${id}-stitched-360.webp 360w, /examples/${id}-stitched-640.webp 640w, /examples/${id}-stitched.webp 1000w`}
              sizes="(max-width: 700px) 88vw, (max-width: 1200px) 30vw, 360px"
              src={`/examples/${id}-stitched.webp`}
              alt=""
            />
            <span>
              {designs[id].title} <span aria-hidden>→</span>
            </span>
            <small>
              {loading === id ? "Opening…" : "100 × 80 stitches · 24 colors"}
            </small>
          </button>
        ))}
      </div>
      {error && (
        <p role="alert">
          Couldn’t open this design. Try again or choose your own photo.
        </p>
      )}
      <details>
        <summary>Photo credits &amp; licenses</summary>
        <p>
          Stitch previews and charts are adapted from cropped, color-adjusted
          photographs. Each adaptation uses its source license.
        </p>
        {ids.map((id) => (
          <p key={id}>
            <a href={sourceLink(id)}>{designs[id].title}</a> ©{" "}
            {designs[id].author} ·{" "}
            <a href={licenseLink(id)}>
              CC {designs[id].license.toUpperCase().replace("/", " ")}
            </a>
          </p>
        ))}
      </details>
    </section>
  );
}
