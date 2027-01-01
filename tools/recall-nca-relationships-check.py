"""Check the live relationships lab and both downloads in desktop and touch Chrome."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:4190").rstrip("/")
SOURCE = Path(__file__).resolve().parents[1]/"experiments/recall-nca-1.4"
SLUG = "recall-nca-one-four"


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
        def answer(value):
            assert page.inner_text("#answer").startswith(value)
            assert page.inner_text("#expected")==value
            assert page.locator("#answer .right").count()==1

        page.wait_for_selector("#lab")
        layout()
        assert page.locator(".cell").count()==32
        answer("Conflict")
        assert page.locator("#sources strong").all_text_contents()==["Maya","Bill"]
        press("#sources .source:first-child button")
        assert page.inner_text("#clock")=="Tick 1/13"
        press("#next")
        assert page.inner_text("#clock")=="Tick 2/13"
        press("#last")
        for mode in ("cut","erase"):
            page.select_option("#mode",mode)
            assert page.inner_text("#answer").startswith("Unknown")
            assert page.inner_text("#expected")=="Conflict"
        page.select_option("#mode","normal")
        press("#turns li:last-child .utter")
        page.select_option("#target","2")
        press("#apply")
        answer("Maya")
        press("#add")
        page.select_option("#act","2")
        assert not page.is_visible("#target")
        press("#apply")
        answer("Maya")
        assert page.locator("#sources strong").all_text_contents()==["Retracted","Maya"]
        press("#noise")
        assert page.locator("#turns li").count()==15
        answer("Maya")
        page.select_option("#preset","relations")
        press("#check")
        assert page.inner_text("#score")=="4 of 4 final answers correct."
        assert page.locator("#results td:last-child").all_text_contents()==["gold","Noor","Tess","Will"]
        assert page.locator("#results td:nth-child(2) .right").count()==4
        layout()
        press("#results tr:last-child button")
        answer("Will")
        page.select_option("#preset","unknown")
        answer("Unknown")
        page.select_option("#preset","long")
        assert page.locator("#turns li").count()==96
        assert page.is_disabled("#add") and page.is_disabled("#noise")
        assert page.inner_text("#clock")=="Tick 103/103"
        answer("Hugo")
        press("#showAll")
        assert page.locator("#allBars output").count()==22
        layout()
        press("#all .close")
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
        for ext,filename in [("csv","challenge.csv"),("html","viewer/Recall NCA 1.4.html")]:
            with page.expect_download() as download:
                press(f'a[download][href$=".{ext}"]')
            assert download.value.path().read_bytes()==(SOURCE/filename).read_bytes()
        with TemporaryDirectory() as folder:
            offline = Path(folder)/"Recall NCA 1.4.html"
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
