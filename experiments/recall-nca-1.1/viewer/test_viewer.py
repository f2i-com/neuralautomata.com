"""Check the packaged offline viewer against the recorded numerical frames."""
from playwright.sync_api import sync_playwright
from pack import BASE, OUTPUT


def exercise(browser, file, width, shot=False):
    page = browser.new_page(viewport={"width":width, "height":940}, has_touch=width<650, offline=True)
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: errors.append(r.url) if r.url.startswith("http") else None)
    page.goto(file.as_uri())
    page.wait_for_selector("#lab")

    def layout():
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.evaluate("Array.from(document.querySelectorAll('#grid button,#fields button')).every(e=>e.scrollWidth<=e.clientWidth+1)")

    def press(selector):
        el = page.locator(selector)
        el.tap() if width<650 else el.click()

    layout()
    if shot:
        page.screenshot(path=BASE/"preview.png", full_page=True)
    models = page.evaluate("TRACES.models.map(m=>m.id)")
    assert "v10" in models and "dual" in models
    assert page.locator("#model").input_value() == "dual"
    assert page.locator("#grid button").count() == 16
    for model in models:
        page.select_option("#model",model)
        layout()
        reference = page.evaluate("""id => {
            const f = TRACES.models.find(m=>m.id===id).examples[0].frames[14]
            return f.prob.map(p=>(p*100).toFixed(6)+'%')
        }""",model)
        assert page.locator("#prob .number").evaluate_all("els=>els.map(e=>e.title)") == reference
    page.select_option("#model","dual")
    press("#strip button:nth-child(7)")
    assert "At input" in page.inner_text("#reach")
    press("#step")
    assert "Tick 8" in page.inner_text("#tick")
    press("#back")
    assert "Tick 7" in page.inner_text("#tick")
    press("#strip button:nth-child(12)")
    assert float(page.inner_text("#effect")) == 0
    press("#strip button:nth-child(13)")
    assert float(page.inner_text("#effect")) > 0
    press("#askB")
    assert page.inner_text("#askB") in page.inner_text("#question")
    press("label.cut")
    assert float(page.inner_text("#effect")) == 0
    assert "Links cut" in page.inner_text("#reach")
    press("label.cut")
    press("#grid button:first-child")
    assert "Input" in page.inner_text("#location")
    for tab in page.locator("#fields button:visible").all():
        tab.click()
        assert tab.inner_text().strip() == page.inner_text("#fieldTitle")
        layout()
    page.select_option("#example",index=1)
    page.select_option("#speed","188")
    press("#play")
    page.wait_for_function("document.querySelector('#step').disabled")
    press("#play")
    press("#play")
    assert page.inner_text("#play") == "Play"
    press("button[aria-controls='results']")
    assert page.locator("#scores tr").count() == len(models)
    assert "94.4%" in page.inner_text("#scores")
    assert "86.1%" in page.inner_text("#memoryScores")
    layout()
    press("button[aria-controls='guide']")
    layout()
    page.close()
    print("Passed", file.name, width, flush=True)


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        exercise(browser,OUTPUT,1366,shot=True)
        exercise(browser,OUTPUT,375)
        exercise(browser,BASE/"index.html",820)
        browser.close()
