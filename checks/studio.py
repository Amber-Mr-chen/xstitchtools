"""Run with Python, Playwright and Chromium after a production export. All requests are intercepted."""
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import os, re

root = Path(__file__).resolve().parents[1] / 'dist'
base = 'https://xstitchtools.online/'
requests, errors = [], []

def serve(route):
    u = urlsplit(route.request.url)
    if u.hostname != 'xstitchtools.online':
        requests.append(u.hostname)
        return route.fulfill(status=204)
    path = root / u.path.lstrip('/')
    if path.is_dir():
        path = path / 'index.html'
    if path.is_file():
        route.fulfill(path=path)
    else:
        route.fulfill(status=204)

with sync_playwright() as p, TemporaryDirectory() as work:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME_BIN'))
    for width in (320, 390, 768, 1440):
        page = browser.new_page(viewport={'width':width,'height':844},has_touch=width<800,is_mobile=width<600)
        page.route('**/*',serve)
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('dialog',lambda d:d.accept())
        page.set_default_timeout(7000)
        def go(path=''):
            page.goto(base+path)
            page.wait_for_timeout(550)
        def click(t):
            page.get_by_text(t,exact=True).first.click()
        def fit():
            assert page.evaluate('document.documentElement.scrollWidth')==width, page.url
        go(); fit()
        page.locator('.proof img[aria-hidden="false"]').evaluate('img=>img.decode()')
        drop = page.locator('.photo-drop').bounding_box()
        example = page.locator('.proof').bounding_box()
        assert drop['width'] >= min(1000,width*.8) and drop['height']>=240
        assert example['y'] > drop['y']+drop['height']
        click('24 colors')
        page.get_by_label('Slide to compare photo and stitches').fill('66')
        page.locator('.live-sample .sampleInfo',has_text='363 isolated').wait_for()
        click('18 ct');click('cm')
        assert '14.11 × 9.45 cm' in page.locator('.measurePanel').inner_text()
        requests.clear()
        click('Analytics settings'); click('Reject analytics');go()
        click('Try a sample photo');page.locator('.lens canvas').wait_for();fit()
        assert not any(re.search('clarity|google-analytics|plausible|googletagmanager',h) for h in requests)
        click('Full screen');page.get_by_label('Zoom in',exact=True).click();click('Close')
        click('Calculate fabric and thread');fit()
        assert '363 isolated' in page.locator('.versions [role=radio]').last.inner_text()
        stock=page.locator('.xsSupply input[aria-label^="Stock "]').first.get_attribute('aria-label')
        page.get_by_label(stock,exact=True).fill('0.5')
        page.locator('.xsSupply input[type=radio]').last.check()
        assert page.get_by_label(stock.replace('skeins','meters'),exact=True).input_value()=='4'
        page.locator('.xsSupply').get_by_label('Strands').select_option('4')
        page.locator('.xsSupply').get_by_label('Extra floss').select_option('40')
        page.wait_for_timeout(600);go();click('Resume last draft');click('Calculate fabric and thread')
        assert page.get_by_label(stock,exact=True).input_value()=='0.5'
        assert page.locator('.xsSupply').get_by_label('Strands').input_value()=='4'
        assert page.locator('.xsSupply').get_by_label('Extra floss').input_value()=='40'
        if width==390:
            page.get_by_label('Compare with',exact=True).select_option('Other palette')
            page.get_by_label('Comparison divider').fill('40')
            assert page.locator('.lens canvas').count()==2
            page.get_by_label('Compare with',exact=True).select_option('Off')
            click('Protect highlights & remove background');click('Pin contrast details')
            page.get_by_text(re.compile(r'Clear [1-9]\d* pins')).wait_for()
            click('Undo chart edit')
            click('Print settings & PDF preview');page.get_by_label('Paper',exact=True).select_option('Letter');click('Repeat DMC key')
            for layout in ['tiles','overlap','single']:
                page.get_by_label('Page layout').select_option(layout)
                with page.expect_download(timeout=20000) as d: click('Download symbol PDF')
                assert d.value.path().read_bytes().startswith(b'%PDF')
            click('Save pattern · On this device');page.get_by_label('Pattern name').first.fill('Cat');click('Save on this device')
            go('my-patterns/');click('Transfer library & stock')
            with page.expect_download() as library: click('Export library')
            library.value.save_as(Path(work)/'library.json')
            page.get_by_label('Import library').set_input_files(Path(work)/'library.json')
            page.get_by_text('Library imported.').wait_for()
            click('Plan floss across projects')
            assert page.locator('details').filter(has_text='Plan floss across projects').locator('input[type=checkbox]').count()==2
        if width==320:
            go()
            paths=page.locator('.guideLinks a').evaluate_all('links=>links.map(a=>a.pathname)')
            assert len(paths)==9
            for path in paths:
                go(path[1:]);fit();assert page.locator('h1').count()==1
        page.close()
        print(width,'OK')
    assert not errors,errors
    browser.close()
