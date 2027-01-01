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
    assert "accepts" in txt("#verdict")
    assert txt("#phrase .numeral") == "2012"
    target = page.locator(".token.target").first.evaluate("n=>n.firstChild.textContent")
    records = page.text_content("#reports")
    for i in [0, 1]:
        click(f'[data-wording="{i}"]')
        base = page.get_attribute("#supportScore", "title")
        old_base = page.get_attribute("#oldScore", "title")
        for year in ("1987", "2004", "2019", "2012"):
            page.select_option(".numberControl select", year)
            assert page.text_content("#reports") == records
            assert year in page.input_value("#question") and txt("#phrase .numeral") == year
            assert page.get_attribute("#supportScore", "title") == base
            assert (page.get_attribute("#oldScore", "title") == old_base) == (year == "2012")
            cues = page.locator(".pairWords mark").all_text_contents()
            assert cues == [f"Question number {year}.", f"as of {year}"], cues
            check_answers(page, "Unsupported" if i else "Perth", 0 if i else 6)
    click('[data-wording="0"]')
    click("#whyOrder")
    assert page.is_visible("#order")
    assert "15 comparisons" in txt("#cycleNote")
    assert page.locator(".rankRow").count() == 6
    assert "trusts" in txt(".rankRow:first-child")
    assert page.locator("#votes .win").count() == 5
    click(".rankRow:last-child")
    assert target in txt("#votesTitle") and txt("#orderPrompt mark.current") == target
    assert page.locator("#votes .win").count() == 0
    click("#inspectWords")
    assert page.is_visible("#evidence")
    click("#back")
    click("#guide")
    assert page.is_visible("#help")
    page.keyboard.press("Escape")
    assert page.is_hidden("#help")
    for n in [3, 4, 5, 6]:
        click(f'[data-depth="{n}"]')
        records = page.text_content("#reports")
        numbered = page.input_value("#question")
        assert numbered.startswith("Question number 2012. ")
        assert "Correct decisions" in txt("#pairLabel")
        assert txt("#thisPair").endswith("3/3") and txt("#oldPair").endswith("1/3")
        check_answers(page, "Perth", n)
        assert txt("#literalAnswer") == "Sydney"
        assert txt("#priorAnswer") == "Unsupported"
        support = txt("#supportScore")
        ids = page.locator(".token").evaluate_all("nodes => nodes.map(n => Number(n.dataset.read))")
        assert ids == [1, 0, *range(2, n)], ids
        click('.token[data-read="0"]')
        assert "Alice" in txt("#reply")
        click('.token[data-read="1"]')
        assert "Orla" in txt("#reply")
        click('[data-reader="literal"]')
        assert "Sydney" in txt("#reply")
        assert page.locator(".token").first.get_attribute("data-read") == "0"
        click('[data-reader="old"]')
        assert "1.5" in txt("#mapTitle") and "Unsupported" in txt("#reply")
        assert page.is_visible("#noRead")
        click("#inspectPair")
        assert page.is_visible("#paired")
        assert page.locator(".pairResult.good").count() == 4
        click('[data-pair="1"]')
        historical = page.input_value("#question")
        assert historical.endswith(" as of 2012?")
        assert txt("#phrase .numeral") == "2012"
        assert page.text_content("#reports") == records
        assert txt("#priorAnswer") == "Perth"
        check_answers(page, "Unsupported", 0)
        assert "declines" in txt("#verdict") and page.is_visible("#noRead")
        assert page.is_disabled("#play") and page.is_disabled("#next")
        assert page.locator(".token").count() == 0
        click("#whyOrder")
        assert "declined" in txt("#gateExplain")
        assert "earlier 1.5" in txt("#oldGate")
        click("#backOrder")
        click('[data-reader="old"]')
        assert page.is_visible("#map") and "Perth" in txt("#reply")
        click('[data-wording="2"]')
        current = page.input_value("#question")
        assert numbered == "Question number 2012. " + current
        assert historical == current[:-1] + " as of 2012?"
        assert page.locator("#phrase .numeral").count() == 0
        assert page.text_content("#reports") == records
        check_answers(page, "Perth", n)
        assert txt("#priorAnswer") == "Perth"
        click('[data-wording="0"]')
        assert page.input_value("#question") == numbered
        assert txt("#readLabel").endswith(f"{n} of {n}")
        click("#missing")
        stop = (n - 1) // 2 + 1
        check_answers(page, "Unknown", stop)
        assert txt("#supportScore") == support and "accepts" in txt("#verdict")
        click("#disputed")
        check_answers(page, "Conflict", stop)
        assert "Jin" in txt("#readNote")
        assert txt("#supportScore") == support and "accepts" in txt("#verdict")
        click("#disputed")
        click('[data-form="past"]')
        assert page.is_hidden('[data-wording="2"]')
        assert "Wordings declined" in txt("#pairLabel")
        assert txt("#thisPair").endswith("2/2") and txt("#oldPair").endswith("2/2")
        for i in [0, 1]:
            click(f'[data-wording="{i}"]')
            assert page.text_content("#reports") == records
            assert txt("#priorAnswer") == "Unsupported"
            check_answers(page, "Unsupported", 0)
        click('[data-form="mixed"]')
        assert "Matching plans" in txt("#pairLabel")
        assert "he trusts" in page.input_value("#question")
        check_answers(page, "Perth", n)
        click('[data-wording="1"]')
        assert "one Lance trusts" in page.input_value("#question")
        assert page.text_content("#reports") == records
        check_answers(page, "Perth", n)
        click('[data-form="phrasing"]')
        assert page.input_value("#question") == current
        assert txt("#thisPair").endswith("3/3")
        for i in [1, 2]:
            click(f'[data-wording="{i}"]')
            question = page.input_value("#question")
            assert current.rsplit(".", 1)[0] == question.rsplit(".", 1)[0] and question != current
            assert page.text_content("#reports") == records
            check_answers(page, "Perth", n)
        click('[data-form="date"]')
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
    assert "Lance helps Dana" in txt("#reports")
    assert txt("#plan") == txt("#reference")
    assert page.locator("#decisions .target").count() == 1
    click('[data-decoder="oldDecisions"]')
    assert "earlier decoder" in txt("#decisionHint")
    click('[data-decoder="decisions"]')
    assert "position" in txt("#decisionHint") and "prefix" in txt("#decisions")
    assert txt("#plan").startswith("Lance")
    click("#back")
    click("#viewGrid")
    assert page.locator("#cells button").count() == 16
    assert txt("#probe")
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
    click("#editQuestion")
    page.fill("#question", "Who does Lance trust?")
    assert page.is_visible("#draft")
    click("#city")
    assert page.input_value("#question") == "Who does Lance trust?"
    click("#city")
    page.press("#question", "Enter")
    check_answers(page, "Alice", 1)
    assert page.is_hidden("#draft")
    assert page.is_hidden("#wordingDetails") and page.is_hidden("#wording")
    click("#editQuestion")
    page.fill("#question", "Where does Vera live?")
    click("#submit")
    check_answers(page, "Perth", 1)
    click("#whyOrder")
    assert page.locator(".rankRow").count() == 1 and page.locator(".vote").count() == 0
    click("#backOrder")
    click("#editQuestion")
    page.fill("#question", "Where does Alex live?")
    click("#submit")
    assert txt("#currentAnswer") in {"No plan", "Unsupported"}
    assert page.is_visible("#noRead")
    click("#editQuestion")
    page.fill("#question", "A" * 41)
    click("#submit")
    assert page.is_visible("#notice")
    page.fill("#question", "A new draft")
    page.press("#question", "Escape")
    assert page.is_hidden("#ask")
    click("#default")
    check_answers(page, "Perth", 6)
    if browser == "chrome":
        with page.expect_download() as download:
            click("#save")
        saved = json.loads(download.value.path().read_text(encoding="utf8"))
        assert saved["input"]["depth"] == 6 and saved["result"]["grid"]["answer"] == "Perth"
        assert len(saved["result"]["comparisons"]) == 15
        assert not saved["result"]["rejected"]
        assert saved["result"]["support"] >= saved["result"]["threshold"]
        assert saved["input"]["form"] == "date" and saved["result"]["question"] == page.input_value("#question")
        assert [r["expected"] for r in saved["comparison"]] == ["Read", "Decline", "Read"]
        assert [r["current"]["pass"] for r in saved["comparison"]] == [True, True, True]
        assert [r["old"]["pass"] for r in saved["comparison"]] == [False, False, True]
    click('[data-depth="6"]')
    for width in [1100, 980, 880, 750, 600, 412, 375, 320]:
        page.set_viewport_size({"width": width, "height": 820})
        check_size(page)
    click('[data-form="past"]')
    check_answers(page, "Unsupported", 0)
    check_size(page)
    click("#inspectPair")
    click('[data-pair="1"]')
    check_size(page)
    click('[data-form="mixed"]')
    click("#disputed")
    check_size(page)
    check_answers(page, "Conflict", 3)
    for view in ["order", "grid", "evidence", "experiment"]:
        click(f'[data-view="{view}"]')
        check_size(page)


def all_presets(page):
    """Check the order, two memory implementations and every valid edit combination."""
    questions = []
    for form in ["date", "phrasing", "mixed", "past"]:
        page.click(f'[data-form="{form}"]')
        for depth in range(3, 7):
            page.click(f'[data-depth="{depth}"]')
            rows = page.locator(".pairWords").evaluate_all("nodes=>nodes.map(n=>n.lastChild.textContent)")
            assert len(set(rows)) == (3 if form in ("date", "phrasing") else 2)
            for i, q in enumerate(rows):
                historical = form == "past" or (form == "date" and i == 1)
                questions.append(dict(depth=depth, historical=historical, question=q))
    result = page.evaluate("""questions => {
      let n=0;
      const bad=[];
      for(const {depth,historical,question} of questions)
      for(const city of ['Perth','Hobart'])for(const reroute of [false,true])
      for(const state of ['original','missing','disputed']){
        const options={depth,question,city,reroute,missing:state==='missing',disputed:state==='disputed'};
        const x=Reason16.run(options);
        if(historical){
          if(!x.rejected||x.plan.person||x.grid.trace.length||x.exact.trace.length)
            bad.push([options,x.plan,x.grid.answer,x.exact.answer,x.rejected]);
        }else{
          const expected=options.missing?'Unknown':options.disputed?'Conflict':reroute?'Sydney':city;
          if(x.rejected||x.grid.answer!==expected||x.exact.answer!==expected||
             x.comparisons.length!==depth*(depth-1)/2||x.route.join()!==x.plan.fields.join())
            bad.push([options,x.plan,x.grid.answer,x.exact.answer,x.rejected]);
        }
        n++;
      }
      return {n,bad};
    }""",questions)
    assert result == {"n": 480, "bad": []}, result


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
                        params["executable_path"] = str(alternatives[0])
                        print("Using installed", alternatives[0], flush=True)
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
