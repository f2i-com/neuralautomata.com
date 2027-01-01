"""Check the live name-pair lab and both downloads in desktop and touch Chrome."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:4190").rstrip("/")
SOURCE = Path(__file__).resolve().parents[1]/"experiments/recall-nca-1.2"
SLUG = "recall-nca-one-two"


def check(browser, width, entry):
    touch = width <= 820
    page = browser.new_page(viewport={"width":width,"height":900},has_touch=touch)
    page.set_default_timeout(15000)
    errors = []
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda m:errors.append(m.text[:180]) if m.type=="error" else None)
    page.on("response",lambda r:errors.append((r.url,r.status)) if r.status>=400 else None)

    def press(selector):
        el = page.locator(selector)
        el.tap() if touch else el.click()

    def layout():
        page.evaluate("document.fonts.ready")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), (width,page.url)
        assert not errors, errors

    def exercise():
        page.wait_for_selector("#lab")
        layout()
        assert page.locator(".grid button").count()==64
        assert page.locator("#baseline .answer").inner_text().startswith("blue")
        assert page.locator("#shared .answer").inner_text().startswith("red")
        assert page.evaluate("""new Set(Array.from(document.querySelectorAll('#shared .prob'),
             bar => getComputedStyle(bar).getPropertyValue('--dot'))).size===4""")
        press("#ticks button:nth-child(12)")
        probabilities = page.locator("output").all_inner_texts()
        press("#ask1")
        assert probabilities==page.locator("output").all_inner_texts()
        press("#ticks button:last-child")
        assert page.inner_text("#shared .answer").startswith("blue")
        press("#swap")
        assert page.inner_text("#shared .answer").startswith("red")
        press("#reverse")
        assert page.inner_text("#shared .answer").startswith("red")
        press("#challenge")
        assert page.locator("#results tr").count()==8
        for model,title in [("shared","Shared bits"),("unique","Unequal codes")]:
            page.select_option("#code",model)
            assert title in page.inner_text("#score")
            assert page.locator("#results tr td:last-child .flag.wrong").count()==0
            layout()
        press("#help")
        assert "Unequal codes" in page.inner_text("#codeTitle")
        press("#guide button")
        press(".switch")
        assert "messages cut" in page.inner_text("#score")
        probabilities = page.locator("output").all_inner_texts()
        press("#ask1")
        assert probabilities==page.locator("output").all_inner_texts()
        press(".switch")
        layout()

    try:
        page.goto(BASE+entry)
        link = f'a[href*="experiments/{SLUG}/"]'
        page.wait_for_selector(link)
        layout()
        press(link)
        exercise()
        for ext,filename in [("csv","verified.csv"),("html","viewer/Recall NCA 1.2.html")]:
            with page.expect_download() as download:
                press(f'a[download][href$=".{ext}"]')
            assert download.value.path().read_bytes()==(SOURCE/filename).read_bytes()
        with TemporaryDirectory() as folder:
            offline = Path(folder)/"Recall NCA 1.2.html"
            download.value.save_as(offline)
            page.context.set_offline(True)
            page.goto(offline.as_uri())
            exercise()
        print("Passed",width,entry,"online and offline",flush=True)
    finally:
        page.close()


if __name__=="__main__":
    with sync_playwright() as api:
        chrome=api.chromium.launch(channel="chrome",headless=True)
        for width,entry in [(1366,"/"),(820,"/research/"),(375,"/experiments/"),(320,"/")]:
            check(chrome,width,entry)
        chrome.close()
