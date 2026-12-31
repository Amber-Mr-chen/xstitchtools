// Average the same source footprint for every stitch in all browsers. The
// default canvas downscaler varies by engine. Work in strips so the scratch
// buffer stays bounded for phone photos. Weight partially transparent pixels.
export function samplePhoto(
  image: HTMLImageElement,
  width: number,
  height: number,
  crop: { left: number; top: number; right: number; bottom: number },
) {
  const a = image.naturalWidth,
    b = image.naturalHeight;
  const left = (a * crop.left) / 100,
    top = (b * crop.top) / 100,
    dx = (a * (100 - crop.left - crop.right)) / 100 / width,
    dy = (b * (100 - crop.top - crop.bottom)) / 100 / height;
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(a, 4096);
  canvas.height = Math.min(192, b);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.globalCompositeOperation = "copy";
  const sums = new Float64Array(width * height * 4);
  const endX = Math.min(a, Math.ceil(left + width * dx)),
    endY = Math.min(b, Math.ceil(top + height * dy));
  for (let by = Math.floor(top); by < endY; by += canvas.height) {
    for (let bx = Math.floor(left); bx < endX; bx += canvas.width) {
      const sw = Math.min(canvas.width, endX - bx),
        sh = Math.min(canvas.height, endY - by);
      ctx.drawImage(image, bx, by, sw, sh, 0, 0, sw, sh);
      const pixels = ctx.getImageData(0, 0, sw, sh).data;
      const x0 = Math.max(0, Math.floor((bx - left) / dx)),
        x1 = Math.min(width, Math.ceil((bx + sw - left) / dx));
      const y0 = Math.max(0, Math.floor((by - top) / dy)),
        y1 = Math.min(height, Math.ceil((by + sh - top) / dy));
      for (let y = y0; y < y1; y++) {
        const t = Math.max(0, top + y * dy - by),
          bottom = Math.min(sh, top + (y + 1) * dy - by);
        for (let x = x0; x < x1; x++) {
          const l = Math.max(0, left + x * dx - bx),
            r = Math.min(sw, left + (x + 1) * dx - bx),
            out = 4 * (y * width + x);
          for (let v = Math.floor(t); v < bottom; v++) {
            const vy = Math.min(v + 1, bottom) - Math.max(v, t);
            for (let u = Math.floor(l); u < r; u++) {
              const i = 4 * (v * sw + u),
                area =
                  (Math.min(u + 1, r) - Math.max(u, l)) * vy * pixels[i + 3];
              sums[out] += pixels[i] * area;
              sums[out + 1] += pixels[i + 1] * area;
              sums[out + 2] += pixels[i + 2] * area;
              sums[out + 3] += area;
            }
          }
        }
      }
    }
  }
  const data = new Uint8ClampedArray(sums.length);
  for (let i = 0; i < data.length; i += 4) {
    const weight = sums[i + 3];
    if (!weight) continue;
    for (let j = 0; j < 3; j++) data[i + j] = Math.round(sums[i + j] / weight);
    data[i + 3] = Math.round(weight / (dx * dy));
  }
  // Reduce low-contrast texture when shrinking a photo. Keep sharp edges,
  // transparent boundaries, and source-sized artwork out of the filter.
  if (Math.min(dx, dy) < 1.5) return data;
  const out = data.slice();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x);
      if (data[i + 3] !== 255) continue;
      let r = 0,
        g = 0,
        b = 0,
        mass = 0;
      for (let v = Math.max(0, y - 1); v <= Math.min(height - 1, y + 1); v++) {
        for (let u = Math.max(0, x - 1); u <= Math.min(width - 1, x + 1); u++) {
          const j = 4 * (v * width + u);
          if (data[j + 3] !== 255) continue;
          const dr = data[j] - data[i],
            dg = data[j + 1] - data[i + 1],
            db = data[j + 2] - data[i + 2];
          const difference = (dr * dr + dg * dg + db * db) / (3 * 60 ** 2);
          if (difference >= 1) continue;
          const weight =
            (1 - difference) * (v === y ? 2 : 1) * (u === x ? 2 : 1);
          mass += weight;
          r += weight * dr;
          g += weight * dg;
          b += weight * db;
        }
      }
      out[i] += r / mass;
      out[i + 1] += g / mass;
      out[i + 2] += b / mass;
    }
  }
  return out;
}
