import { useEffect, useRef } from "react";
const designs = ["Wildflowers", "Harbor at dusk", "Pixel heart"];
function draw(canvas: HTMLCanvasElement, index: number) {
  const c = canvas.getContext("2d")!;
  if (index === 0) {
    c.strokeStyle = "#356657";
    c.lineWidth = 7;
    c.lineCap = "round";
    for (const [x, y, r, p] of [
      [85, 122, 55, "#de805c"],
      [227, 122, 43, "#bc5554"],
      [157, 64, 51, "#f1bc49"],
    ] as const) {
      c.beginPath();
      c.moveTo(160, 295);
      c.quadraticCurveTo(x, 205, x, y);
      c.stroke();
      c.fillStyle = "#578152";
      c.beginPath();
      c.ellipse(
        x > 160 ? x + 7 : x - 5,
        203,
        32,
        12,
        x > 160 ? -0.69 : 0.69,
        0,
        Math.PI * 2,
      );
      c.fill();
      c.save();
      c.translate(x, y);
      for (let n = 0; n < 8; n++) {
        c.rotate(Math.PI / 4);
        c.fillStyle = p;
        c.beginPath();
        c.ellipse(0, -r * 0.6, r * 0.23, r * 0.45, 0, 0, 2 * Math.PI);
        c.fill();
      }
      c.fillStyle = "#613e3a";
      c.beginPath();
      c.arc(0, 0, r * 0.3, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  } else if (index === 1) {
    const g = c.createLinearGradient(0, 0, 0, 300);
    g.addColorStop(0, "#61457e");
    g.addColorStop(0.52, "#ffc980");
    g.addColorStop(0.53, "#bf839c");
    g.addColorStop(1, "#243b58");
    c.fillStyle = g;
    c.fillRect(0, 0, 300, 300);
    c.fillStyle = "#fff4bc";
    c.beginPath();
    c.arc(180, 113, 36, 0, 2 * Math.PI);
    c.fill();
    for (let j = 0; j < 13; j++)
      c.fillRect(150 + (j % 4) * 10, 163 + j * 8, 59 - j * 3, 3);
    c.fillStyle = "#252942";
    c.beginPath();
    c.moveTo(0, 100);
    for (const [x, y] of [
      [116, 170],
      [0, 183],
      [0, 300],
      [300, 300],
      [300, 136],
      [238, 143],
      [270, 157],
      [300, 156],
      [300, 300],
      [0, 300],
    ])
      c.lineTo(x, y);
    c.fill();
    c.fillRect(80, 104, 4, 109);
    c.beginPath();
    for (const [x, y] of [
      [75, 121],
      [31, 191],
      [75, 191],
    ])
      c.lineTo(x, y);
    c.fill();
    c.fillRect(35, 203, 85, 11);
  } else {
    const rows = [
      "01100110",
      "12211221",
      "12322221",
      "12222221",
      "01222210",
      "00122100",
      "00011000",
    ];
    rows.forEach((s, y) =>
      [...s].forEach((v, x) => {
        if (v === "0") return;
        c.fillStyle = ["", "#812644", "#ef6074", "#ffe7db"][+v];
        c.fillRect(30 + x * 30, 45 + y * 30, 30, 30);
      }),
    );
  }
}
export function Samples({
  onPick,
}: {
  onPick: (file: File, style: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelectorAll("canvas").forEach(draw);
  }, []);
  return (
    <section className="patternGallery">
      <h2>Pick a pattern to try</h2>
      <p>Open a design to change colors, mark stitches or print your chart.</p>
      <div ref={ref} className="designs">
        {designs.map((title, i) => (
          <button
            type="button"
            key={title}
            onClick={(e) =>
              e.currentTarget.querySelector("canvas")?.toBlob((blob) => {
                if (blob)
                  onPick(
                    new File([blob], title + ".png", { type: "image/png" }),
                    ["Illustration", "Photo", "Pixel art"][i],
                  );
              })
            }
          >
            <canvas width={300} height={300} aria-hidden />
            <span>
              {title} <span aria-hidden>→</span>
            </span>
            <small>
              {["Floral illustration", "Landscape", "Pixel art"][i]}
            </small>
          </button>
        ))}
      </div>
    </section>
  );
}
