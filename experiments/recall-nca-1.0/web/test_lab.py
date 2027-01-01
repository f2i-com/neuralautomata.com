"""Local Chrome regression test of the site and actual SoftN package."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

BASE = Path(__file__).resolve().parent


class QuietStatic(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def expose_root(route):
    # Inspect the host's mounted shadow root without modifying the guest archive.
    response = route.fetch()
    html = response.text().replace('const root = app.shadowRoot', 'const root = window.labRoot = app.shadowRoot')
    route.fulfill(response=response, body=html)


def exercise(browser, url, width, guest):
    page = browser.new_page(viewport={'width':width, 'height':910}, has_touch=width < 600)
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text[:500]) if m.type == 'error' else None)
    page.on('request', lambda r: errors.append(r.url[:200])
            if r.url.startswith('http') and not r.url.startswith(url) else None)
    if guest:
        page.route('**/player.html', expose_root)
    local = url.startswith('file:')
    if local:
        page.context.set_offline(True)
    page.goto(url if local else url + ('player.html' if guest else 'index.html'))
    if not guest:
        page.evaluate('window.labRoot = document')
    page.wait_for_function("() => window.labRoot?.querySelector('#dot.ready')")

    def element(sel):
        return page.evaluate_handle('sel => labRoot.querySelector(sel)', sel).as_element()

    def text(sel):
        return element(sel).text_content()

    def wait(sel, value):
        page.wait_for_function('([s,v]) => labRoot.querySelector(s)?.textContent.includes(v)', arg=[sel,value])

    def press(sel):
        target = element(sel)
        target.tap() if width < 600 else target.click()

    def painted(sel):
        return element(sel).evaluate('el => el.toDataURL()')

    def layout():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert page.evaluate("labRoot.querySelector('main').scrollWidth <= innerWidth")
        assert not errors, errors

    try:
        print(text('#backend'), width, flush=True)
        if local:
            assert text('#backend') == 'ZIPP · WASM'
            with page.expect_download() as event:
                page.locator('a[download]').click()
            assert event.value.path().read_bytes() == (BASE/'recall-nca-1.0.softn').read_bytes()
        assert text('#count') == '8 / 8'
        assert text('#backend') == ('SoftN · Local' if guest else 'ZIPP · WASM')
        assert text('#scope') == 'Held-out combination'
        layout()
        baseline = text('#comparison')
        fast, slow = painted('#fast'), painted('#slow')
        assert fast != slow and 'Red' in baseline
        press('#rules')
        wait('#ruleKey','Rule 1')
        page.wait_for_function("!labRoot.querySelector('#ruleKey').hidden")
        page.wait_for_timeout(90)
        assert painted('#slow') != slow
        press('#slow')
        wait('#inspectTitle','Memory')
        wait('#inspectGates','Rule 3')
        assert len(text('#inspectState').split()) == 13
        press('#close')
        press('#activation')
        press('#reset')
        wait('#count','0 / 8')
        press('#step')
        wait('#count','1 / 8')
        press('#play')
        wait('#playText','Pause')
        press('#play')
        wait('#playText','Play')
        paused = text('#count')
        page.wait_for_timeout(800)
        assert text('#count') == paused
        element('#speed').select_option('188')
        press('#play')
        wait('#count','8 / 8')
        assert text('#comparison') == baseline
        press('#tokens button:nth-child(6)')
        wait('#count','6 / 8')
        press('#interrupted')
        wait('#change','Interrupted')
        press('#clearFast')
        wait('#change','Processing grid cleared')
        press('#damage')
        wait('#change','4 cells targeted')
        press('#sleep')
        wait('#change','One sleep cycle')
        press('#play')
        wait('#count','8 / 8')
        post = text('#comparison')
        press('#undo')
        page.wait_for_function("labRoot.querySelector('#undo').disabled")
        press('#standard')
        wait('#change','Standard')
        assert text('#comparison') == baseline
        element('#examples').select_option('correct')
        wait('#scope','Generalisation probe')
        wait('#count','11 / 11')
        element('#entry').fill('Will likes red. Bill likes gold. Bill likes')
        press('#run')
        wait('#count','8 / 8')
        assert 'Gold' in text('#comparison')
        alternate = text('#comparison')
        element('#entry').fill('Ada likes red. Noor likes blue. Ada likes')
        wait('#scope','Unknown')
        press('#benchmarksTab')
        wait('#rows','Interrupted dual')
        page.wait_for_function("!labRoot.querySelector('#benchmarks').hidden")
        assert 'Key-value' in text('#rows')
        wait('#studyResult','0.69 points')
        press('#training')
        wait('#chart','1,200')
        press('#novel')
        wait('#chart','Unfamiliar names')
        layout()
        press('#guideTab')
        page.wait_for_function("!labRoot.querySelector('#guide').hidden")
        layout()
        return baseline, post, alternate
    except Exception:
        print('Errors', errors, flush=True)
        raise
    finally:
        page.close()


if __name__ == '__main__':
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietStatic, directory=str(BASE)))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        base = f'http://127.0.0.1:{server.server_port}/'
        with sync_playwright() as playwright:
            chrome = playwright.chromium.launch(channel='chrome')
            expected = None
            for size in (1366, 375):
                for softn in (False, True):
                    result = exercise(chrome, base, size, softn)
                    if expected is None:
                        expected = result
                    assert result == expected, (result, expected)
            offline = BASE.parent/'Recall NCA 1.0.html'
            if offline.is_file():
                assert exercise(chrome, offline.as_uri(), 1366, False) == expected
            chrome.close()
            print('Passed standalone and SoftN on desktop and touch', expected)
    finally:
        server.shutdown()
        server.server_close()
