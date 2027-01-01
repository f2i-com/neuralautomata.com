"""Check the live corrections lab and both downloads in desktop and touch Chrome."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:4190").rstrip("/")
SOURCE = Path(__file__).resolve().parents[1]/"experiments/recall-nca-1.3"
SLUG = "recall-nca-one-three"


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
        assert page.locator(".cell").count()==32
        assert page.inner_text("#answer").startswith("green")
        assert [s.strip()[0] for s in page.locator("#comparison strong").all_text_contents()]==["r","g"]
        press("#facts li:nth-child(2) .num")
        assert page.inner_text("#clock")=="Tick 6/21"
        press("#next")
        assert page.inner_text("#clock")=="Tick 7/21"
        press("#last")
        page.select_option("#query","1")
        assert page.inner_text("#answer").startswith("blue")
        page.select_option("#mode","cut")
        assert page.locator("#bars output").all_text_contents()==["25.0%"]*4
        press("#everyone")
        assert page.is_visible("#tieNotice")
        assert page.locator("#results tr").count()==3
        press("#results tr:first-child button")
        page.select_option("#mode","clear")
        assert page.input_value("#gap")=="6"
        assert page.inner_text("#answer").startswith("red")
        page.select_option("#model","reset")
        assert page.inner_text("#answer").startswith("green")
        assert page.inner_text("#clock")=="Tick 27/27"
        press("#slow button:last-child")
        assert "Reader" in page.inner_text("#inspection")
        page.select_option("#mode","normal")
        press("#edit")
        page.fill("#text","Jude likes blue. Will likes red. Maya likes green. Jude likes gold.")
        press("#compose button[type=submit]")
        page.select_option("#query","15")
        assert page.inner_text("#answer").startswith("gold")
        assert page.inner_text("#expected")=="gold"
        layout()
        page.select_option("#preset","long")
        assert page.locator("#facts li").count()==48
        assert page.is_disabled("#add")
        press("#everyone")
        assert page.locator("#results tr").count()==16
        layout()
        press("#review .close")
        press("#help")
        assert page.is_visible("#guide")
        press("#guide .close")
        layout()

    try:
        page.goto(BASE+entry)
        link = f'a[href*="experiments/{SLUG}/"]'
        page.wait_for_selector(link)
        layout()
        press(link)
        exercise()
        for ext,filename in [("csv","challenge.csv"),("html","viewer/Recall NCA 1.3.html")]:
            with page.expect_download() as download:
                press(f'a[download][href$=".{ext}"]')
            assert download.value.path().read_bytes()==(SOURCE/filename).read_bytes()
        with TemporaryDirectory() as folder:
            offline = Path(folder)/"Recall NCA 1.3.html"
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
