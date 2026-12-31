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
  {source:'/relay.softn', runtimeUrl:'/runtime/'})
window.root = window.app.shadowRoot
</script>"""


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        route = urlsplit(self.path).path
        if route == '/':
            data, mime = HOST, 'text/html'
        elif route == '/relay.softn':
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


def check(browser,url,name,mobile=False):
    width,height = (390,800) if mobile else (980,590)
    page = browser.new_page(viewport={'width':width,'height':height},has_touch=mobile,is_mobile=mobile,reduced_motion='reduce')
    errors=[]
    page.set_default_timeout(5000)
    page.on('pageerror', lambda exc: errors.append(str(exc)[:1000]))
    page.on('console', lambda msg: print(msg.type,msg.text[:400]) if msg.type in ('error','warning') else None)
    page.on('request', lambda req: errors.append('Network request: ' + req.url[:120])
            if req.url.startswith('http') and not req.url.startswith('http://127.0.0.1:') else None)
    page.goto(url)
    if name == 'standalone':
        page.evaluate('window.root = document')
    page.wait_for_function("() => window.root?.querySelector('canvas')")
    page.evaluate("""() => {
      window.el = id => root.querySelector('#' + id)
      window.arrival = () => el('arrival').textContent
      window.stepNumber = () => Number(el('count').textContent.split(' ')[1])
    }""")
    def box(element):
        return page.evaluate('id => el(id).getBoundingClientRect().toJSON()', element)
    def press(x,y):
        if mobile:
            page.touchscreen.tap(x,y)
        else:
            page.mouse.click(x,y)
    def click(element):
        rect=box(element)
        press(rect['x']+rect['width']/2,rect['y']+rect['height']/2)
    def wait(expr):
        page.wait_for_function('() => '+expr,timeout=8800)
    def shot(variant):
        if args.screenshots:
            args.screenshots.mkdir(exist_ok=True,parents=True)
            screen='mobile' if mobile else 'desktop'
            page.screenshot(path=str(args.screenshots/f'{name}-{screen}-{variant}.png'))
    try:
        page.wait_for_timeout(700)
        print(name,width,page.evaluate("window.app?.engineTier || 'browser'"),page.evaluate('arrival()'),box('reset')['bottom'],errors,flush=True)
        shot('first')
        wait("arrival() === '34 steps'")
        click('direct')
        wait("arrival() === '56 steps'")
        shot('detour')
        click('outer')
        wait("arrival() === 'No route'")
        click('direct')
        wait("arrival() === '34 steps'")
        click('phases')
        wait("arrival() === '32 steps'")
        click('reset')
        wait('stepNumber()===0')
        click('step')
        wait('stepNumber()===1')
        for i in range(8):
            click('step')
        wait("stepNumber()===9 && el('buffer').textContent==='1 buffered'")
        shot('waiting')
        click('step')
        wait("stepNumber()===10 && el('buffer').textContent===''")
        click('play')
        wait('stepNumber()>=12')
        click('play')
        wait("el('play').textContent==='Play'")
        click('reset')
        rect=box('field')
        press(rect['x']+rect['width']*96/640,rect['y']+rect['height']*393/500)
        wait("arrival() === '56 steps'")
        if not mobile:
            click('reset')
            page.evaluate("el('field').focus()")
            page.keyboard.press('ArrowRight')
            page.keyboard.press('ArrowRight')
            page.keyboard.press('Enter')
            wait("arrival() === '56 steps'")
        assert not errors,errors
        print('PASS',name,width,flush=True)
    finally:
        page.close()

if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('runtime',type=Path)
    parser.add_argument('--screenshots',type=Path)
    args=parser.parse_args()
    with ThreadingHTTPServer(('127.0.0.1',0), Handler) as server, sync_playwright() as p:
        server.runtime = args.runtime.resolve()
        assert (server.runtime / 'softn.js').is_file()
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = p.chromium.launch(channel='chrome',headless=True)
        try:
            for touch in (False,True):
                check(browser, (ROOT/'index.html').as_uri(), 'standalone', touch)
                check(browser, f'http://127.0.0.1:{server.server_port}/', 'softn', touch)
        finally:
            browser.close()
            server.shutdown()
