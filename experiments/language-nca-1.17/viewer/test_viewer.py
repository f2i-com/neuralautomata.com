"""Exercise the source and packed lab in a real browser without network access."""
import argparse
import json
from pathlib import Path


def check_size(page):
    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    width, available = page.evaluate("[innerWidth,document.documentElement.scrollWidth]")
    assert available <= width + 1, (width, available)
    overflow = page.eval_on_selector_all(
        "#alternative,.otherReading,.panel,.row,.dialogue,.turn,#compose,.inputBox,.record,.claim,.question,#cells,.choices,.controls,.responses,dialog[open],.proposed,.comparison,.changeValues",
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
        prediction = json.loads(page.text_content("#decision"))
        assert prediction is not None, read("#reason")
        return prediction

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
    assert page.evaluate("typeof Writer117.decode === 'function' && typeof Writer117.resolve === 'function'")
    assert page.evaluate("typeof reviewed117 === 'function'")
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

    def choose(key):
        if key in ("objection", "goAhead", "withdraw"):
            click(f"[data-preset={key}]")
        else:
            page.select_option("#more", key)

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

    def discussion(state, turn, *, first_turn=1):
        topic = decoder()["routes"][turn-1]["discussion"]
        assert topic["state"] == state and topic["origin"] == first_turn - 1, decoder()
        assert (topic["from"], topic["to"]) == ("Perth", "Sydney")
        assert page.locator(f"#turns .turn:nth-child({turn}) .route").get_attribute("data-state") == state
        assert f"Turn {turn}" in read("#claims"), read("#claims")
        if state == "decided":
            proposal, = claims("REVIEW")
            assert proposal["candidate"] == ["WRITE", "S0", "P2", "city", "Sydney"]
            assert proposal["previous"]["seq"] == 1
            assert read(".beforeValue strong") == "Perth" and read(".afterValue strong") == "Sydney"
            assert page.is_enabled("#commit")
        else:
            no_review()
            assert page.locator(".responses button").count() == 0
            assert json.loads(page.text_content("#resolved")) == []
        expect_answer("Perth")
        assert raw() == initial

    # Alternate endings use the same saved records throughout. Removing the
    # response or editing a draft invalidates any open review immediately.
    first = events()
    proposal = "A friend suggested changing Perth to Sydney."
    assert page.input_value("#turn0") == proposal
    assert page.input_value("#turn1") == "I withdraw my objection."
    assert read("#otherText") == "I withdraw my request."
    assert read("#otherResult") == "Cancelled"
    assert read("#otherText mark") == "request"

    def withdrawal(target, effect):
        r = decoder()["routes"][-1]
        w = r["withdrawal"]
        assert w["object"] == target and w["effect"] == effect, r
        assert 0 <= w["score"] <= 1 and 0 <= w["intentScore"] <= 1
        assert raw() == initial
        expect_answer("Perth")
        return r

    assert withdrawal("objection","ask")["discussion"]["state"] == "undecided"
    ask, = claims("ASK")
    assert ask["previous"]["seq"] == 1 and ask["candidate"][-1] == "Sydney"
    assert "objection" in read(".claimTop") and "Turn 2" in read(".claimTop")
    assert "Clarify turn 2" in read("#clarify")
    no_review()
    if preview:
        page.screenshot(path=preview, full_page=True)
    click("#inspect summary")
    assert "Object · Objection" in read("#routeScores") and "Intent ·" in read("#routeScores")
    check_size(page)
    click("#inspect summary")
    def read_during_withdrawal(question):
        before = decoder()
        page.fill("#report", question)
        no_review()
        page.press("#report", "Enter")
        assert page.input_value("#report") == ""
        assert page.input_value("#question") == question
        assert "unchanged" in read("#composeHint")
        assert decoder() == before and raw() == initial
        assert page.locator(".turn").count() == 2
        claims("ASK")

    read_during_withdrawal("Are you sure?")
    no_review()
    read_during_withdrawal("Where does Alice live?")
    expect_answer("Perth")
    no_review()
    for choice in ["no","unsure"]:
        answer(0, choice)
        no_review()
        expect_answer("Perth")
    answer(0,"yes")
    read_during_withdrawal("Where does Alice live?")
    assert page.get_attribute('[data-index="0"][data-answer="yes"]', 'aria-pressed') == "true"
    review(1)
    assert "Where does Alice live?" not in read("#reviewReport")
    assert "Objection withdrawn on turn 2" in read("#reviewList")
    assert "You answered Yes" in read("#reviewList")
    assert "Decided on turn 2" not in read("#reviewList")
    click("#review .actions [data-close]")
    click("#swap")
    assert page.input_value("#turn0") == proposal
    assert page.input_value("#turn1") == "I withdraw my request."
    withdrawal("request","cancel")
    claims()
    no_review()
    assert page.locator(".responses button").count() == 0
    assert read("#otherResult") == "1 question"
    click("#swap")
    withdrawal("objection","ask")
    claims("ASK")
    no_review()
    answer(0,"yes")
    review(1)
    page.check('[data-choose="0"]')
    page.eval_on_selector("#turn1", """n=>{n.value='I withdraw my request.';n.dispatchEvent(new Event('input'))}""")
    assert page.is_hidden("#review")
    page.dispatch_event("#approve","click")
    no_review()
    withdrawal("request","cancel")
    # Ordinary replies, including punctuation and question-led corrections,
    # still belong in the conversation after a withdrawal.
    for reply in ["I withdraw my request.", "Actually, cancel that.", "No, don't change anything."]:
        choose("objection")
        read_during_withdrawal("Where does Alice live?")
        send(reply)
        claims()
        no_review()
        assert len(decoder()["turns"]) == 3
    choose("objection")
    send("Go ahead with the change.")
    claims("REVIEW")
    choose("objection")
    send("Did I say Perth? Sorry, I meant Sydney.")
    assert claims("REVIEW")[0]["turn"] == 2
    choose("goAhead")
    withdrawal("objection","adopt")
    discussion("decided",2)
    click("#swap")
    withdrawal("objection","ask")
    claims("ASK")
    no_review()
    choose("withdraw")
    withdrawal("request","cancel")
    claims()
    no_review()
    choose("thirdParty")
    claims()
    no_review()
    assert raw() == initial
    choose("objection")
    ask, = claims("ASK")
    answer(0,"yes")
    write(0)
    expect_answer("Sydney")
    row=events()[-1]
    assert row["text"].startswith(proposal+"\nI withdraw my objection.")
    assert ask["question"] in row["text"] and "Yes" in row["text"]
    assert row["text"][slice(*row["spans"]["value"])] == "Sydney"
    click('[data-date="2017"]')
    expect_answer("Perth")
    reset()
    initial = raw()
    choose("goAhead")
    discussion("decided",2)
    write(0)
    expect_answer("Sydney")
    reset()
    initial = raw()
    choose("suggestion")
    assert page.input_value("#turn0") == proposal
    assert page.input_value("#turn1") == "I agree. Go ahead with that change."
    discussion("decided", 2)
    assert read("#otherText") == "No, keep the original."
    assert read("#otherResult") == "Declined"
    click("#inspect summary")
    assert "Decision · Suggestion" in read("#routeScores")
    assert "Decision · Decided" in read("#routeScores")
    click("#inspect summary")
    click("#swap")
    discussion("declined", 2)
    assert read("#otherResult") == "1 to review"
    click('[aria-label="Remove turn 2"]')
    discussion("suggestion", 1)
    send("I agree. Go ahead with that change.", enter=True)
    discussion("decided", 2)
    review(1)
    assert "Proposed on turn 1" in read("#reviewList") and "Decided on turn 2" in read("#reviewList")
    page.check('[data-choose="0"]')
    page.eval_on_selector("#turn1", """n=>{n.value='No, keep the original.';n.dispatchEvent(new Event('input'))}""")
    assert page.is_hidden("#review")
    page.dispatch_event("#approve", "click")
    discussion("declined", 2)

    # The former decision must disappear when a withdrawal names a value,
    # the subject or both cities. A previously valid approval cannot survive.
    for withdrawal in ("Wait, keep Perth.", "Wait, don't change Alice's city.",
                       "Actually, keep Perth, not Sydney."):
        choose("suggestion")
        discussion("decided", 2)
        send(withdrawal)
        discussion("declined", 3)
        page.dispatch_event("#approve", "click")
        assert raw() == initial

    # "Please" and an optional comma must preserve the same destination.
    def request(wording):
        assert page.input_value("#turn0") == wording
        assert page.get_attribute("#guard", "hidden") is not None
        summary()
        review(1)
        click("#review .actions [data-close]")
        assert raw() == initial
        expect_answer("Perth")

    choose("punctuation")
    request("Replace Perth with Sydney, please.")
    click("#swap")
    request("Replace Perth with Sydney please.")
    click("#newChat")
    send("Please replace Perth with Sydney.")
    request("Please replace Perth with Sydney.")

    def unchanged():
        claims()
        no_review()
        assert json.loads(page.text_content("#resolved")) == []
        page.dispatch_event("#approve", "click")
        assert raw() == initial and events() == first
        expect_answer("Perth")

    # A condition and a cancelled request both leave nothing to approve.
    click("#newChat")
    send("If Alice moves, replace Perth with Sydney.")
    unchanged()
    choose("cancel")
    assert decoder()["turns"] == ["Replace Perth with Sydney.", "Let me think about it.", "Actually, cancel that."]
    unchanged()
    assert decoder()["routes"][-1]["discussion"]["raw"] == "withdrawal"
    click("#inspect summary")
    assert "Explicit withdrawal" in read("#routeScores .scoreBox:last-child")
    assert "Model prediction" not in read("#routeScores .scoreBox:last-child")
    click("#inspect summary")
    click('[aria-label="Remove turn 2"]')
    assert decoder()["turns"] == ["Replace Perth with Sydney.", "Actually, cancel that."]
    unchanged()
    click('[aria-label="Remove turn 2"]')
    summary()
    send("Actually, cancel that.")
    unchanged()

    # An unrelated question preserves the withdrawal. A later fresh request
    # receives its own review, with the original speaker and literal evidence.
    send("Where does Dana live?")
    expect_answer("Darwin")
    send("Replace Perth with Sydney, please.")
    latest, = claims("REVIEW")
    assert latest["turn"] == 3 and latest["candidate"] == ["WRITE", "S0", "P2", "city", "Sydney"]
    review(1)
    click("#review .actions [data-close]")
    assert raw() == initial
    expect_answer("Darwin")

    # A question between the request and its cancellation must also be safe.
    click("#newChat")
    send("Replace Perth with Sydney.")
    send("Where does Dana live?")
    send("Actually, cancel that.")
    expect_answer("Darwin")
    assert decoder()["routes"][-1]["discussion"]["raw"] == "withdrawal"
    click('[data-date=""]')
    unchanged()
    send("Replace Perth with Sydney, please.")
    restarted, = claims("REVIEW")
    assert restarted["turn"] == 3 and restarted["candidate"] == latest["candidate"]
    start, end = restarted["spans"]["value"]
    assert start == decoder()["text"].rindex("Sydney")
    assert decoder()["text"][start:end] == "Sydney"
    review(1)
    click("#review .actions [data-close]")
    assert raw() == initial
    expect_answer("Perth")

    # A follow-up can accept the stated direction only. The destination
    # here is already in XDB, so agreement must never propose Sydney.
    for instruction, agreement in [
            ("Replace Sydney with Perth.", "Please do that."),
            ("A friend suggested changing Sydney to Perth.", "I agree. Go ahead with that change.")]:
        click("#newChat")
        send(instruction)
        no_review()
        send(agreement)
        no_review()
        assert not any(c["status"] in ("REVIEW", "ASK") for c in decoder()["claims"]), decoder()
        assert json.loads(page.text_content("#resolved")) == []
        page.dispatch_event("#approve", "click")
        assert raw() == initial
        expect_answer("Perth")

    choose("whatIf")
    discussion("hypothetical", 1)
    click("#swap")
    approved, = claims("REVIEW")
    assert approved["candidate"] == ["WRITE", "S0", "P2", "city", "Sydney"]
    click("#swap")
    discussion("hypothetical", 1)
    choose("waiting")
    discussion("undecided", 2)
    click("#swap")
    discussion("decided", 3)
    click("#swap")
    discussion("undecided", 2)
    choose("rethink")
    discussion("declined", 2)
    assert read("#otherText") == "On second thought, go ahead."
    click("#swap")
    discussion("decided", 3)
    click("#swap")
    discussion("declined", 2)
    send("On second thought, go ahead.")
    discussion("decided", 3)
    history = decoder()["text"]
    write(0)
    expect_answer("Sydney")
    last = events()[-1]
    assert last["text"].startswith(history)
    start, end = last["spans"]["value"]
    assert last["text"][start:end] == "Sydney"
    click('[data-date="2017"]')
    expect_answer("Perth")
    reset()
    choose("suggestion")
    history = decoder()["text"]
    write(0)
    expect_answer("Sydney")
    assert events()[-1]["text"].startswith(history)
    reset()

    # Reset creates a new XDB image even with identical starter events.
    initial = raw()
    # Keep the earlier 1.15 comparisons and review checks.
    choose("quoted")
    a = summary()
    click("#guide")
    click("#done")
    click("#names")
    assert page.locator("#people div").count() == 12
    click("#registry button")
    click("#inspect summary")
    assert page.locator("#routeScores .scoreBox").count() == 1
    assert "XDB #1" in read("#scores")
    labels = page.locator("#scores dt").all_inner_texts()
    expected = ({"other", "hypothetical", "suggestion", "decided"}
                if decoder()["routes"][0].get("discussion") else {"other", "reported", "edit", "tentative"})
    assert {v.lower() for v in labels} == expected
    assert all(x != "—" for x in page.locator("#scores dd").all_inner_texts())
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

    # Punctuation alone cannot turn another person's words into a write.
    for preset, change, other, intent, result in [
            ("quoted", 'Replace "Perth" with "Sydney".', 'Jin said, "Replace Perth with Sydney."', 'reported', 'Reported speech'),
            ("mixed", "Did I say Perth? Sorry, I meant Sydney.", "Did I say Perth or Sydney?", 'question', 'Question')]:
        choose(preset)
        summary()
        assert page.input_value('#turn0') == change
        assert read('#otherText') == other
        alt_label = read('#otherResult')
        route = decoder()['routes'][0]
        if 'discussion' in route:
            assert route['discussion']['state'] == 'decided'
        else:
            assert route['interpretation']['intent'] == 'edit' and route['interpretation']['form'] == preset
        click('#inspect summary')
        heading = 'Decision · Decided' if 'discussion' in route else 'Speaker intent'
        assert heading in read('#routeScores')
        click('#inspect summary')
        expect_answer("Perth")
        click('#swap')
        claims()
        assert page.input_value('#turn0') == other
        route = decoder()['routes'][0]
        if 'discussion' in route:
            assert intent == 'reported' and alt_label == 'Suggestion'
            assert route['discussion']['state'] == 'suggestion'
        else:
            assert route['interpretation']['intent'] == intent and alt_label == result
        assert page.is_visible('.unchanged') and read('#otherResult') == '1 to review'
        no_review()
        page.dispatch_event('#approve', 'click')
        assert raw() == initial and events() == first
        click('#swap')
        summary()
        expect_answer("Perth")
    # Sending (rather than previewing) a mixed message should also keep
    # the question in the right panel intact until a change is approved.
    click('#newChat')
    current = page.input_value('#question')
    send('Did I say Perth? Sorry, I meant Sydney.', enter=True)
    summary()
    assert page.input_value('#question') == current
    expect_answer('Perth')
    click('#newChat')
    send('Jin said, "Replace Perth with Sydney."')
    claims()
    no_review()
    assert page.is_visible('.unchanged') and raw() == initial

    # The other sentence runs against the very same records without a write.
    for preset, change, keep in [
            ("direction", "Choose Sydney and leave out Perth.", "Choose Perth and leave out Sydney."),
            ("short", "Sydney, not Perth.", "Perth, not Sydney."),
            ("replace", "Replace Perth with Sydney.", "Replace Sydney with Perth.")]:
        choose(preset)
        summary()
        assert page.input_value("#turn0") == change
        assert read("#otherText") == keep and read("#otherResult") == "Keep saved value"
        route = decoder()["routes"][0]
        if "discussion" in route:
            discussion("decided", 1)
            heading = "Decision · Decided"
        else:
            d = route["direction"]
            assert d["to"] == "Sydney" and d["from"] == d["saved"] == "Perth"
            heading = "Destination preference"
        click("#inspect summary")
        assert heading in read("#routeScores")
        click("#inspect summary")
        page.fill("#report", "Unsaved message")
        assert page.is_disabled("#swap")
        page.dispatch_event("#swap", "click")
        assert page.input_value("#report") == "Unsaved message"
        page.fill("#report", "")
        click("#swap")
        assert page.input_value("#turn0") == keep and read("#otherResult") == "1 to review"
        d = decoder()["routes"][0]["direction"]
        assert d["decision"] == "keep" and d["to"] == d["saved"] == "Perth"
        assert "Perth" in read(".unchanged") and page.is_hidden("#guard")
        claims()
        no_review()
        expect_answer("Perth")
        assert raw() == initial
        click("#swap")
        summary()
        page.fill("#year", "2019")
        click("#swap")
        assert page.input_value("#year") == "2019"
        no_review()
        assert raw() == initial

    # The discarded city must not be reviewable. This can follow from
    # correct inference or a veto by the application's review check.
    choose("short")
    page.fill("#turn0", "Drop Sydney in favour of Perth.")
    claims()
    click("#inspect summary")
    if page.is_visible("#guard"):
        assert json.loads(page.text_content("#original"))["claims"][0]["candidate"][-1] == "Sydney"
    assert json.loads(page.text_content("#resolved")) == []
    click("#inspect summary")
    no_review()
    page.dispatch_event("#approve", "click")
    assert raw() == initial and events() == first
    expect_answer("Perth")

    # Custom wording swaps the original literal values, including their case.
    choose('short')
    page.fill('#turn0', 'sydney, not Perth.')
    summary()
    assert read('#swap') == 'Swap values'
    click('#swap')
    assert page.input_value('#turn0') == 'Perth, not sydney.'
    claims()
    no_review()
    click('#swap')
    assert page.input_value('#turn0') == 'sydney, not Perth.'
    summary()
    page.fill('#turn0', 'Sydney, not Perth. Perth.')
    assert page.is_hidden('#alternative') and raw() == initial

    # A genuine follow-up can affect a specific pending claim. Switching
    # the subject of the uncertainty must leave both proposals untouched.
    choose("followup")
    routes("FACT", "FACT", "FOLLOWUP")
    city, colour = claims("ASK", "REVIEW")
    assert "Orla" in city["question"] and "Sydney" in city["question"]
    assert "parked" in read("#otherText") and read("#otherResult") == "2 to review"
    answer(0, "yes")
    click("#swap")
    routes("FACT", "FACT", "CHAT")
    x, y = claims("REVIEW", "REVIEW")
    assert (x["candidate"], y["candidate"]) == (city["candidate"], colour["candidate"])
    assert "1 question" in read("#otherResult")
    click("#swap")
    claims("ASK", "REVIEW")
    no_review()
    assert not page.locator('.responses [aria-pressed="true"]').count()
    assert raw() == initial

    # Doubt about an existing record asks for clarification but never appends a
    # duplicate fact, a replacement or a retraction, whatever the reply.
    choose("check")
    c, = claims("ASK")
    assert c["mode"] == "check" and c["previous"]["seq"] == 1
    assert "Alice" in c["question"] and "Perth" in c["question"]
    for key in ("yes", "unsure", "no"):
        answer(0, key)
        no_review()
        expect_answer("Perth")
    assert "correction" in read("#reason").lower()
    click("#swap")
    assert page.input_value("#turn0") == "I am unsure about where I parked."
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

    # The existing full named assertion keeps its original direct review.
    choose("correction")
    summary()
    choose("quoted")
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
        assert download.value.suggested_filename == "language-1.17.xdb.json"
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
    choose("check")
    c, = claims("ASK")
    assert "Sydney" in c["question"] and c["previous"]["seq"] == 4
    page.fill("#year", "2017")
    c, = claims("ASK")
    assert "Perth" in c["question"] and c["previous"]["seq"] == 1
    page.select_option("#source", "S1")
    assert all(not x.get("previous") for x in decoder()["claims"])
    no_review()
    assert before == raw()

    choose("correction")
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
    choose("short")
    summary()
    write(0)
    expect_answer("Sydney")
    e = events()[-1]
    assert "Alice" in e["text"] and e["text"].startswith(decoder()["text"])
    start, end = e["spans"]["value"]
    assert e["text"][start:end] == "Sydney"
    # After approval, the same short instruction now asks to keep Sydney.
    assert page.is_hidden("#alternative")
    choose("short")
    claims()
    no_review()
    assert "Sydney" in read(".unchanged")
    click("#swap")
    restored, = claims("REVIEW")
    assert restored["previous"]["seq"] == 4 and restored["candidate"][-1] == "Perth"
    expect_answer("Sydney")
    reset()
    page.select_option("#more", "tentative")
    answer(0, "yes")
    write(0)
    expect_answer("Sydney")
    e = events()[-1]
    assert t["question"] in e["text"] and "Yes" in e["text"]
    reset()

    # Store the entire mixed message and its exact destination span.
    choose("mixed")
    summary()
    write(0)
    e = events()[-1]
    assert e['text'].startswith("Did I say Perth? Sorry, I meant Sydney.")
    start, end = e["spans"]["value"]
    assert e["text"][start:end] == "Sydney"
    expect_answer("Sydney")
    reset()

    # A short change to the first hop reroutes the question without moving either person.
    choose("trust")
    relation, = claims("REVIEW")
    assert relation["candidate"] == ["WRITE", "S0", "P7", "trusts", "P9"]
    assert relation["previous"]["seq"] == 3
    assert read(".beforeValue strong") == "Alice" and read(".afterValue strong") == "Dana"
    click("#swap")
    claims()
    no_review()
    assert "Alice" in read(".unchanged")
    click("#swap")
    write(0)
    expect_answer("Darwin")
    assert page.locator("#trace b").all_text_contents() == ["Dana", "Darwin"]
    assert events()[:3] == first
    click('[data-date="2017"]')
    expect_answer("Perth")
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
        choose("followup")
        check_size(page)
        click("#swap")
        check_size(page)
        choose("withdraw")
        check_size(page)
        choose("objection")
        answer(0,"yes")
        review(1)
        click("#review .actions [data-close]")
        for choice in ("objection", "goAhead", "suggestion", "whatIf", "rethink", "quoted", "mixed", "direction"):
            choose(choice)
            click("#swap")
            check_size(page)
            click("#swap")
            check_size(page)
        review(1)
        click("#review .actions [data-close]")
        click("#inspect summary")
        check_size(page)
        click("#inspect summary")
        choose("check")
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
