"""Exercise the source and packed lab in a real browser without network access."""
import argparse
import json
from pathlib import Path


def check_size(page):
    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    width, available = page.evaluate("[innerWidth,document.documentElement.scrollWidth]")
    assert available <= width + 1, (width, available)
    overflow = page.eval_on_selector_all(
        ".panel,.row,.dialogue,.turn,#compose,.inputBox,.record,.claim,.question,#cells,.choices,.controls,.responses,dialog[open],.proposed,.comparison,.changeValues",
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

    def reset():
        click("#reset")
        click("#proceed")
        page.wait_for_function("()=>Number(document.querySelector('#count').textContent)===3")
        expect_answer("Perth")
        assert events() == first

    def summary():
        a, = claims("REVIEW")
        routes("CORRECTION")
        assert a["mode"] == "correction"
        assert a["candidate"] == ["WRITE", "S0", "P2", "city", "Sydney"]
        assert a["previous"]["seq"] == 1 and a["previous"]["year"] == 2012
        assert a["previous"]["action"][-1] == "Perth"
        assert read(".beforeValue strong") == "Perth" and read(".afterValue strong") == "Sydney"
        assert "Mia" in read(".changeMeta") and "Alice" in read(".changeMeta")
        return a

    # The draft never changes the current two-read answer.
    a = summary()
    first = events()
    if preview:
        page.screenshot(path=preview, full_page=True)
    click("#guide")
    click("#done")
    click("#names")
    assert page.locator("#people div").count() == 12
    click("#registry button")
    click("#inspect summary")
    assert page.locator("#routeScores .scoreBox").count() == 1
    assert "XDB #1" in read("#scores")
    click("#inspect summary")
    review(1)
    assert "Perth" in read("#reviewList") and "Sydney" in read("#reviewList")
    click("#review .actions [data-close]")
    assert raw() == initial
    review(1)
    page.check('[data-choose="0"]')
    # A late edit while the confirmation dialog is open invalidates its choices.
    page.eval_on_selector("#year", """n=>{n.value='2019';n.dispatchEvent(new Event('input'))}""")
    assert page.is_hidden("#review")
    page.dispatch_event("#approve", "click")
    assert raw() == initial

    # Perth is already stored. Reversing the replacement must never offer Sydney.
    click("[data-preset=correction]")
    page.fill("#turn0", "Replace Sydney with Perth.")
    claims()
    no_review()
    expect_answer("Perth")
    assert "replacement direction" in read("#reason") and raw() == initial

    # Doubt about an existing record asks for clarification but never appends a
    # duplicate fact, a replacement or a retraction, whatever the reply.
    click("[data-preset=check]")
    c, = claims("ASK")
    assert c["mode"] == "check" and c["previous"]["seq"] == 1
    assert "Alice" in c["question"] and "Perth" in c["question"]
    for key in ("yes", "unsure", "no"):
        answer(0, key)
        no_review()
        expect_answer("Perth")
    assert "correction" in read("#reason").lower()
    click("[data-preset=unrelated]")
    routes("CHAT")
    claims()
    assert page.locator(".responses button").count() == 0
    no_review()
    assert raw() == initial

    # The same pending claim is preserved in both conversations.
    page.select_option("#more", "aside")
    routes("FACT", "CHAT")
    n, = claims("REVIEW")
    page.select_option("#more", "prior")
    routes("FACT", "FOLLOWUP")
    p, c = claims("REVIEW", "ASK")
    assert p["candidate"] == n["candidate"] and c["mode"] == "check"
    no_review()
    answer(1, "yes")
    review(1)
    assert "Orla" in read("#reviewList") and "Alice" not in read("#reviewList")
    click("#review .actions [data-close]")
    assert raw() == initial

    # A doubtful replacement needs an explicit Yes first.
    page.select_option("#more", "tentative")
    t, = claims("ASK")
    assert t["mode"] == "correction" and t["candidate"] == a["candidate"]
    for key in ("no", "unsure"):
        answer(0, key)
        no_review()
    answer(0, "yes")
    assert page.is_enabled("#commit")
    page.fill("#year", "2021")
    no_review()
    assert not page.locator('.responses [aria-pressed="true"]').count()
    answer(0, "yes")
    page.fill("#turn0", "Alice might live in Sydney. ")
    no_review()
    assert raw() == initial

    click("[data-preset=correction]")
    summary()
    write(0)
    expect_answer("Sydney")
    assert page.is_disabled("#turn0") and page.is_disabled("#send")
    assert page.is_disabled("#source") and page.is_disabled("#year")
    saved = events()
    assert saved[-1]["action"] == a["candidate"]
    assert saved[-1]["text"].startswith(decoder()["text"])
    assert [r["action"] for r in saved[:-1]] == [r["action"] for r in first]
    click('[data-date="2017"]')
    expect_answer("Perth")
    click('[data-date="2019"]')
    expect_answer("Sydney")
    click('[data-date=""]')
    click("#viewLog")
    assert page.locator(".record .active").count() == 3
    assert page.locator(".record .replaced").count() == 1
    before = raw()
    assert [e["seq"] for e in events()] == list(range(1, 5))
    click("#raw summary")
    assert raw() == before
    if browser in ("chrome", "chromium"):
        with page.expect_download() as download:
            click("#save")
        assert json.loads(download.value.path().read_text(encoding="utf8")) == before
        assert download.value.suggested_filename == "language-1.13.xdb.json"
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
    click("[data-preset=check]")
    c, = claims("ASK")
    assert "Sydney" in c["question"] and c["previous"]["seq"] == 4
    page.fill("#year", "2017")
    c, = claims("ASK")
    assert "Perth" in c["question"] and c["previous"]["seq"] == 1
    page.select_option("#source", "S1")
    assert all(not x.get("previous") for x in decoder()["claims"])
    no_review()
    assert before == raw()

    click("[data-preset=correction]")
    page.fill("#year", "2017")
    no_review()
    assert before == raw()

    # Another speaker's statement is independent and can cause a conflict.
    click("#newChat")
    page.select_option("#source", "S1")
    page.fill("#year", "2022")
    send("Alice lives in Hobart.", enter=True)
    n, = claims("REVIEW")
    assert n["mode"] == "new" and not n.get("previous")
    write(0)
    expect_answer("Conflict")
    assert [e["action"][1] for e in events()] == ["S0"] * 4 + ["S1"]
    click('[data-date="2019"]')
    expect_answer("Sydney")
    click('[data-date=""]')
    click("#newChat")
    send("Where does Alice live?")
    routes("QUESTION")
    claims()
    no_review()
    expect_answer("Conflict")
    page.fill("#question", "As of 1988, where does Alice live?")
    click("#submit")
    expect_answer("Unknown")
    click("[data-view=grid]")
    assert page.is_hidden("#cellControls")
    click("#return")
    reset()

    # The stored evidence must include the literal name and proposed value,
    # even when the new sentence only mentions a distinctive earlier value.
    page.select_option("#more", "short")
    summary()
    write(0)
    expect_answer("Sydney")
    e = events()[-1]
    assert "Alice" in e["text"] and e["text"].startswith(decoder()["text"])
    start, end = e["spans"]["value"]
    assert e["text"][start:end] == "Sydney"
    reset()
    page.select_option("#more", "tentative")
    answer(0, "yes")
    write(0)
    expect_answer("Sydney")
    e = events()[-1]
    assert t["question"] in e["text"] and "Yes" in e["text"]
    reset()

    # Pending conversation, explicit exclusions and selectively saving facts.
    page.select_option("#more", "roles")
    c, d = claims("REVIEW", "ASK")
    assert "Dana" in d["question"] and "Vera" in d["question"]
    page.select_option("#more", "both")
    claims("ASK", "ASK")
    page.fill("#turn2", "I am unsure about both facts.")
    c, d = claims("ASK", "ASK")
    assert c["mode"] == d["mode"] == "new"
    answer(0, "yes")
    no_review()
    answer(1, "no")
    review(1)
    assert "Sydney" in read("#reviewList") and "likes red" not in read("#reviewList")
    click("#review .actions [data-close]")
    page.select_option("#more", "person")
    c, d = claims("REVIEW", "ASK")
    routes("FACT", "FACT", "CHAT", "FOLLOWUP")
    assert d["later"] == 3 and "Orla" in d["question"] and "red" in d["question"]
    answer(1, "yes")
    page.select_option("#source", "S1")
    no_review()
    assert not page.locator('.responses [aria-pressed="true"]').count()
    answer(1, "yes")
    send("Thanks for waiting.")
    no_review()
    answer(1, "yes")
    click('[aria-label="Remove turn 5"]')
    no_review()
    answer(1, "yes")
    page.fill("#turn3", "")
    no_review()
    page.fill("#turn3", "A" * 181)
    no_review()
    page.fill("#report", "B" * 181)
    assert page.is_disabled("#send") and page.is_visible("#composeHint")
    page.fill("#report", "")
    page.fill("#year", "42")
    no_review()
    assert events() == first
    page.select_option("#more", "question")
    routes("FACT", "QUESTION", "FACT", "FOLLOWUP")
    expect_answer("Unknown")
    c, d = claims("REVIEW", "ASK")
    answer(1, "yes")
    write(1, options=2)
    e = events()[-1]
    assert e["action"] == d["candidate"] and "Yes" in e["text"]
    expect_answer("Unknown")
    page.fill("#question", "What colour does Orla like?")
    click("#submit")
    expect_answer("red")

    for width in (1141, 1024, 821, 390, 320):
        page.set_viewport_size({"width": width, "height": 800})
        click("[data-preset=correction]")
        check_size(page)
        review(1)
        click("#review .actions [data-close]")
        click("#inspect summary")
        check_size(page)
        click("#inspect summary")
        click("[data-preset=check]")
        check_size(page)
        click("[data-view=ledger]")
        check_size(page)
        click("[data-view=grid]")
        check_size(page)
        click("#return")

    click("#viewLog")
    click("#clear")
    click("#confirm [data-close]")
    assert raw()["count"] == 4
    click("#clear")
    click("#proceed")
    page.wait_for_selector("#experiment")
    assert raw()["count"] == 0
    expect_answer("Unknown")
    no_review()
    send("Alice lives in Sydney.")
    send("Alice likes red.")
    x, y = claims("REVIEW", "REVIEW")
    write(0, 1)
    assert [r["action"] for r in events()] == [x["candidate"], y["candidate"]]
    page.fill("#question", "Where does Alice live?")
    click("#submit")
    expect_answer("Sydney")
    reset()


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
                page.set_default_timeout(30000)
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
