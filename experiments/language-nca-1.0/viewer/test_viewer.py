"""Test hosted navigation, controls, downloads and the offline model."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
PORTABLE = HERE / "Language NCA 1.0.html"
SLUG = "language-nca-one"
PAGES = {1366: "/", 820: "/research/", 375: "/experiments/", 320: "/"}


def check(browser, base, width, capture=False, offline_only=False):
    errors = []
    touch = width <= 820
    result = []

    def new(offline):
        p = browser.new_page(viewport={"width": width, "height": 900},
                             reduced_motion="reduce", has_touch=touch, offline=offline)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("response", lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
        p.on("console", lambda m: errors.append(m.text[:180]) if m.type == "error" else None)
        if offline:
            p.on("request", lambda r: errors.append(r.url) if r.url.startswith("http") else None)
        p.set_default_timeout(30000)
        return p

    def press(selector):
        target = page.locator(selector)
        target.tap() if touch else target.click()

    def layout():
        page.evaluate("document.fonts.ready")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (page.url, width)
        assert not page.is_visible("#notice"), page.inner_text("#notice")
        overflow = page.evaluate("""Array.from(document.querySelectorAll('#lab *'))
            .filter(x=>x.clientWidth && x.scrollWidth>x.clientWidth+3)
            .map(x=>[x.id,x.className,x.scrollWidth-x.clientWidth])""")
        assert not overflow, (width, overflow)
        assert not errors, errors

    def wait():
        page.wait_for_selector("#status.ready, #notice:not([hidden])")
        layout()

    def shot(filename):
        if capture and not width < 1000:
            page.evaluate("window.scrollTo(0,0)")
            page.screenshot(path=str(HERE / (filename + ".png")), full_page=True)

    def run():
        wait()
        assert page.locator("#lab").is_visible()
        question = "Where does the person Lance trusts live?"
        assert page.input_value("#question") == question
        frozen = page.locator("#digests dd").nth(1).text_content()
        assert frozen and frozen != "—"
        # Match what the interface displays to the real model, even if the model errs.
        expected = page.evaluate("""() => ['Perth','Hobart',null].map(city=>{
          const r=window.LNCA.run({subject:'Lance',target:'Alice',city,ticks:7,disputed:false});
          return [r.exact.reply,r.grid.reply,r.frozen,r.digest];
        })""")
        for index,selector in enumerate([None,"#change","#remove","#restore"]):
            if selector:
                page.locator(selector).press("Enter")
                wait()
            exact, grid, checksum, digest = expected[index % 3]
            assert page.inner_text("#reply") == exact
            assert page.locator("#gridCard dd").last.inner_text() == grid
            assert page.locator("#digests dd").nth(1).text_content() == checksum == frozen
            assert page.locator("#digests dd").nth(2).text_content() == digest
            assert page.input_value("#question") == question
            if index == 0:
                shot("preview")
        assert page.locator("#restore").is_disabled()
        press("[data-mode=grid]")
        assert page.inner_text("#reply") == expected[0][1]
        press("[data-mode=exact]")
        press("#dispute")
        wait()
        assert page.locator("#claims .record").count() == 3
        press("#showEvidence")
        layout()
        if not offline_only and not page.url.startswith(("file:", "about:")):
            with page.expect_download() as event:
                press("#save")
            record = json.loads(event.value.path().read_text(encoding="utf8"))
            assert record["input"]["disputed"] and record["result"]["frozen"] == frozen
        press("#evidence .back")
        press("#restore")
        wait()
        press("#names")
        page.fill("#subject","Maël")
        page.fill("#target","Davi")
        press("#rename button")
        wait()
        assert "Maël" in page.input_value("#question")
        assert "Davi" in page.inner_text("#notes")
        page.fill("#question","Who does Maël trust?")
        page.locator("#question").press("Enter")
        wait()
        assert page.input_value("#question") == "Who does Maël trust?"
        press("#default")
        wait()
        press("#seeGrid")
        layout()
        assert page.locator("#cells button").count() == 16
        assert page.locator("#channels li").count() == 32
        page.locator("#cells button").first.press("Space")
        assert page.inner_text("#cellName") == "Row 1, column 1"
        numbers = page.inner_text("#channels")
        page.select_option("#range","1")
        assert page.inner_text("#channels") == numbers
        page.select_option("#range","0.15")
        for ticks in [1,4,14,7]:
            page.select_option("#ticks", str(ticks))
            wait()
            assert page.locator("#cells i").count() == 512
        assert page.is_visible("#timeline")
        page.locator("#frame").press("Home")
        assert page.input_value("#frame") == "0"
        press("#play")
        expect(page.locator("#frame")).not_to_have_value("0")
        if page.inner_text("#play") == "Pause":
            press("#play")
        shot("grid")
        press("[data-view=language]")
        layout()
        original = page.inner_text("#changedText")
        press("#swapWords")
        assert original != page.inner_text("#changedText")
        press("#seeScaling")
        layout()
        assert page.locator("#runs .run").count() >= 7
        labels = page.evaluate("""() => window.LNCA.summary.flatMap(r => ['exact','grid'].map(k =>
            Number.isFinite(r[k]) ? (r[k]*100).toFixed(1)+'%' : '—'))""")
        assert sorted(labels) == sorted(page.locator(".scaleLine small").all_text_contents())
        if labels:
            page.locator("#runs summary").first.press("Enter")
            assert page.locator("#runs details[open] dd").count() == 4
            layout()
        press("#guide")
        page.locator("#help").wait_for()
        page.keyboard.press("Escape")
        page.locator("#help").wait_for(state="hidden")
        layout()
        result.append(expected)

    with TemporaryDirectory() as d:
        path = PORTABLE
        if not offline_only:
            page = new(False)
            try:
                page.goto(base + PAGES.get(width,"/"))
                layout()
                press('a[href*="experiments/' + SLUG + '/"]')
                run()
                with page.expect_download() as download:
                    press('a[download][href$="' + SLUG + '.html"]')
                path = Path(d) / PORTABLE.name
                download.value.save_as(path)
                assert path.read_bytes() == PORTABLE.read_bytes()
            finally:
                page.close()
        page = new(True)
        try:
            if browser.browser_type.name == "webkit":
                page.set_content(path.read_text(encoding="utf8"))
            else:
                page.goto(path.as_uri())
            run()
        finally:
            page.close()
    assert all(row == result[0] for row in result)
    print("Passed",browser.browser_type.name,width,"offline" if offline_only else "hosted and offline",
          [row[:2] for row in result[0]],flush=True)


def regression(browser, base):
    errors = []
    page = browser.new_page(viewport={"width": 390, "height": 860}, has_touch=True)
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("response",lambda r: errors.append((r.url,r.status)) if r.status >= 400 else None)
    page.goto(base + "/")
    links = page.locator('a[href*="experiments/recall-nca-one"]').evaluate_all("ls=>ls.map(a=>a.href)")
    assert len(set(links)) == 12, links
    for n,url in zip(range(11,-1,-1),dict.fromkeys(links)):
        page.goto(url)
        page.wait_for_selector("#lab" if n else "#experimentTab")
        page.evaluate("document.fonts.ready")
        assert page.title().startswith(f"Recall NCA 1.{n} "),page.title()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),page.url
        assert not errors,errors
    page.close()
    print("Passed 12 previous Recall demos at 390 px",flush=True)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--base",default="http://127.0.0.1:4190")
    p.add_argument("--width",nargs="+",type=int,default=list(PAGES))
    p.add_argument("--browser",choices=["chrome","chromium","firefox","webkit"],default="chrome")
    p.add_argument("--executable")
    p.add_argument("--capture",action="store_true")
    p.add_argument("--offline",action="store_true")
    p.add_argument("--regression",action="store_true")
    args = p.parse_args()
    with sync_playwright() as api:
        kind = api.chromium if args.browser == "chrome" else getattr(api,args.browser)
        config = {"channel": "chrome"} if args.browser == "chrome" else {}
        if args.executable:
            config["executable_path"] = args.executable
        browser = kind.launch(headless=True,**config)
        try:
            if args.regression:
                regression(browser,args.base.rstrip("/"))
            for width in args.width:
                check(browser,args.base.rstrip("/"),width,args.capture,args.offline)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
