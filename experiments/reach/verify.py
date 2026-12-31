"""Check Signal reach controls in Chrome and the SoftN container."""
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
  {source:'/reach.softn', runtimeUrl:'/runtime/'})
window.root = window.app.shadowRoot
</script>"""


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        route = urlsplit(self.path).path
        if route == '/':
            data, mime = HOST, 'text/html'
        elif route == '/reach.softn':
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
    width,height = (375,870) if mobile else (1024,870)
    page = browser.new_page(viewport={'width':width,'height':height},has_touch=mobile,is_mobile=mobile)
    page.set_default_timeout(4000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text[:500]) if m.type=='error' else None)
    page.on('request',lambda r: errors.append(r.url) if r.url.startswith('http') and not r.url.startswith('http://127.0.0.1:') else None)
    def wait(test):
        page.wait_for_function("() => "+test)
    def shot(label):
        if args.screenshots:
            args.screenshots.mkdir(exist_ok=True,parents=True)
            page.screenshot(path=str(args.screenshots/f'{name}-{width}-{label}.png'))
    def point(x,y):
        if mobile: page.touchscreen.tap(x,y)
        else: page.mouse.click(x,y)
    def box(id):
        return page.evaluate('id => e(id).getBoundingClientRect().toJSON()',id)
    def click(id,fraction=.5):
        rect=box(id)
        point(rect['left']+fraction*rect['width'],rect['top']+rect['height']/2)
    def set_slider(id,n):
        page.evaluate("""([id,n])=>{
          const target=e(id)
          target.value=n
          target.dispatchEvent(new Event('input',{bubbles:true}))
          target.dispatchEvent(new Event('change',{bubbles:true}))
        }""",[id,n])
    try:
        page.goto(url)
        if name=='standalone':
            page.evaluate('window.root=document')
        wait("window.root?.querySelector('#matrix')")
        page.evaluate("""() => {
          window.e=id=>root.querySelector('#'+id)
          window.txt=id=>e(id).textContent
          window.rgb=(x,y)=>Array.from(e('matrix').getContext('2d').getImageData(x*24+12,y*40+20,1,1).data).join(',')
        }""")
        if name=='softn':
            assert page.evaluate("app.manifest.id")=='com.neuralautomata.signalreach'
        wait("txt('result').length>5")
        wait("rgb(0,10)==='163,103,255,255'")
        page.evaluate('document.fonts.ready')
        print(name,width,page.evaluate("window.app?.engineTier || 'browser'"),page.evaluate("root.querySelector('.reach').getBoundingClientRect().toJSON()"))
        shot('full')
        assert box('matrix')['width']>width*.72
        assert box('matrix')['right']<=width
        assert page.evaluate("txt('total')==='64 / 64' && txt('near')==='21' && txt('more')==='43'")
        click('local')
        wait("txt('total')==='21 / 64' && txt('more')==='0'")
        click('matrix',31.5/64)
        wait("txt('position')==='32'")
        click('prefix')
        wait("txt('total')==='32 / 64' && txt('more')==='11'")
        click('radius')
        wait("txt('distance')==='3'")
        set_slider('radius','1')
        wait("txt('near')==='11' && txt('more')==='21'")
        set_slider('output','64')
        wait("txt('position')==='64'")
        set_slider('time','2')
        wait("txt('near')==='3' && txt('more')==='0'")
        click('step')
        wait("txt('near')==='4' && txt('more')==='60'")
        click('reset')
        wait("txt('near')==='1' && txt('more')==='0' && txt('clock')==='0'")
        click('play')
        wait("Number(txt('clock'))>=3")
        click('play')
        wait("txt('play')==='Play'")
        if not mobile:
            page.evaluate("e('matrix').focus()")
            page.keyboard.press("ArrowLeft")
            wait("txt('position')==='63'")
        assert not errors,errors
        print(name,width,'all controls passed')
    except Exception:
        print(name,width,errors,page.evaluate("window.root?.querySelector('#result')?.textContent"))
        shot('error')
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
