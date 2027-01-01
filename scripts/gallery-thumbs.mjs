// Only resize on-screen examples. Keep chart inputs and printable files intact.
import sharp from 'sharp';
const root = 'public/examples/';
for (const id of ['robin-stitched','cottage-stitched','peony-stitched','sheet0','sheet1']) {
  const sheet = id.startsWith('sheet');
  for (const width of sheet ? [280, 540] : [360, 640]) {
    await sharp(`${root}${id}.webp`).resize({width})
      .webp({quality: sheet ? 84 : 72, effort: 6, smartSubsample: true})
      .toFile(`${root}${id}-view-${width}.webp`);
  }
}
