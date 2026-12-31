// Run with NODE_PATH pointing at Playwright. No production writes.
const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("fs");
const base = process.argv[2] || "http://127.0.0.1:8096",
  out = process.env.XS_OUTPUT || "/tmp";
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ["--no-sandbox"],
  });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(12000);
    const errors = [];
    await p.route("**/*", (r) =>
      r.request().method() !== "GET" ||
      new URL(r.request().url()).origin !== base
        ? r.abort()
        : r.continue(),
    );
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept());
    const click = (name) => p.getByText(name, { exact: true }).first().click();
    const version = ".comparison .versions button";
    const fit = async () => {
      for (let width of [320, 390, 768, 1024, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          "overflow " + width,
        );
      }
      await p.setViewportSize({ width: 390, height: 844 });
    };
    const start = async () => {
      await p.goto(base + "/");
      await p.waitForTimeout(650);
      await p.evaluate(() => localStorage.clear());
      await p.reload();
      await p.waitForTimeout(650);
    };
    const gen = async () => {
      await p.waitForSelector(version);
      console.log((await p.innerText(version)).replaceAll("\n", " "));
    };
    const download = async (selector, name) => {
      let event = p.waitForEvent("download");
      await p.locator(selector).first().click();
      const d = await event;
      await d.saveAs(out + "/" + name);
      assert(fs.statSync(out + "/" + name).size > 40);
    };
    for (let test of ["tall", "faint", "clear"]) {
      await start();
      const encoded = await p.evaluate((kind) => {
        const canvas = document.createElement("canvas");
        canvas.width = 100;
        canvas.height = kind === "tall" ? 300 : 100;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = kind === "faint" ? "rgba(144,65,70,0.75)" : "#904146";
        if (kind === "tall") ctx.fillRect(0, 0, 100, 300);
        else ctx.fillRect(0, 25, 100, 10);
        return canvas.toDataURL().split(",")[1];
      }, test);
      await p.setInputFiles("[data-tool-input=photo]", {
        name: `${test}.png`,
        mimeType: "image/png",
        buffer: Buffer.from(encoded, "base64"),
      });
      if (test === "tall") {
        await p.locator(".xsPhoto [role=alert]").waitFor();
        await p.click(".xsPhoto [role=alert] button");
        await p.click("[data-tool-run]");
      }
      await gen();
      assert(
        (await p.innerText(version)).includes(
          test === "tall" ? "19200 stitches" : "1000 stitches",
        ),
      );
    }
    await click("Edit stitches");
    await p.locator(".comparison select").first().selectOption("-1");
    await p.locator(".editArea canvas").click({ position: { x: 690, y: 520 } });
    await click("Back to comparison");
    assert((await p.innerText(version)).includes("999 stitches"));
    await click("Calculate fabric and thread");
    await fit();
    assert((await p.innerText(".xsSupply")).includes("999"));
    await download(".xsSupply button", "xs-shopping.csv");
    await click("Calculate fabric and thread");
    await click("Stitch mode");
    await fit();
    await p.locator(".editArea canvas").click({ position: { x: 650, y: 520 } });
    await p.waitForSelector('.xsMode b:text("1 / 999")');
    await p.selectOption('[aria-label="Zoom"]', "0");
    await p.waitForTimeout(350);
    await p.reload();
    await click("Resume last draft");
    await click("Stitch mode");
    await p.waitForSelector('.xsMode b:text("1 / 999")');
    await click("Back to comparison");
    await p.click('.comparison summary:has-text("Save pattern")');
    await p.fill("#pattern-name", "Project test");
    await click("Save on this device");
    await p.goto(base + "/my-patterns/");
    await click("Continue editing");
    await click("Stitch mode");
    await p.waitForSelector('.xsMode b:text("1 / 999")');
    console.log("Edit, inline calculator, tracking, draft and library passed");
    await start();
    await p.click(".sample");
    await gen();
    await p.locator(version).nth(1).click();
    await click("Clean up isolated stitches");
    await click("Apply cleanup");
    let cleaned = await p.locator(version).nth(1).innerText();
    console.log("Cleaned", cleaned);
    assert(!cleaned.includes("363 isolated"));
    await click("Undo last change");
    assert(
      (await p.locator(version).nth(1).innerText()).includes("363 isolated"),
    );
    await click("Clean up isolated stitches");
    await fit();
    await download(".comparison button.ss-primary", "xs-new.pdf");
    await click("Calculate fabric and thread");
    assert.equal(await p.locator(".xsSupply tbody tr").count(), 24);
    await download(".xsSupply button", "xs-cat.csv");
    await fit();
    await p.setViewportSize({ width: 1440, height: 990 });
    await p.evaluate(() => scrollTo(0, 0));
    await p.screenshot({ path: out + "/xs-desktop.png" });
    await click("Calculate fabric and thread");
    await click("Stitch mode");
    await p.setViewportSize({ width: 390, height: 844 });
    await p.locator(".xsMode").evaluate((e) => e.scrollIntoView());
    await p.screenshot({ path: out + "/xs-stitch.png" });
    assert.deepEqual(errors, []);
    console.log("Passed", base);
  } finally {
    await browser.close();
  }
})();
