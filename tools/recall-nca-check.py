"""Check the published ZIPP page and the same model in the main SoftN directory."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:4190").rstrip("/")
SLUG = "recall-nca-one"
APP = Path(__file__).resolve().parents[1]/"experiments/recall-nca-1.0/web/recall-nca-1.0.softn"


def expose(route):
    # Like recall-check.py, inspect the host's closed shadow root. The app runs unmodified.
    original = route.fetch()
    script = original.text().replace("const root=app.shadowRoot", "const root=window.ncaRoot=app.shadowRoot")
    route.fulfill(response=original, body=script)


def check(browser, width, guest):
    page = browser.new_page(viewport={"width":width,"height":860},has_touch=width<600)
    page.set_default_timeout(15000)
    errors = []
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda m:errors.append(m.text[:150]) if m.type=="error" else None)
    page.on("response",lambda r:errors.append((r.url,r.status)) if r.status>=400 else None)

    def get(selector):
        return page.evaluate_handle("s=>(window.ncaRoot||document).querySelector(s)",selector).as_element()

    def press(selector):
        el = get(selector)
        el.tap() if width<600 else el.click()

    def wait(selector,text):
        page.wait_for_function("([s,t])=>(window.ncaRoot||document).querySelector(s)?.textContent.includes(t)",
                               arg=[selector,text])

    def fit():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert page.evaluate("""() => {
          const root=(window.ncaRoot||document).querySelector('.nca');
          return root.scrollWidth<=root.clientWidth+1;
        }""")

    try:
        if guest:
            page.route("**/player.js*",expose)
            page.goto(BASE+"/softn/")
            page.locator("[data-catalogue] input").fill("Recall NCA 1.0")
            page.locator('[data-id="'+SLUG+'"]').click()
            page.wait_for_selector('#guest[data-running="'+SLUG+'"]')
            page.wait_for_function("window.ncaRoot?.querySelector('#dot.ready')")
        else:
            page.goto(BASE+"/experiments/"+SLUG+"/")
            page.wait_for_selector("#dot.ready")
        wait("#backend","SoftN · Local" if guest else "ZIPP · WASM")
        fit()
        with page.expect_download() as file:
            page.locator('a[download][href*="'+SLUG+'.softn"]').click()
        assert file.value.path().read_bytes()==APP.read_bytes()
        baseline = get("#comparison").text_content()
        assert "Red" in baseline
        press("#tokens button:nth-child(6)")
        wait("#count","6 / 8")
        press("#interrupted")
        wait("#change","Interrupted")
        press("#clearFast")
        wait("#change","Processing grid cleared")
        press("#damage")
        wait("#change","4 cells targeted")
        press("#sleep")
        wait("#change","One sleep cycle")
        press("#step")
        wait("#count","7 / 8")
        press("#step")
        wait("#count","8 / 8")
        after = get("#comparison").text_content()
        press("#benchmarksTab")
        wait("#studyResult","0.69 points")
        wait("#rows","Interrupted dual")
        fit()
        assert not errors, errors
        print("Passed",width,"SoftN" if guest else "ZIPP",flush=True)
        return baseline,after
    finally:
        page.close()


if __name__=="__main__":
    with sync_playwright() as api:
        chrome = api.chromium.launch(channel="chrome",headless=True)
        results = [check(chrome,width,guest) for width in (1366,375,320) for guest in (False,True)]
        chrome.close()
        assert len(set(results))==1, results
