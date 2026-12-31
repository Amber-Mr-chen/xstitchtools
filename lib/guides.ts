export const guides = [
  [
    "photo-to-cross-stitch",
    "Photo to cross stitch",
    "Estimate the chart size and stitch count before converting a photo. Check a small crop first to see how much detail survives.",
    "A 3:2 photo at 100 stitches wide needs 67 rows. Empty or transparent areas can reduce the actual number of crosses.",
  ],
  [
    "pet-cross-stitch-pattern",
    "Pet cross stitch pattern maker",
    "Plan a portrait around the eyes and ears. Use the crop controls to leave a little room around the whiskers.",
    "Choose Portrait to keep highlights intact during generation. Switch to Isolated in the preview and pin important stitches before cleaning up.",
  ],
  [
    "cross-stitch-fabric-calculator",
    "Cross stitch fabric calculator",
    "Work out how much Aida to cut, including a border on each side. Each cross covers one square.",
    "Three inches on each side adds six inches to both dimensions. Check hoop and framing requirements before cutting.",
  ],
  [
    "cross-stitch-floss-calculator",
    "Cross stitch floss calculator",
    "Estimate six-strand floss for full crosses, allowing for waste and extra travel.",
    "This estimate includes two diagonals and two short back runs per stitch. Round up for each color separately. The maker calculates a shopping list by DMC number.",
  ],
  [
    "cross-stitch-size-calculator",
    "Cross stitch size calculator",
    "Calculate the finished dimensions of a chart on different fabric counts. Blank squares are part of the canvas.",
    "Higher counts make the same chart smaller. For evenweave stitched over two threads, enter half the fabric thread count.",
  ],
  [
    "dmc-color-matcher",
    "DMC color matcher",
    "Choose a screen color and compare nearby DMC thread shades before ordering.",
    "Screen values are approximations. Check actual thread on the intended fabric in daylight, especially for close neutrals.",
  ],
  [
    "cross-stitch-confetti-cleaner",
    "Cross stitch confetti cleaner",
    "Find scattered stitches and compare the effect of replacing isolated colors with nearby shades.",
    "An isolated stitch has no match among its eight neighbors. Protect highlights and lettering first. Undo a cleanup if it changes the expression.",
  ],
  [
    "cross-stitch-pattern-editor",
    "Cross stitch pattern editor",
    "Try repainting individual stitches, then open your own chart to replace colors, erase or undo.",
    "Pick a shade in the full editor to change a single stitch. To replace a shade across a chart, preview a merge first.",
  ],
  [
    "cross-stitch-progress-tracker",
    "Cross stitch progress tracker",
    "Estimate how many stitching sessions remain and record individual crosses in a saved pattern.",
    "Enter your normal pace including thread changes. In Stitch mode, tap to mark each finished square. Save the project and export a backup before switching devices.",
  ],
].map(([slug, h1, description, tip]) => ({
  slug,
  path: `/${slug}/`,
  h1,
  description,
  tip,
}));
