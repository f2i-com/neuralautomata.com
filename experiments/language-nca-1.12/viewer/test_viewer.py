"""Exercise the source and packed lab in a real browser without network access."""
import argparse
import json
from pathlib import Path


def check_size(page):
    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    width, available = page.evaluate("[innerWidth,document.documentElement.scrollWidth]")
    assert available <= width + 1, (width, available)
    overflow = page.eval_on_selector_all(
        ".panel,.row,.dialogue,.turn,#compose,.inputBox,.record,.claim,.question,#cells,.choices,.controls,.responses,dialog[open],.proposed",
        "nodes=>nodes.filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.id||n.className)")
    assert not overflow, (width, overflow)


def exercise(page, browser, preview):
    click = page.click
    read = page.inner_text

    def raw():
        return json.loads(page.text_content("#image"))

    def events():
        return page.evaluate("async data=>(await XDB18.apply(data,[])).events", raw())

    def decoder():
        return json.loads(page.text_content("#decision"))

    def claims(*expected):
        got = decoder()["claims"]
        assert [c["status"] for c in got] == list(expected), decoder()
        for j, c in enumerate(got):
            assert c["index"] == j
            if c["status"] == "ASK":
                assert c["question"] and c["question"] in read("#clarify")
                assert page.locator(f'[data-index="{j}"]').count() == 3
        return got

    def expect_answer(answer):
        assert read("#answer") == answer, (answer, read("#answer"), read("#reply"))
        assert page.is_hidden("#notice"), read("#notice")

    def answer(index, key):
        before = raw()
        click(f'[data-index="{index}"][data-answer="{key}"]')
        assert raw() == before

    def no_review():
        assert page.is_disabled("#commit")
        page.dispatch_event("#commit", "click")
        assert page.is_hidden("#review")

    def review(options):
        before = raw()
        assert page.is_enabled("#commit"), (decoder(), read("#reason"))
        click("#commit")
        page.wait_for_selector("#review[open]")
        assert raw() == before
        assert page.text_content("#reviewReport") == decoder()["text"]
        assert page.locator("#reviewList input").count() == options
        assert page.is_disabled("#approve")
        page.dispatch_event("#approve", "click")
        assert raw() == before and page.is_visible("#review")
        check_size(page)

    def write(*indices, options=None):
        prev = raw()
        review(options or len(indices))
        for i in indices:
            page.check(f'[data-choose="{i}"]')
        assert page.is_enabled("#approve") and raw() == prev
        click("#approve")
        count = prev["count"] + len(indices)
        page.wait_for_function("n=>Number(document.querySelector('#count').textContent)===n", arg=count)
        assert raw()["count"] == count
        no_review()

    page.wait_for_selector("#lab")
    page.evaluate("document.fonts.ready")
    assert "Live" in read("#status")
    assert page.evaluate("document.images[0].naturalWidth > 0")
    assert page.evaluate('Array.from(document.fonts).every(f=>f.status==="loaded")')
    check_size(page)
    expect_answer("Perth")
    initial = raw()
    assert read("#count") == "3" and initial["count"] == 3
    assert page.locator("#trace b").all_text_contents() == ["Alice", "Perth"]
    def routes(*expected):
        got = decoder()["routes"]
        assert [r["kind"] for r in got] == list(expected), decoder()
        assert page.locator("#turns .type").count() == len(expected)
        assert len(got) == len(decoder()["turns"])

    def send(text, enter=False):
        before = raw()
        page.fill("#report", text)
        no_review()
        assert page.is_enabled("#send")
        if enter:
            page.press("#report", "Enter")
        else:
            click("#send")
        assert page.input_value("#report") == ""
        assert decoder()["turns"][-1] == text
        assert raw() == before

    a, b = claims("REVIEW", "ASK")
    routes("FACT", "FACT", "CHAT", "FOLLOWUP")
    assert a["candidate"] == ["WRITE", "S0", "P2", "city", "Sydney"]
    assert b["candidate"] == ["WRITE", "S0", "P2", "colour", "red"]
    assert [a["initial"], b["initial"]] == ["REVIEW", "REVIEW"]
    assert b["later"] == 3
    assert "Alice" in b["question"] and "red" in b["question"]
    assert "colour" in read('[data-claim="1"] .quote').lower()
    assert decoder()["text"] == "\n".join(decoder()["turns"])
    no_review()
    if preview:
        page.screenshot(path=preview, full_page=True)
    click("#guide")
    click("#done")
    click("#names")
    assert page.locator("#people div").count() == 12
    click("#registry button")
    click("#inspect summary")
    assert page.locator("#routeScores .scoreBox").count() == 4
    click("#inspect summary")

    # Different people sharing a field, object or grammatical role.
    click("[data-preset=field]")
    c, d = claims("REVIEW", "ASK")
    assert "Dana" in d["question"] and "Hobart" in d["question"]
    click("[data-preset=roles]")
    c, d = claims("REVIEW", "ASK")
    assert "Dana" in d["question"] and "Vera" in d["question"]
    page.select_option("#more", "object")
    c, d = claims("REVIEW", "ASK")
    assert "Alice" in d["question"] and "Vera" in d["question"]
    page.select_option("#more", "switch")
    first, second = claims("ASK", "REVIEW")
    assert "Alice" in first["question"] and "Sydney" in first["question"]
    answer(0, "yes")
    assert page.is_enabled("#commit")
    # Speaker, date, turn and follow-up edits invalidate all earlier confirmations.
    page.select_option("#source", "S1")
    no_review()
    assert not page.locator('.responses [aria-pressed="true"]').count()
    answer(0, "yes")
    page.fill("#year", "2021")
    no_review()
    answer(0, "yes")
    page.fill("#turn2", "Thanks again.")
    no_review()
    answer(0, "yes")
    send("Thanks for waiting.")
    no_review()
    claims("ASK", "REVIEW")
    assert not page.locator('.responses [aria-pressed="true"]').count()
    answer(0, "yes")
    click('[aria-label="Remove turn 5"]')
    no_review()
    answer(0, "yes")
    page.fill("#turn3", "")
    no_review()
    page.fill("#turn3", "A" * 181)
    no_review()
    page.fill("#report", "B" * 181)
    assert page.is_disabled("#send") and page.is_visible("#composeHint")
    page.fill("#report", "")
    page.focus("#turn3")
    page.keyboard.press("Enter")
    assert page.evaluate("document.activeElement.id") == "report"
    page.select_option("#more", "both")
    claims("ASK", "ASK")
    answer(0, "yes")
    no_review()
    answer(1, "no")
    review(1)
    assert "Sydney" in read("#reviewList") and "likes red" not in read("#reviewList")
    page.check('[data-choose="0"]')
    # A late edit during the final review cannot commit stale approvals.
    page.eval_on_selector("#year", """n=>{n.value='2019';n.dispatchEvent(new Event('input'))}""")
    assert page.is_hidden("#review")
    page.dispatch_event("#approve", "click")
    no_review()
    assert raw() == initial
    answer(0, "unsure")
    answer(1, "no")
    no_review()
    assert raw() == initial
    page.select_option("#more", "aside")
    claims("REVIEW", "REVIEW")
    routes("FACT", "FACT", "CHAT")
    review(2)
    click("#review .actions [data-close]")
    assert raw() == initial

    # A second follow-up can add doubt but cannot confirm a prior question.
    click("[data-preset=person]")
    send("I can confirm both facts.")
    c, d = claims("REVIEW", "ASK")
    assert d["later"] == 3
    send("I am unsure about Alice’s city.")
    c, d = claims("ASK", "ASK")
    assert c["later"] == 5 and d["later"] == 3
    no_review()
    click("#newChat")
    send("Where does Alice live?")
    routes("QUESTION")
    claims()
    no_review()
    send("Alice lives in Perth.")
    send("Alice lives in Sydney.")
    claims()
    no_review()
    assert decoder()["reason"] and raw() == initial

    # Build a conversation without message-type selectors. Check that the reader
    # cannot see a proposed update, even if a question appears in the middle.
    click("#newChat")
    assert page.locator("#turns .turn").count() == 0
    no_review()
    send("Alice lives in Sydney.", enter=True)
    routes("FACT")
    claims("REVIEW")
    send("Where does Alice live?")
    routes("FACT", "QUESTION")
    expect_answer("Perth")
    assert page.input_value("#question") == "Where does Alice live?"
    click('[data-date="2017"]')
    click("#turns .route button")
    assert page.input_value("#question") == "Where does Alice live?"
    send("Alice likes red.", enter=True)
    send("Thanks for waiting.")
    send("I am unsure about Alice’s colour.", enter=True)
    routes("FACT", "QUESTION", "FACT", "CHAT", "FOLLOWUP")
    c, d = claims("REVIEW", "ASK")
    assert d["later"] == 4
    assert c["turn"] == 0 and d["turn"] == 2
    no_review()
    answer(1, "unsure")
    review(1)
    assert "Perth" in read("#reviewList") and "Sydney" in read("#reviewList")
    click("#review .actions [data-close]")
    assert raw() == initial
    write(0)
    expect_answer("Sydney")
    assert page.is_disabled("#turn0") and page.is_disabled("#send")
    assert page.is_disabled("#source") and page.is_disabled("#year")
    assert events()[-1]["action"] == a["candidate"]
    assert events()[-1]["text"] == decoder()["text"]
    page.fill("#question", "What colour does Alice like?")
    click("#submit")
    expect_answer("Unknown")
    click('[data-date=""]')
    expect_answer("Sydney")
    click('[data-date="2017"]')
    expect_answer("Perth")
    click('[data-date="2019"]')
    expect_answer("Sydney")
    # Confirm one delayed claim, skipping the eligible direct statement.
    click("[data-preset=person]")
    answer(1, "yes")
    write(1, options=2)
    confirmed = events()[-1]
    assert confirmed["action"] == b["candidate"]
    assert b["question"] in confirmed["text"] and "Yes" in confirmed["text"]
    assert confirmed["text"].startswith(decoder()["text"])
    start, end = confirmed["spans"]["value"]
    assert confirmed["text"][start:end] == "red"
    page.fill("#question", "What colour does Alice like?")
    click("#submit")
    expect_answer("red")
    click('[data-date=""]')
    click("#viewLog")
    assert page.locator(".record .active").count() == 4
    assert page.locator(".record .replaced").count() == 1
    assert "Yes" in read("#records")
    before = raw()
    assert [e["seq"] for e in events()] == list(range(1, 6))
    click("#raw summary")
    assert raw() == before
    if browser in ("chrome", "chromium"):
        with page.expect_download() as download:
            click("#save")
        assert json.loads(download.value.path().read_text(encoding="utf8")) == before
        assert download.value.suggested_filename == "language-1.12.xdb.json"
    click('[aria-label="Replay record 4"]')
    assert page.locator("#writeIndex option").count() == 5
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
    click("#newChat")
    page.fill("#year", "42")
    no_review()
    page.select_option("#more", "clear")
    page.fill("#turn0", "Alice lives in Darwin.")
    page.fill("#year", "2014")
    write(0, options=2)
    expect_answer("Sydney")
    page.select_option("#more", "clear")
    page.fill("#turn0", "Alice lives in Darwin.")
    page.select_option("#source", "S1")
    page.fill("#year", "2022")
    write(0, options=2)
    expect_answer("Conflict")
    click('[data-date="2017"]')
    expect_answer("Darwin")
    page.fill("#question", "As of 1988, where does Alice live?")
    click("#submit")
    expect_answer("Unknown")
    click("[data-view=grid]")
    assert page.is_hidden("#cellControls")
    click("#return")
    click('[data-date=""]')
    for width in (1141, 1024, 821, 390, 320):
        page.set_viewport_size({"width": width, "height": 800})
        page.select_option("#more", "both")
        check_size(page)
        answer(0, "yes")
        answer(1, "yes")
        review(2)
        click("#review .actions [data-close]")
        click("#inspect summary")
        check_size(page)
        click("#inspect summary")
        click("[data-view=ledger]")
        check_size(page)
        click("[data-view=grid]")
        check_size(page)
        click("#return")

    click("#viewLog")
    click("#clear")
    click("#confirm [data-close]")
    assert raw()["count"] == 7
    click("#clear")
    click("#proceed")
    page.wait_for_selector("#experiment")
    assert raw()["count"] == 0
    expect_answer("Unknown")
    no_review()
    page.select_option("#more", "clear")
    claims("REVIEW", "REVIEW")
    write(0, 1)
    assert [r["action"] for r in events()] == [a["candidate"], b["candidate"]]
    page.fill("#question", "Where does Alice live?")
    click("#submit")
    expect_answer("Sydney")
    click("[data-preset=person]")
    answer(1, "yes")
    click("#reset")
    click("#proceed")
    page.wait_for_function("()=>Number(document.querySelector('#count').textContent)===3")
    expect_answer("Perth")
    no_review()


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
