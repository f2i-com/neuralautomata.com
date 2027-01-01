"""Exercise the published Recall NCA 1.1 viewer and its offline download."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:4190").rstrip("/")
SOURCE = Path(__file__).resolve().parents[1] / "experiments/recall-nca-1.1"
SLUG = "recall-nca-one-one"


def check(browser, width, entry):
    page = browser.new_page(viewport={"width":width,"height":900},has_touch=width<650)
    page.set_default_timeout(15000)
    errors = []
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda m:errors.append(m.text[:150]) if m.type=="error" else None)
    page.on("response",lambda r:errors.append((r.url,r.status)) if r.status>=400 else None)

    def press(selector):
        button = page.locator(selector)
        button.tap() if width<650 else button.click()

    def layout():
        page.evaluate("document.fonts.ready")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), (width,page.url)
        assert not errors, errors

    try:
        page.goto(BASE+entry)
        link = f'a[href*="experiments/{SLUG}/"]'
        page.wait_for_selector(link)
        layout()
        press(link)
        page.wait_for_selector("#lab")
        layout()
        assert page.locator("#grid button").count()==16
        assert page.locator("#model option").count()==5
        assert page.locator("#example option").count()==7
        press("#strip button:nth-child(12)")
        assert float(page.inner_text("#effect"))==0
        press("#step")
        assert float(page.inner_text("#effect"))>0
        press("#askB")
        assert page.inner_text("#askB") in page.inner_text("#question")
        press("label.cut")
        assert "Links cut" in page.inner_text("#reach") and float(page.inner_text("#effect"))==0
        press('[aria-controls="results"]')
        assert "94.4%" in page.inner_text("#scores") and "86.1%" in page.inner_text("#memoryScores")
        assert "62.3%" in page.inner_text("#results")
        layout()
        press('[aria-controls="guide"]')
        layout()
        for ext,original in [("csv","summary.csv"),("html","viewer/Recall NCA 1.1.html")]:
            with page.expect_download() as capture:
                press(f'a[download][href$=".{ext}"]')
            assert capture.value.path().read_bytes()==(SOURCE/original).read_bytes()
        with TemporaryDirectory() as folder:
            offline = Path(folder)/capture.value.suggested_filename
            assert offline.suffix==".html"
            capture.value.save_as(offline)
            page.context.set_offline(True)
            page.goto(offline.as_uri())
            page.wait_for_selector("#lab")
            press("#strip button:nth-child(7)")
            assert "At input" in page.inner_text("#reach")
            layout()
        print("Passed",width,entry,"and standalone",flush=True)
    finally:
        page.close()


if __name__=="__main__":
    with sync_playwright() as api:
        chrome=api.chromium.launch(channel="chrome",headless=True)
        for width,entry in [(1366,"/"),(820,"/research/"),(375,"/experiments/"),(320,"/")]:
            check(chrome,width,entry)
        chrome.close()
