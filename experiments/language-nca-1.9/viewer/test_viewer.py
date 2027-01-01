"""Exercise the source and packed lab in a real browser without network access."""
import argparse
import json
from pathlib import Path


def check_size(page):
    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    width, page_width = page.evaluate("[innerWidth, document.documentElement.scrollWidth]")
    assert page_width <= width + 1, (width, page_width)
    overflow = page.eval_on_selector_all(
        ".panel,.row,.map,.inputBox,.record,.node,#direction,#cells,.choices,.controls,#scope,.scope,dialog[open]",
        "nodes=>nodes.filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.id||n.className)")
    assert not overflow, (width, overflow)


def exercise(page, browser, preview):
    click = page.click
    read = page.inner_text

    def raw():
        return json.loads(page.text_content("#image"))

    def decoder():
        return json.loads(page.text_content("#decision"))

    def evidence():
        return json.loads(page.text_content("#detailDecision"))

    def expect_answer(answer):
        assert read("#answer") == answer, (answer, read("#answer"), read("#reply"))
        assert page.is_hidden("#notice"), read("#notice")

    def write(count):
        assert page.is_enabled("#commit"), decoder()
        old = raw()
        click("#commit")
        page.wait_for_selector("#review[open]")
        assert raw() == old
        assert read("#reviewReport") == decoder()["text"]
        check_size(page)
        click("#approve")
        page.wait_for_function("n=>Number(document.querySelector('#count').textContent)===n", arg=count)
        assert page.is_disabled("#commit")
        assert raw()["count"] == count

    page.wait_for_selector("#lab")
    page.evaluate("document.fonts.ready")
    assert "Live" in read("#status")
    assert page.evaluate("document.images[0].naturalWidth > 0")
    assert page.evaluate('Array.from(document.fonts).every(f=>f.status==="loaded")')
    check_size(page)
    expect_answer("Perth")
    assert read("#count") == "3" and raw()["count"] == 3
    assert page.locator("#trace b").all_text_contents() == ["Alice", "Perth"]
    city = ["WRITE", "S0", "P2", "city", "Sydney"]
    assert decoder()["oldAction"] == city and decoder()["action"] is None
    scores = decoder()["scores"]
    assert abs(sum(scores[key] for key in ("clear", "qualified", "aside", "source")) - 1) < 1e-7
    assert abs(scores["assertion"] - scores["clear"] - scores["aside"]) < 1e-7
    assert read("#phrase .person") == "Alice" and read("#phrase .value") == "Sydney"
    assert page.is_disabled("#commit") and read("#verdict") == "No write"
    assert page.locator(".scope.qualified.selected").count() == 1
    assert not evidence()["required"] and page.is_hidden("#evidence")
    if preview:
        page.screenshot(path=preview, full_page=True)
    initial = raw()
    click("#guide")
    click("#done")
    click("#names")
    assert page.locator("#people div").count() == 12
    click("#registry button")
    click("[data-preset=record]")
    assert decoder()["action"] == city
    click("[data-preset=source]")
    assert decoder()["action"] is None and page.is_disabled("#commit")
    assert page.locator(".scope.source.selected").count() == 1
    page.select_option("#more", "blocked")
    assert decoder()["approved"] and decoder()["kind"] == "aside"
    assert decoder()["action"] == ["WRITE", "S0", "P2", "colour", "red"]
    assert evidence()["required"] and not evidence()["allow"] and not evidence()["found"]
    assert evidence()["span"] is None and page.is_disabled("#commit")
    assert read("#verdict") == "Proposed write" and read("#evidenceStatus") == "Write blocked"
    page.dispatch_event("#commit", "click")
    assert raw() == initial and page.is_hidden("#review")
    expect_answer("Perth")
    click("[data-preset=aside]")
    assert decoder()["action"] == city
    assert page.locator(".scope.aside.selected").count() == 1
    assert evidence()["required"] and evidence()["allow"] and evidence()["found"]
    assert evidence()["span"] == [13, 19]
    assert read("#phrase .detailSpan") == read("#evidenceBody mark") == "street"
    assert raw() == initial
    click("#commit")
    assert read("#reviewEvidence mark") == "street"
    assert "Perth" in read("#reviewPrior") and "Sydney" in read("#reviewNext")
    click("#review .actions [data-close]")
    assert raw() == initial
    write(4)
    expect_answer("Sydney")
    page.select_option("#more", "passive")
    assert decoder()["action"] == ["WRITE", "S0", "P7", "trusts", "P9"]
    assert read("#phrase .person") == "Lance" and read("#phrase .value") == "Dana"
    click("#reverse")
    assert decoder()["action"] == ["WRITE", "S0", "P9", "trusts", "P7"]
    click("#reverse")
    write(5)
    expect_answer("Darwin")
    before = raw()
    click("[data-preset=qualified]")
    assert not decoder()["approved"] and decoder()["action"] is None
    assert read("#verdict") == "No write" and page.is_disabled("#commit")
    assert raw() == before
    expect_answer("Darwin")

    # Cutoff applies to both hops, including superseded records.
    for date, answer in [("2017", "Perth"), ("2019", "Sydney"), ("2023", "Darwin"), ("", "Darwin")]:
        click(f'[data-date="{date}"]')
        expect_answer(answer)
    page.fill("#question", "Who does Lance trust as of 2019?")
    page.press("#question", "Enter")
    expect_answer("Alice")
    click("#viewLog")
    assert page.locator(".record .replaced").count() == 1
    assert page.locator(".record .later").count() == 1
    assert page.locator(".record button:disabled").count() == 1
    assert page.locator(".record .active").count() == 3
    click("#raw summary")
    assert raw() == before
    restored = page.evaluate("async image=>(await XDB18.apply(image,[])).events", before)
    assert [e["seq"] for e in restored] == [1, 2, 3, 4, 5]
    assert restored[-1]["action"] == ["WRITE", "S0", "P7", "trusts", "P9"]
    assert restored[-2]["year"] == 2018 and restored[-1]["year"] == 2022
    if browser in ("chrome", "chromium"):
        with page.expect_download() as download:
            click("#save")
        assert json.loads(download.value.path().read_text(encoding="utf8")) == before
        assert download.value.suggested_filename == "language-1.9.xdb.json"
    click('[aria-label="Replay record 4"]')
    assert page.locator("#writeIndex option").count() == 4
    assert "Replaces #1" in read("#revision")
    assert float(read("#se")) > .8
    click("#tickBack")
    assert float(read("#se")) == 0
    click("[data-signal=frames]")
    assert float(read("#se")) > .8
    click("#cells button:first-child")
    assert "Row 1" in read("#where")
    click("#tickPlay")
    page.wait_for_function("()=>document.querySelector('#tick').value==='7'")
    click("#return")
    click('[data-date=""]')

    # Insert an older record, then a same-year revision. Another source conflicts.
    page.fill("#year", "42")
    assert page.is_disabled("#commit")
    page.fill("#report", "Dana lives in Hobart.")
    page.fill("#year", "2014")
    write(6)
    expect_answer("Hobart")
    click('[data-date="2019"]')
    expect_answer("Sydney")
    click('[data-date=""]')
    page.fill("#year", "2014")
    page.fill("#report", "Dana lives in Sydney.")
    write(7)
    expect_answer("Sydney")
    page.select_option("#source", "S1")
    page.fill("#report", "Dana lives in Perth.")
    write(8)
    expect_answer("Conflict")
    page.select_option("#more", "job")
    assert decoder()["action"] == ["WRITE", "S0", "P2", "job", "teacher"]
    write(9)
    page.fill("#question", "What is Alice’s job?")
    click("#submit")
    expect_answer("teacher")
    click('[data-date=""]')
    page.select_option("#more", "retract")
    assert decoder()["action"] == ["RETRACT", "S0", "P7", "trusts", "Unknown"]
    write(10)
    expect_answer("Unknown")
    click('[data-date="2017"]')
    expect_answer("Perth")
    click('[data-date=""]')
    page.fill("#question", "As of 1988, where does Alice live?")
    click("#submit")
    expect_answer("Unknown")
    click("[data-view=grid]")
    assert page.is_hidden("#cellControls")
    click("#return")
    click('[data-date=""]')

    for width in (1141, 1024, 821, 390, 320):
        page.set_viewport_size({"width": width, "height": 800})
        check_size(page)
        page.select_option("#more", "blocked")
        check_size(page)
        assert page.is_disabled("#commit")
        click("[data-preset=aside]")
        check_size(page)
        click("#commit")
        check_size(page)
        click("#review .actions [data-close]")
        click("[data-view=ledger]")
        check_size(page)
        click("[data-view=grid]")
        check_size(page)
        click("#return")

    click("#viewLog")
    click("#clear")
    click("#confirm [data-close]")
    assert raw()["count"] == 10
    click("#clear")
    click("#proceed")
    page.wait_for_selector("#experiment")
    assert raw()["count"] == 0
    expect_answer("Unknown")
    page.fill("#report", "Alice is an artist.")
    write(1)
    page.fill("#question", "What is Alice’s job?")
    click("#submit")
    expect_answer("artist")
    assert read("#reply") == "Alice works as an artist."
    assert "as an artist" in read("#trace")
    click("#reset")
    click("#proceed")
    page.wait_for_function("()=>Number(document.querySelector('#count').textContent)===3")
    expect_answer("Perth")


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
        elif args.browser in ("firefox", "webkit"):
            exe = Path(kind.executable_path)
            if not exe.is_file():
                repo = next((p for p in exe.parents if p.name.startswith(args.browser+"-")), None)
                if repo:
                    alternatives = sorted(repo.parent.glob(args.browser+"-*/"+exe.relative_to(repo).as_posix()))
                    if alternatives:
                        # WebKit's remote protocol is tightly coupled to Playwright.
                        target = int(repo.name.split("-")[-1])
                        if args.browser == "webkit":
                            def distance(path):
                                build = path.relative_to(repo.parent).parts[0]
                                return abs(int(build.split("-")[-1]) - target)
                            executable = min(alternatives, key=distance)
                        else:
                            executable = alternatives[-1]
                        params["executable_path"] = str(executable)
                        print("Using installed", executable, flush=True)
        browser = kind.launch(**params)
        try:
            for path in [HERE / "index.html", OUT]:
                # WebKit blocks file URLs in its offline emulation. Abort HTTP(S) directly.
                page = browser.new_page(viewport={"width": 1366, "height": 960}, offline=args.browser != "webkit")
                page.route("http**", lambda route: route.abort())
                errors, external = [], []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.on("request", lambda req: external.append(req.url) if req.url.startswith("http") else None)
                page.set_default_timeout(20000)
                page.set_default_navigation_timeout(60000)
                page.goto(path.as_uri())
                exercise(page, args.browser, HERE / "preview.png" if args.capture and path == OUT else None)
                assert not errors and not external, (errors, external)
                page.close()
                print(args.browser, path.name, "OK", flush=True)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
