"""Test the local file and the packaged archive using the actual SoftN runtime."""
import argparse
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
HOST = b"""<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body,html,#host{width:100%;height:100%;margin:0;display:block;}</style>
<div id="host"></div>
<script type="module">
import { mountSoftNContainer } from '/runtime/softn.js'
window.app = await mountSoftNContainer(document.querySelector('#host'),
  {source:'/pulse-garden.softn', runtimeUrl:'/runtime/'})
window.root = window.app.shadowRoot
</script>"""


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        route = urlsplit(self.path).path
        if route == '/':
            data, mime = HOST, 'text/html'
        elif route == '/pulse-garden.softn':
            data, mime = (ROOT / route[1:]).read_bytes(), 'application/zip'
        elif route.startswith('/runtime/'):
            file = (self.server.runtime / route[9:]).resolve()
            if not file.is_relative_to(self.server.runtime) or not file.is_file():
                return self.send_error(404)
            data = file.read_bytes()
            mime = {'.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm',
                    '.json': 'application/json', '.css':'text/css'}.get(file.suffix, 'application/octet-stream')
        elif route == '/favicon.ico':
            data, mime = b'', 'image/x-icon'
        else:
            return self.send_error(404)
        self.send_response(200)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def check(browser, url, name, mobile=False):
    width, height = (375, 810) if mobile else (1024, 950)
    page = browser.new_page(viewport={'width': width, 'height': height}, has_touch=mobile,
                            is_mobile=mobile, reduced_motion='reduce' if mobile else 'no-preference')
    errors = []
    page.set_default_timeout(6000)
    page.on('pageerror', lambda exc: errors.append(str(exc)[:800]))
    page.on('console', lambda msg: errors.append(msg.text[:500]) if msg.type == 'error' else None)
    page.on('request', lambda req: errors.append('Network request: ' + req.url[:120])
            if req.url.startswith('http') and not req.url.startswith('http://127.0.0.1:') else None)
    page.goto(url)
    if name == 'standalone':
        page.evaluate('window.root = document')
    page.wait_for_function("() => window.root?.querySelector('canvas')")
    page.evaluate("""() => {
      window.el = id => root.querySelector('#' + id)
      window.stepNumber = () => Number(el('counter').textContent.split(' ')[1])
      window.pixel = (x,y) => Array.from(el('field').getContext('2d').getImageData(x,y,1,1).data).join(',')
      window.count = color => {
        const a = el('field').getContext('2d').getImageData(0,0,128,80).data
        let n = 0
        for (let i=0;i<a.length;i+=4) if (a[i] === color) n++
        return n
      }
    }""")

    def box(element):
        return page.evaluate('id => el(id).getBoundingClientRect().toJSON()', element)

    def press(x, y):
        if mobile:
            page.touchscreen.tap(x, y)
        else:
            page.mouse.click(x, y)

    def button(element):
        rect = box(element)
        press(rect['x']+rect['width']/2, rect['y']+rect['height']/2)

    def cell(x, y):
        rect = box('field')
        return rect['x']+(x+0.5)*rect['width']/128, rect['y']+(y+0.5)*rect['height']/80

    def pixel(x, y):
        return page.evaluate('p => pixel(...p)', [x, y])

    def wait(expr):
        page.wait_for_function('() => ' + expr)

    def screenshot(variant):
        if args.screenshots:
            args.screenshots.mkdir(exist_ok=True, parents=True)
            screen = 'mobile' if mobile else 'desktop'
            page.screenshot(path=str(args.screenshots / f'{name}-{screen}-{variant}.png'))

    label = name + (' touch' if mobile else ' desktop')
    try:
        wait('count(148) > 30')
        print(label, 'engine', page.evaluate("window.app?.engineTier || 'browser'"),
              'motion', page.evaluate("el('play').textContent"))
        if name == 'softn':
            assert page.evaluate("app.manifest.id") == 'com.neuralautomata.pulsegarden'
        assert box('field')['width'] > width * 0.75
        assert box('field')['right'] < width
        assert box('reset')['right'] < width
        assert box('reset')['bottom'] < height
        if page.evaluate("el('play').textContent") == 'Pause':
            wait('stepNumber() >= 2')
            button('play')
            wait("el('play').textContent === 'Play'")
        first = page.evaluate('stepNumber()')
        page.wait_for_timeout(300)
        assert first == page.evaluate('stepNumber()')
        button('reset')
        wait('stepNumber() === 0')
        screenshot('spirals')
        button('step')
        wait('stepNumber() === 1')
        button('blank')
        wait("el('blank').getAttribute('aria-pressed') === 'true' && count(8) === 128*80")
        button('wall')
        wait("el('wall').getAttribute('aria-pressed') === 'true'")
        if mobile:
            press(*cell(35, 28))
        else:
            page.mouse.move(*cell(35, 19))
            page.mouse.down()
            page.mouse.move(*cell(35, 37), steps=3)
            page.mouse.up()
        page.wait_for_timeout(300)
        print(label, 'wall:', pixel(35,28), 'coverage:', page.evaluate('count(231)'))
        assert pixel(35,28) == '231,234,250,255'
        if not mobile:
            assert all(pixel(35,y)=='231,234,250,255' for y in range(19,38))
        button('erase')
        wait("el('erase').getAttribute('aria-pressed') === 'true'")
        press(*cell(35,28))
        wait("pixel(35,28) === '8,19,44,255'")
        button('pulse')
        wait("el('pulse').getAttribute('aria-pressed') === 'true'")
        press(*cell(90,53))
        wait("pixel(90,53) === '148,255,224,255'")
        button('step')
        wait("pixel(90,53) === '33,239,203,255' && count(148) > 0")
        if not mobile:
            button('reset')
            wait("stepNumber() === 0")
            page.evaluate("el('field').focus()")
            page.keyboard.press('d')
            wait("pixel(65,40) === '255,255,255,255'")
            page.keyboard.press('Enter')
            wait("pixel(66,40) === '148,255,224,255'")
            page.keyboard.press('Tab')
            wait("pixel(65,40) === '148,255,224,255'")
        button('gates')
        wait("pixel(12,40) === '255,190,88,255' && count(231) > 100")
        screenshot('gates')
        button('pace')
        wait("pixel(12,40) === '148,255,224,255'")
        selector = page.evaluate_handle("el('gap')").as_element()
        selector.select_option('1')
        wait("count(231) === 3*(79 + 62)")
        button('play')
        wait("stepNumber() >= 30")
        assert page.evaluate("el('readout').textContent") == 'Blocked at the first wall'
        selector.select_option('2')
        wait("count(231) === 3*(78 + 62)")
        wait("el('readout').textContent.endsWith('step 28')")
        print(label, 'confirmed one-cell block and two-cell crossing at step 28')
        screenshot('through')
        button('one')
        wait("stepNumber() === 36 && el('hint').textContent.includes('stopped')")
        button('two')
        wait("stepNumber() === 36 && el('readout').textContent.endsWith('step 28')")
        screenshot('shortcut')
        button('spirals')
        wait("el('spirals').getAttribute('aria-pressed') === 'true' && count(148) > 30")
        assert not errors, errors
        print(label, 'passed')
    except Exception:
        print('Diagnostics:', errors, page.evaluate("""() => [stepNumber(),pixel(0,0),count(148),count(231),el('play').textContent]"""))
        screenshot('failure')
        raise
    finally:
        page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('runtime', type=Path)
    parser.add_argument('--channel', default='chrome')
    parser.add_argument('--screenshots', type=Path)
    args = parser.parse_args()
    with ThreadingHTTPServer(('127.0.0.1',0), Handler) as server, sync_playwright() as p:
        server.runtime = args.runtime.resolve()
        assert (server.runtime / 'softn.js').is_file()
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = p.chromium.launch(channel=args.channel, headless=True)
        try:
            for touch in (False, True):
                check(browser, f'http://127.0.0.1:{server.server_port}/', 'softn', touch)
                check(browser, (ROOT/'index.html').as_uri(), 'standalone', touch)
        finally:
            browser.close()
            server.shutdown()
