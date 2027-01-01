"""Run against dist, or STUDIO_URL. Uses disposable browser profiles only."""

import os, sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1] / "dist"
url = os.getenv("STUDIO_URL") or "https://xstitchtools.online/"


def serve(route):
    if route.request.url.startswith("blob:"):
        return route.continue_()
    path = root / urlsplit(route.request.url).path.lstrip("/")
    if path.is_dir():
        path = path / "index.html"
    if path.is_file():
        route.fulfill(path=path)
    else:
        route.fulfill(status=204)


def test(engine, width):
    executable = os.getenv(engine.name.upper() + "_BIN")
    browser = engine.launch(executable_path=executable)
    try:
        print(engine.name, browser.version, width, flush=True)
        page = browser.new_page(
            viewport={"width": width, "height": 850}, has_touch=width < 600
        )
        if not os.getenv("STUDIO_URL"):
            page.route("**/*", serve)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("dialog", lambda d: d.accept())
        page.set_default_timeout(12000)

        def visit():
            page.goto(url, timeout=30000)
            page.wait_for_timeout(800)

        def exact(text):
            return page.get_by_text(text, exact=True).filter(visible=True).first

        def fits():
            assert page.evaluate(
                "document.documentElement.scrollWidth <= innerWidth"
            ), page.evaluate(
                '[...document.querySelectorAll("body *")].filter(e=>e.getBoundingClientRect().right>innerWidth).slice(0,6).map(e=>[e.tagName,e.className])'
            )

        def download(button):
            with page.expect_download(timeout=20000) as event:
                button.click()
            return event.value.path().read_bytes()

        visit()
        fits()
        # Browser-only privacy regression, not evidence of a real auth/payment service.
        expect(page.locator('a[href="/pricing/"]:visible').first).to_be_visible()
        expect(page.locator('a[href="/privacy/"]').first).to_have_attribute("href", "/privacy/")
        page.get_by_role("button", name="Analytics settings", exact=True).click()
        consent = page.get_by_role("region", name="Optional analytics", exact=True)
        expect(consent).to_be_visible()
        expect(consent.get_by_role("link", name="Cookie policy", exact=True)).to_have_attribute("href", "/cookies/")
        consent.get_by_role("button", name="Reject analytics", exact=True).click()
        assert page.evaluate('localStorage.getItem("xstitch.analytics.v3")') == "rejected"
        visit()
        page.get_by_role("button", name="Analytics settings", exact=True).click()
        expect(page.get_by_role("region", name="Optional analytics", exact=True)).to_contain_text("rejected")
        page.get_by_role("button", name="Analytics settings", exact=True).click()
        # All existing free generation and export assertions below now run after rejection.
        upload = page.locator("[data-tool-input=photo]")
        upload.set_input_files(
            {"name": "bad.png", "mimeType": "image/png", "buffer": b"broken"}
        )
        expect(page.get_by_text("Cannot read this image.", exact=False)).to_be_visible()
        upload.set_input_files(root / "images/chelsea.png")
        palettes = page.locator(".versions [role=radio]")
        expect(palettes.first).to_contain_text("6700 stitches")
        fits()
        for i in range(8):
            palettes.nth(i % 2).press("ArrowRight")
            expect(palettes.nth(1 - i % 2)).to_have_attribute("aria-checked", "true")
        assert download(page.locator(".directPdf:visible").first).startswith(b"%PDF")
        lab = page.locator(".comparison .projectLab")
        lab.locator("summary").first.click()
        exact("Size & budget").click()
        lab.get_by_label("Photo treatment").select_option("Pet")
        exact("Add focus area").click()
        lab.get_by_label("Price per skein").fill("1.25")
        lab.get_by_label("Floss budget").fill("15")
        lab.get_by_label("Max hours").fill("80")
        exact("Find my best fit").click()
        expect(lab.locator(".labChoices button").first).to_contain_text(
            "Best fit", timeout=30000
        )
        fits()
        panel = lab.locator(".detailCheck")
        panel.get_by_label("Detail width").fill("14")
        expect(panel.locator("svg rect")).to_have_count(196)
        exact("Area 2").click()
        expect(exact("Area 2")).to_have_attribute("aria-pressed", "true")
        exact("Add a name or date to this version").click()
        lab.locator("input[placeholder]:visible").last.fill("Milo")
        expect(lab.locator(".labOutput .labOutput")).to_be_visible()
        fits()
        exact("Quality report").click()
        oxs = download(exact("Export OXS"))
        assert b"<fullstitches>" in oxs
        grid = download(exact("Export DMC grid"))
        import hashlib

        print("Cat grid", hashlib.sha256(grid).hexdigest(), palettes.first.inner_text())
        assert len(grid.splitlines()) == 67
        assert (
            hashlib.sha256(grid).hexdigest()
            == "9c1024c1a30fb1ea21941bd41f77bbf056b8a6e94149c3d6a1579df95d66d27c"
        ), "DMC grid differs from the approved 100 × 67 cat fixture"
        visit()
        exact("Resume last draft").click()
        expect(palettes.first).to_contain_text("6700 stitches")
        upload.set_input_files(root / "images/chelsea.png")
        page.locator("#width").evaluate('el=>el.closest("details").open=true')
        page.locator("#first").fill("5")
        page.locator("#second").fill("9")
        page.locator("#count").fill("18")
        page.locator("[data-tool-primary=true]").first.click()
        expect(palettes.first).to_contain_text("5 colors")
        expect(palettes.last).to_contain_text("9 colors")
        fits()
        visit()
        exact("Repair a DMC chart").click()
        filelab = page.locator(".fileLab")
        filelab.locator("input[type=file]").first.set_input_files(
            {"name": "test.oxs", "mimeType": "application/xml", "buffer": oxs}
        )
        exact("Original").click()
        assert download(exact("Export DMC grid")) == grid
        filelab.get_by_label("Chart fabric count").select_option("18")
        filelab.get_by_label("Strands per stitch").select_option("4")
        edited = download(exact("Export OXS"))
        assert b'stitchesperinch="18"' in edited and b'strands="4"' in edited
        filelab.locator("input[type=file]").first.set_input_files(
            {"name": "test2.oxs", "mimeType": "application/xml", "buffer": edited}
        )
        expect(filelab.get_by_label("Chart fabric count")).to_have_value("18")
        expect(filelab.get_by_label("Strands per stitch")).to_have_value("4")
        exact("Original").click()
        assert download(exact("Export OXS")) == edited
        fits()
        assert not errors, errors
        print(
            "PASS upload, palettes, PDF, focus, budget, lettering, draft regeneration, OXS and CSV",
            flush=True,
        )
    finally:
        browser.close()


with sync_playwright() as p:
    for arg in sys.argv[1:] or ["chromium:320", "firefox:1280", "webkit:390"]:
        name, size = arg.split(":")
        test(getattr(p, name), int(size))
