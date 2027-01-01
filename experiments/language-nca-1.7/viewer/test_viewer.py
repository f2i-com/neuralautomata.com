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
    assert len(answers) == 4 and answers[:2] == [answer, answer], answers
    assert page.inner_text("#currentAnswer") == answers[1]
    assert page.inner_text("#priorAnswer") == answers[2]
    assert page.inner_text("#literalAnswer") == answers[3]
    assert page.locator("#nodes button").count() == n, (answer, n)
    assert page.is_hidden("#notice"), page.inner_text("#notice")


def replay_checks(page):
    """The cutoff applies before writing and last-write wins is per source."""
    output = page.evaluate("""() => {
      const reg = {Lance:'P7', Alice:'P2', Dana:'P9'};
      const event = (year, value, source='Mia') =>
        ({year,source,person:'Lance',field:'trusts',value});
      const inputs = [event(2018,'Alice'), event(2001,'Alice'), event(2001,'Dana'),
                      event(2015,'Alice','Jin'), event(2022,'Dana','Jin')];
      const plan = {person:'Lance',fields:['trusts']};
      return [1999,2001,2010,2015,2018,null].map(year=>{
        const r = Reason17.replay(inputs,reg,year);
        const grid = Lab12.read(plan,true,reg,r.grid,r.claims);
        const exact = Lab12.read(plan,false,reg,r.grid,r.claims);
        const last = Lab12.read(plan,false,reg,r.grid,r.latestClaims);
        return [grid.answer, exact.answer, last.answer, r.grid.updates, r.writes.map(w=>w.id)];
      });
    }""")
    ids = [1, 2, 3, 0, 4]
    for row, count, expected in zip(output, (0, 2, 2, 3, 4, 5),
                                    ("Unknown", "Dana", "Dana", "Conflict", "Alice", "Conflict"), strict=True):
        assert row == [expected, expected, "Conflict", 7*16*count, ids[:count]], row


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
    assert "2012" in txt("#reply") and "Perth" in txt("#reply")
    assert txt("#priorAnswer") == "Unsupported" and txt("#literalAnswer") == "Hobart"
    assert "2019" in txt("#numbers .identifier") and "2012" in txt("#numbers .year")
    assert txt("#thisPair").endswith("4/4") and txt("#oldPair").endswith("2/4")
    assert "2 later reports excluded" in txt("#counts")
    original = page.input_value("#question")
    records = page.locator("#reports .reportText").all_text_contents()
    assert len(records) == 16
    assert page.locator("#reports .future").count() == 2
    assert page.locator("#reports .superseded").count() == 1
    assert page.locator("#reports .active").count() == 13
    assert page.locator("#writeIndex option").count() == 14

    if browser in ("chrome", "chromium"):
        with page.expect_download() as download:
            click("#save")
        saved = json.loads(download.value.path().read_text(encoding="utf8"))
        d = saved["result"]
        assert d["year"] == 2012 and d["question"] == original and d["grid"] == d["exact"]
        assert [n["kind"] for n in d["numbers"]] == ["identifier", "year"]
        assert len(d["writes"]) == 14 and d["probe"]["value"] == "Perth"
        assert len(d["comparisons"]) == 15 and d["support"] >= d["threshold"]
        assert [r["reference"]["year"] for r in saved["comparison"]] == [2012, None, 2012, None]
        assert all(r["current"]["pass"] for r in saved["comparison"])

    # An ID can be the same four digits as the year. Change each independently.
    page.select_option(".numberControl.id select", "2012")
    assert "2012" in txt("#numbers .identifier") and "2012" in txt("#numbers .year")
    check_answers(page, "Perth", 6)
    page.select_option(".numberControl.year select", "2019")
    check_answers(page, "Hobart", 6)
    assert "2012" in txt("#numbers .identifier") and "2019" in txt("#numbers .year")
    page.select_option(".numberControl.year select", "1987")
    check_answers(page, "Unknown", 1)
    assert page.locator("#reports .future").count() == len(records)
    click('[data-view="grid"]')
    assert page.is_hidden("#cellControls") and txt("#clock") == "No writes"
    click("#return")
    click("#reset")
    for year, answer, first in [(2004, "Darwin", "Alice"), (2012, "Perth", "Alice"),
                                (2017, "Hobart", "Dana"), (2022, "Sydney", "Dana"),
                                ("Latest", "Sydney", "Dana")]:
        click(f'[data-year="{year}"]')
        assert page.locator("#reports .reportText").all_text_contents() == records
        check_answers(page, answer, 6)
        assert first in txt('#nodes [data-step="0"]')
        assert str(year) in txt("#currentTime") and str(year) in txt("#mapTitle")
        assert "ticket 2019" in page.input_value("#question")
    assert page.locator(".numberControl.year").count() == 0
    click('[data-year="2012"]')
    assert page.input_value("#question") == original

    click("#whyOrder")
    assert page.is_visible("#order") and "15 comparisons" in txt("#cycleNote")
    assert page.locator(".rankRow").count() == 6 and "trusts" in txt(".rankRow:first-child")
    assert page.locator("#votes .win").count() == 5
    assert "accepts" in txt("#verdict")
    click(".rankRow:last-child")
    assert page.locator("#votes .win").count() == 0
    click("#inspectWords")
    assert page.is_visible("#evidence") and "2012" in txt("#historyNote")
    assert txt("#plan") == txt("#reference")
    assert page.locator("#numberScores .numberRow").count() == 2
    assert page.locator("#decisions .target").count() == 1
    click('[data-decoder="oldDecisions"]')
    assert "earlier decoder" in txt("#decisionHint")
    click('[data-decoder="decisions"]')
    assert "prefix" in txt("#decisions")
    click("#reports .superseded .date")
    assert page.is_visible("#grid") and "Darwin" in txt("#probe")
    page.select_option("#writeIndex", "13")
    assert "Perth" in txt("#probe") and "Darwin" in txt("#revision")
    assert page.locator("#cells button").count() == 16
    assert float(txt("#se")) > 0 and float(txt("#nw")) == 0
    click("#tickBack")
    assert float(txt("#se")) == 0
    click("#tickNext")
    page.press("#tick", "Home")
    assert "1 of 7" in txt("#clock")
    click("#cells button:first-child")
    assert float(txt("#nw")) > 0 and float(txt("#se")) == 0
    assert "Row 1" in txt("#where") and page.locator("#history span").count() == 7
    click('[data-signal="frames"]')
    # At tick 1 the corner still contains the previous report.
    assert float(txt("#se")) > 0
    click("#tickPlay")
    page.wait_for_function("document.querySelector('#clock').textContent.includes('7 of 7')")
    click("#return")
    click("#guide")
    assert page.is_visible("#help")
    page.keyboard.press("Escape")
    assert page.is_hidden("#help")

    click("#play")
    page.wait_for_function("document.querySelector('#readLabel').textContent.includes('2 of 6')")
    click("#play")
    click('[data-step="0"]')
    assert "Alice" in txt("#reply")
    click("#next")
    assert "Orla" in txt("#reply")
    click("#prev")
    assert "Alice" in txt("#reply")
    click('[data-reader="literal"]')
    assert "Hobart" in txt("#reply")
    click('[data-reader="old"]')
    assert page.is_visible("#noRead") and "Unsupported" in txt("#reply")
    click("#inspectPair")
    click('[data-pair="1"]')
    check_answers(page, "Sydney", 6)
    assert txt("#priorAnswer") == "Sydney" and "Latest" in txt("#snapshot")
    click('[data-wording="2"]')
    check_answers(page, "Perth", 6)
    assert "as of 2012" in page.input_value("#question").lower() and not page.locator(".numberControl.id").count()
    click('[data-wording="3"]')
    check_answers(page, "Sydney", 6)
    assert page.locator(".numberControl").count() == 0

    for form in ("slip", "request", "dossier", "ticket"):
        click(f'[data-form="{form}"]')
        check_answers(page, "Perth", 6)
        assert txt("#thisPair").endswith("4/4")
        assert "2019" in txt("#numbers .identifier") and "2012" in txt("#numbers .year")
        if form == "request":
            click('[data-wording="1"]')
            check_answers(page, "Sydney", 6)
            assert txt("#priorAnswer") == "Unsupported"

    for n in (3, 4, 5, 6):
        click(f'[data-depth="{n}"]')
        check_answers(page, "Perth", n)
        ids = page.locator(".token").evaluate_all("nodes => nodes.map(n => Number(n.dataset.read))")
        assert ids == [1, 0, *range(2, n)]
        click('.token[data-read="0"]')
        assert "Alice" in txt("#reply")
        click('.token[data-read="1"]')
        assert "Orla" in txt("#reply")
    support = txt("#supportScore")
    click("#city")
    check_answers(page, "Hobart", 6)
    click("#city")
    click("#reroute")
    check_answers(page, "Perth", 6)
    assert page.locator("#reports .future").count() == 3
    click('[data-year="2022"]')
    check_answers(page, "Sydney", 6)
    click('[data-year="2024"]')
    check_answers(page, "Perth", 6)
    click('[data-year="2012"]')
    click("#missing")
    check_answers(page, "Unknown", 3)
    click("#disputed")
    check_answers(page, "Conflict", 3)
    assert "Jin" in txt("#readNote") and txt("#supportScore") == support
    assert page.get_attribute("#missing", "aria-pressed") == "false"
    click("#reset")

    # Questions typed here have no supplied plan, year or expected answer.
    click("#editQuestion")
    page.fill("#question", "Who does Lance trust as of 2012?")
    click("#city")
    assert page.input_value("#question") == "Who does Lance trust as of 2012?"
    click("#city")
    page.press("#question", "Enter")
    check_answers(page, "Alice", 1)
    assert page.is_hidden("#wordingDetails") and page.is_hidden("#wording")
    assert page.is_hidden("#referenceBlock") and not page.is_visible("#years button")
    click("#whyOrder")
    assert page.locator(".rankRow").count() == 1 and page.locator(".vote").count() == 0
    click("#backOrder")
    for question, answer in [("Who does Lance trust?", "Dana"),
                             ("Where does Vera live as of 2004?", "Darwin"),
                             ("Where does Vera live?", "Perth")]:
        click("#editQuestion")
        page.fill("#question", question)
        click("#submit")
        check_answers(page, answer, 1)
    click("#editQuestion")
    page.fill("#question", "As of 2012 and as of 2017, who does Lance trust?")
    click("#submit")
    check_answers(page, "Unsupported", 0)
    assert "single" in txt("#stopDetail")
    click("#editQuestion")
    page.fill("#question", "Where does Alex live?")
    click("#submit")
    assert txt("#currentAnswer") in {"No plan", "Unsupported"} and page.is_visible("#noRead")
    click("#editQuestion")
    page.fill("#question", "A" * 41)
    click("#submit")
    assert page.is_visible("#notice")
    page.press("#question", "Escape")
    assert page.is_hidden("#ask")
    click("#default")
    check_answers(page, "Perth", 6)
    for width in [1100, 980, 880, 750, 600, 412, 375, 320]:
        page.set_viewport_size({"width": width, "height": 820})
        check_size(page)
    click("#disputed")
    check_size(page)
    check_answers(page, "Conflict", 3)
    for view in ["order", "grid", "evidence", "experiment"]:
        click(f'[data-view="{view}"]')
        check_size(page)


def all_presets(page):
    """Run every displayed wording and check edits at each depth."""
    questions = []
    page.set_viewport_size({"width": 1366, "height": 960})
    page.click("#reset")
    for form in ["ticket", "slip", "request", "dossier"]:
        page.click(f'[data-form="{form}"]')
        for depth in range(3, 7):
            page.click(f'[data-depth="{depth}"]')
            rows = page.locator(".pairWords").evaluate_all("nodes=>nodes.map(n=>n.lastChild.textContent)")
            assert len(set(rows)) == 4
            for i, q in enumerate(rows):
                questions.append(dict(depth=depth, year=2012 if i in (0, 2) else None, question=q))
    result = page.evaluate("""questions => {
      let n=0;
      const bad=[];
      for(const {depth,year,question} of questions)
      for(const city of ['Perth','Hobart'])for(const reroute of [false,true])
      for(const state of ['original','missing','disputed']){
        const options={depth,question,city,reroute,missing:state==='missing',disputed:state==='disputed'};
        const x=Reason17.run(options);
        const expected=options.missing?'Unknown':options.disputed?'Conflict':year===null&&!reroute?'Sydney':city;
        if(x.rejected||x.year!==year||x.grid.answer!==expected||
           JSON.stringify(x.exact)!==JSON.stringify(x.grid)||
           x.comparisons.length!==depth*(depth-1)/2||x.route.join()!==x.plan.fields.join())
          bad.push([options,x.plan,x.grid.answer,x.exact.answer,x.rejected,x.year]);
        n++;
      }
      return {n,bad};
    }""", questions)
    assert result == {"n": 768, "bad": []}, (len(result["bad"]), result["bad"][:5])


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
                replay_checks(page)
                if path == OUT:
                    exercise(page, args.browser, HERE / "preview.png" if args.capture else None)
                    if args.browser in ("chrome", "chromium"):
                        all_presets(page)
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
