"""Exercise both entry points on a real browser with all network access blocked."""
import argparse
import json
from pathlib import Path


def check_size(page):
    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    width, page_width = page.evaluate("[innerWidth, document.documentElement.scrollWidth]")
    assert page_width <= width + 1, (width, page_width)
    if page.is_visible("#experiment"):
        overflow = page.eval_on_selector_all(
            "#nodes .node",
            """nodes => nodes.filter(node => {
                const rect = node.getBoundingClientRect(),
                      map = document.getElementById('map').getBoundingClientRect()
                return rect.left < map.left || rect.right > map.right ||
                       rect.top < map.top || rect.bottom > map.bottom
            }).map(n => n.innerText)""")
        assert not overflow, (width, overflow)


def check_answers(page, answer, n):
    answers = page.locator(".reader strong").all_text_contents()
    assert len(answers) == 3 and answers[:2] == [answer, answer], answers
    assert page.inner_text("#currentAnswer") == answers[1]
    assert page.inner_text("#priorAnswer") == answers[2]
    assert page.locator("#nodes button").count() == n, (answer, n)
    assert page.is_hidden("#notice"), page.inner_text("#notice")


def exercise(page, browser, preview):
    click = page.click
    txt = page.inner_text
    page.wait_for_selector("#lab", timeout=15000)
    page.evaluate("document.fonts.ready")
    assert "Live" in txt("#status")
    assert page.evaluate("document.images[0].naturalWidth > 0")
    assert page.evaluate('Array.from(document.fonts).every(f=>f.status==="loaded")')
    check_size(page)
    check_answers(page, "Perth", 6)
    if preview:
        page.screenshot(path=preview, full_page=True)
    click("#guide")
    assert page.is_visible("#help")
    page.keyboard.press("Escape")
    assert page.is_hidden("#help")
    records = page.text_content("#reports")
    original_path = page.text_content("#currentPath")
    for key, phrase in [("original", "Where does"), ("city", "the home city of"),
                        ("living", "currently living?"), ("home", "call home?")]:
        click(f'[data-form="{key}"]')
        assert phrase in page.input_value("#question")
        assert page.text_content("#reports") == records
        assert page.text_content("#currentPath") == original_path
        check_answers(page, "Perth", 6)
    click('[data-form="original"]')
    assert txt("#priorAnswer") == "Perth"
    for n in [2, 3, 4, 5, 6]:
        click(f'[data-depth="{n}"]')
        check_answers(page, "Perth", n)
        assert txt("#readLabel").endswith(f"{n} of {n}")
        click("#missing")
        stop = (n - 1) // 2 + 1
        check_answers(page, "Unknown", stop)
        click("#disputed")
        check_answers(page, "Conflict", stop)
        assert "Jin" in txt("#readNote")
        click("#disputed")
    click("#city")
    check_answers(page, "Hobart", 6)
    click("#reroute")
    check_answers(page, "Sydney", 6)
    click("#city")
    check_answers(page, "Sydney", 6)
    click("#play")
    page.wait_for_function("document.querySelector('#readLabel').textContent.includes('2 of 6')")
    click("#play")
    click('[data-step="0"]')
    assert "Dana" in txt("#reply")
    click("#next")
    assert "Mara" in txt("#reply")
    click("#prev")
    assert "Dana" in txt("#reply")
    click("#viewFacts")
    assert page.is_visible("#evidence") and "Lance trusts Dana" in txt("#reports")
    assert page.locator("#reports li").count() == 11
    assert page.locator("#decisions .emitted").count() == 7
    assert page.locator("#decisions .target").count() == 1
    click('[data-decoder="oldDecisions"]')
    assert "STOP" in txt("#decisions")
    click('[data-decoder="decisions"]')
    assert "target" in txt("#decisions")
    assert txt("#plan").startswith("Lance")
    click("#back")
    click("#viewGrid")
    assert page.locator("#cells button").count() == 16
    assert "Otis lives in Sydney" in txt("#probe")
    assert float(txt("#se")) > 0
    assert float(txt("#nw")) > 0
    click('[data-signal="pulses"]')
    assert float(txt("#nw")) == 0 and float(txt("#se")) > 0
    click('[data-signal="frames"]')
    click("#tickBack")
    assert float(txt("#se")) == 0
    click("#tickNext")
    page.press("#tick", "Home")
    assert "1 of 7" in txt("#clock")
    click("#cells button:first-child")
    assert float(txt("#nw")) > 0 and float(txt("#se")) == 0
    assert "Row 1" in txt("#where")
    assert page.locator("#history span").count() == 7
    click("#tickPlay")
    page.wait_for_function("document.querySelector('#clock').textContent.includes('7 of 7')")
    click("#return")
    click("#reset")
    page.fill("#question", "Who does Lance trust?")
    assert page.is_visible("#draft")
    click("#city")
    assert page.input_value("#question") == "Who does Lance trust?"
    click("#city")
    page.press("#question", "Enter")
    check_answers(page, "Alice", 1)
    assert page.is_hidden("#draft")
    page.fill("#question", "Where does Vera live?")
    click("#submit")
    check_answers(page, "Perth", 1)
    page.fill("#question", "???")
    click("#submit")
    check_answers(page, "Unknown", 0)
    assert page.is_disabled("#play")
    page.fill("#question", "?" * 100)
    click("#submit")
    assert page.is_visible("#notice")
    click("#default")
    check_answers(page, "Perth", 6)
    if browser == "chrome":
        with page.expect_download() as download:
            click("#save")
        saved = json.loads(download.value.path().read_text(encoding="utf8"))
        assert saved["input"]["depth"] == 6 and saved["result"]["grid"]["answer"] == "Perth"
        assert saved["wording"] == "home" and saved["input"]["question"] == page.input_value("#question")
    click('[data-form="original"]')
    click("#middle")
    assert "trusts helps follows" in page.input_value("#question")
    records = page.text_content("#reports")
    for verb, city in [("helps", "Perth"), ("trusts", "Hobart"), ("follows", "Sydney")]:
        click(f'[data-verb="{verb}"]')
        assert f"trusts {verb} follows" in page.input_value("#question")
        assert page.text_content("#reports") == records
        assert page.locator(".reader strong").all_text_contents() == [city, city, city, "Darwin"]
        assert page.locator("#nodes button").count() == 4
        assert txt("#shortResult") == "Darwin"
    click("#viewFacts")
    assert txt("#plan") == txt("#oldPlan") and txt("#shortPlan") != txt("#oldPlan")
    click("#back")
    page.fill("#question", "Where does Mara live?")
    click("#submit")
    assert "Darwin" in txt("#reply")
    click("#default")
    for width in [1100, 980, 880, 750, 600, 412, 375, 320]:
        page.set_viewport_size({"width": width, "height": 820})
        check_size(page)
    click("#direction")
    assert page.input_value("#question") == "Who trusts Alice?"
    check_answers(page, "Lance", 1)
    assert page.is_visible("#scope") and page.is_hidden("#wording")
    prompts = [
        ("active", "Who does Alice trust?", "Dana", 1),
        ("passive", "Who is trusted by Alice?", "Dana", 1),
        ("where", "Where does the person Alice follows live?", "Darwin", 2),
        ("home", "What city does the person Alice follows call home?", "Darwin", 2),
        ("inverse", "Who trusts Alice?", "Lance", 1),
    ]
    for key, question, answer, n in prompts:
        click(f'[data-example="{key}"]')
        assert page.input_value("#question") == question
        check_answers(page, answer, n)
        check_size(page)
    click("#plural")
    assert page.locator(".reader strong").all_text_contents()[:2] == ["Lance, Orla"] * 2
    assert sorted(page.locator("#nodes button").all_text_contents()) == ["Lance", "Orla"]
    assert "1 of 1" in txt("#readLabel") and "Jin" in txt("#readNote")
    assert "trusted by" in txt("#currentPath")
    for width in [375, 560, 820, 960, 1220]:
        page.set_viewport_size({"width": width, "height": 820})
        check_size(page)
    click("#viewFacts")
    assert "Orla trusts Alice" in txt("#reports") and "inverse:trusts" in txt("#plan")
    click("#back")
    click('[data-example="active"]')
    check_answers(page, "Dana", 1)
    click("#plural")
    page.fill("#question", "Who trusts Alice?")
    click("#submit")
    check_answers(page, "Lance", 1)
    click("#linked")
    click('[data-depth="6"]')
    for width in [1100, 980, 880, 750, 600, 412, 375, 320]:
        page.set_viewport_size({"width": width, "height": 820})
        check_size(page)
    click("#disputed")
    check_size(page)
    check_answers(page, "Conflict", 3)
    for view in ["grid", "evidence", "experiment"]:
        click(f'[data-view="{view}"]')
        check_size(page)


def main():
    from playwright.sync_api import sync_playwright

    from pack import HERE, OUT, render

    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--browser", choices=["chrome", "chromium", "webkit", "firefox"], default="chromium")
    cli.add_argument("--executable", type=Path, help="Custom Playwright browser executable")
    cli.add_argument("--capture", action="store_true", help="Save a new preview.png")
    args = cli.parse_args()
    assert OUT.read_bytes() == render(), "Rebuild the offline file with python viewer/pack.py"
    with sync_playwright() as pw:
        kind = pw.chromium if args.browser == "chrome" else getattr(pw, args.browser)
        params = {}
        if args.executable:
            params["executable_path"] = str(args.executable)
        elif args.browser == "chrome":
            params["channel"] = "chrome"
        browser = kind.launch(**params)
        try:
            for path in [HERE / "index.html", OUT]:
                # WebKit blocks file URLs in its offline emulation. Abort HTTP(S) directly.
                page = browser.new_page(viewport={"width": 1366, "height": 960}, offline=args.browser != "webkit")
                page.route("http**", lambda route: route.abort())
                errors, external = [], []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.on("request", lambda req: external.append(req.url) if req.url.startswith("http") else None)
                page.set_default_timeout(10000)
                page.goto(path.as_uri())
                if path == OUT:
                    exercise(page, args.browser, HERE / "preview.png" if args.capture else None)
                else:
                    page.wait_for_selector("#lab")
                    check_answers(page, "Perth", 6)
                assert not errors and not external, (errors, external)
                page.close()
                print(args.browser, path.name, "OK", flush=True)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
