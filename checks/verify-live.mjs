import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
const url = process.env.SHIPSITE_URL,
  chrome = process.env.SHIPSITE_BROWSER === "chromium";
const browser = await (chrome ? chromium : webkit).launch();
const report = {
  controls: [],
  downloads: [],
  overflow: [],
  failedRequests: [],
  consoleErrors: [],
  realInput: [],
};
function check(name, ok, detail = "") {
  report.controls.push({ name, ok, detail });
  if (!ok) process.exitCode = 1;
}
async function run(phone) {
  const page = await browser.newPage({
    viewport: phone
      ? { width: 390, height: 844 }
      : { width: 1440, height: 900 },
    isMobile: phone,
    hasTouch: phone,
    acceptDownloads: true,
  });
  if (phone)
    await page.addInitScript(() => {
      delete Navigator.prototype.gpu;
    });
  page.on("console", (m) => {
    if (m.type() === "error" && !/report.only/i.test(m.text()))
      report.consoleErrors.push(m.text());
  });
  page.on("pageerror", (e) => report.consoleErrors.push(String(e)));
  function failed(r) {
    if (new URL(r.url()).origin === new URL(url).origin)
      report.failedRequests.push(r.url());
  }
  page.on("requestfailed", failed);
  page.on("response", (r) => {
    if (r.status() >= 400) failed(r);
  });
  const el = (q) => page.locator(q),
    click = (q) => el(q).click(),
    text = (q) => el(q).innerText();
  async function fit() {
    if (
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      )
    )
      report.overflow.push(page.url());
  }
  await page.goto(url);
  await page.waitForTimeout(500);
  await page.waitForLoadState("networkidle");
  await fit();
  const pdf = ".comparison button.ss-primary",
    start = "[data-tool-run]",
    canvas = ".comparison .versions canvas",
    editor = ".editArea canvas";
  async function download() {
    const [d] = await Promise.all([page.waitForEvent("download"), click(pdf)]);
    const bytes = fs.readFileSync(await d.path());
    const doc = await PDFDocument.load(bytes);
    const ok =
      bytes.subarray(0, 4).toString() === "%PDF" && doc.getPageCount() >= 2;
    report.downloads.push({
      name: d.suggestedFilename(),
      type: "%PDF",
      bytes: bytes.length,
      ok,
    });
    check("symbol PDF", ok, doc.getPageCount() + " pages");
  }
  async function make() {
    await click(start);
    await el(canvas).first().waitFor({ timeout: 480000 });
    await page.waitForLoadState("networkidle");
    await fit();
    check("pair", (await el(canvas).count()) === 2);
    if (!phone)
      check(
        "first screen",
        await page
          .locator(".photo-drop,[data-tool-run],.comparison button:visible")
          .evaluateAll((nodes) =>
            nodes.every((n) => n.getBoundingClientRect().bottom <= 900),
          ),
      );
  }
  if (chrome && !phone) {
    const m = JSON.parse(fs.readFileSync(process.env.SHIPSITE_FIXTURES));
    const id = m.assignments.find((x) => x.tool === "stitch-pair").fixture;
    const t = Date.now();
    await page.setInputFiles(
      "input[type=file]",
      path.join(process.cwd(), m.dir, m.fixtures[id].file),
    );
    await make();
    const detail = await text(".comparison>p:first-of-type");
    const [w, h] = detail.match(/\d+/g).map(Number);
    const ok = Math.abs(h - w * 0.75) <= 1;
    report.realInput.push({
      tool: "stitch-pair",
      fixtures: [id],
      ok,
      finished: true,
      seconds: (Date.now() - t) / 1000,
      detail,
    });
    check("4:3 water lilies", ok, detail);
    await download();
    await page.waitForTimeout(1600);
    await page.waitForLoadState("networkidle");
    await page.reload();
    page.once("dialog", (dialog) => dialog.accept());
    await page.waitForTimeout(500);
  }
  await click(".sample");
  await page.waitForSelector(".sample", { state: "detached" });
  await click(".job details:has(#width) summary");
  for (const [k, v] of Object.entries({
    width: 64,
    first: 8,
    second: 16,
    count: 16,
  }))
    await page.fill("#" + k, String(v));
  await click(".job details:has(#width) summary");
  await make();
  check(
    "fabric settings",
    /64 × .*4.00 × .*16 ct/.test(await text(".comparison>p:first-of-type")),
  );
  for (const i of [1, 0]) {
    let b = el(".comparison .versions button").nth(i);
    await b.click();
    check(
      "revision " + i,
      (await b.getAttribute("aria-checked")) === "true" &&
        parseInt((await b.innerText()).split(":")[1]) <= [8, 16][i],
    );
  }
  await click(".comparison > details:first-of-type summary");
  check(
    "DMC key",
    (await text(".comparison > details:first-of-type")).includes("DMC"),
  );
  await click(".comparison > details:first-of-type summary");
  await page
    .getByRole("button", { name: "Edit stitches", exact: true })
    .click();
  const point = () => el(editor).click({ position: { x: 7, y: 7 } });
  await point();
  const select = el(".comparison > .brushes select");
  await select.selectOption("-1");
  const stats = () => text(".editArea+p");
  const before = await stats();
  await point();
  const after = await stats();
  check("erase", parseInt(after) === parseInt(before) - 1);
  await click(".comparison > .brushes select+button");
  check("undo", (await stats()) === before);
  await click(".comparison > .brushes select~button:last-child");
  check("redo", (await stats()) === after);
  await select.selectOption({ index: 2 });
  await point();
  check("paint", parseInt(await stats()) === parseInt(before));
  await click(".comparison p+.brushes button:first-child");
  await download();
  await page.waitForLoadState("networkidle");
  await fit();
  for (const r of [
    "pricing",
    "about",
    "terms",
    "privacy",
    "refunds",
    "refund",
    "cookies",
    "contact",
  ]) {
    await page.waitForTimeout(1600);
    await page.waitForLoadState("networkidle");
    await page.goto(new URL("/" + r + "/", url).href);
    await page.waitForLoadState("networkidle");
    await fit();
  }
  await page.fill("[name=email]", "preview@example.org");
  await page.fill(
    "[name=message]",
    "Preview form delivery check. No reply needed.",
  );
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/api/contact") && r.ok()),
    click("form button"),
  ]);
  await page.waitForTimeout(300);
  const status = await text("[data-shipsite-status]");
  check("contact", /sent|received|stored|thank/i.test(status), status);
  await page.waitForTimeout(1600);
  await page.waitForLoadState("networkidle");
  await page.close();
}
try {
  await run(false);
  if (chrome) await run(true);
} catch (e) {
  check("browser", false, String(e).slice(0, 450));
} finally {
  await browser.close();
  if (
    report.overflow.length +
    report.consoleErrors.length +
    report.failedRequests.length
  )
    process.exitCode = 1;
  console.log("VERIFY_LIVE " + JSON.stringify(report));
}
