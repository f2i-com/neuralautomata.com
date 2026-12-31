"""Run python tools/selected-check.py [base-URL] [app-id ...] with Chrome and Playwright."""

from io import BytesIO
from pathlib import Path
from sys import argv
from time import monotonic
from zipfile import ZipFile

from playwright.sync_api import sync_playwright


site = Path(__file__).resolve().parents[1] / 'site'
base = (argv[1] if len(argv) > 1 else 'http://127.0.0.1:4190').rstrip('/') + '/'


def expose(route):
    # Keep the guest worker and downloaded project unchanged. The host already
    # uses this closed shadow root to measure its content.
    response = route.fetch()
    script = response.text().replace('loading.hidden=true;',
                                     'window.testRoot=app.shadowRoot;loading.hidden=true;', 1)
    route.fulfill(response=response, body=script)


def watch(page):
    errors = []
    page.set_default_timeout(30000)
    page.on('pageerror', lambda e: errors.append(str(e)[:300]))
    page.on('console', lambda m: errors.append(m.text[:300]) if m.type == 'error' else None)
    page.on('response', lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
    return errors


def reference(browser):
    # Run the original Zipp playground so a match requires the same generated
    # passage and stopping point, even beyond the familiar first line.
    page = browser.new_page(reduced_motion='reduce')
    errors = watch(page)
    try:
        page.goto(base + 'playground/index.html#language')
        page.wait_for_function("()=>document.querySelector('#backend').textContent==='WebAssembly'")
        page.click('#generate')
        page.wait_for_function("()=>document.querySelector('#bytes').textContent==='116 / 384 bytes'")
        sample = page.locator('#completion').text_content()
        assert sample.startswith('The blue raven carries the key.') and not errors, (sample, errors)
        return sample
    finally:
        page.close()


class Guest:
    def __init__(self, page, width, app):
        self.page, self.width, self.app = page, width, app
        self.errors = watch(page)
        page.route('**/player.js*', expose)
        page.goto(base + 'softn/#' + app)
        page.wait_for_selector(f'#guest[data-running="{app}"]')
        page.wait_for_function("()=>!!window.testRoot?.querySelector('#lab-error')")

    def wait(self, **expected):
        # The host can display a previous frame until the guest's next patch.
        deadline = monotonic() + 30
        while True:
            values, failure = self.page.evaluate("""ids=>{
                const el=id=>window.testRoot.querySelector('#'+id);
                const error=el('lab-error');
                return [ids.map(id=>el(id)?.textContent),error.hidden?'':error.textContent];
            }""", list(expected))
            assert not failure and not self.errors, (self.app, self.width, failure, self.errors[:4])
            if values == list(expected.values()):
                return
            if monotonic() > deadline:
                raise AssertionError((self.app, self.width, expected, values))
            self.page.wait_for_timeout(50)

    def press(self, name):
        self.page.wait_for_function("""id=>{
            const e=window.testRoot.querySelector('#'+id);
            return e && !e.disabled && e.getClientRects().length>0;
        }""", arg=name)
        xy = self.page.evaluate("""async id=>{
            const e=window.testRoot.querySelector('#'+id);
            e.scrollIntoView({behavior:'instant',block:'center'});
            await new Promise(requestAnimationFrame);
            const b=e.getBoundingClientRect();
            return [b.left+b.width/2,b.top+b.height/2];
        }""", name)
        if self.width < 500:
            self.page.touchscreen.tap(*xy)
        else:
            self.page.mouse.click(*xy)

    def change(self, name, value):
        self.page.evaluate("""([id,value])=>{
            const e=window.testRoot.querySelector('#'+id);
            e.value=value;
            if(e.value!==value)throw Error('Invalid value for '+id);
            for(const type of ['input','change'])e.dispatchEvent(new Event(type,{bubbles:true}));
        }""", [name, value])

    def layout(self, ids):
        issues = self.page.evaluate("""names=>{
            const errors=[];
            if(document.documentElement.scrollWidth>innerWidth+1)errors.push('page overflow');
            for(const name of names){
                const e=window.testRoot.querySelector('#'+name);
                if(!e){errors.push([name,'absent']);continue}
                const b=e.getBoundingClientRect();
                if(b.left < -1||b.right>innerWidth+1||b.width<=0||b.height<=0)
                    errors.push([name,b.left,b.right,b.width,b.height]);
                if(e.tagName==='CANVAS'&&!(e.width>0&&e.height>0))errors.push([name,'empty canvas']);
            }
            return errors;
        }""", ids.split())
        assert not issues, (self.app, self.width, issues)
        # A correctly sized canvas can still be blank after a bridge failure.
        self.page.wait_for_function("""()=>{
            const canvases=window.testRoot.querySelectorAll('canvas');
            const copy=document.createElement('canvas');
            copy.width=copy.height=64;
            const ctx=copy.getContext('2d');
            return canvases.length>0 && [...canvases].every(e=>{
                ctx.clearRect(0,0,64,64);
                ctx.drawImage(e,0,0,64,64);
                const pixels=ctx.getImageData(0,0,64,64).data;
                return new Set(new Uint32Array(pixels.buffer)).size>10;
            });
        }""", timeout=5000)

    def finish(self):
        if self.width > 500:
            filename = self.app + '.softn'
            selector = f'[data-app="{self.app}"] a[download][href*="/{filename}"]'
            with self.page.expect_download() as downloaded:
                self.page.locator(selector).click()
            data = Path(downloaded.value.path()).read_bytes()
            assert data == (site / 'downloads' / filename).read_bytes(), filename
            with ZipFile(BytesIO(data)) as archive:
                assert 'manifest.json' in archive.namelist() and archive.testzip() is None, filename
        assert not self.errors, (self.app, self.width, self.errors[:4])


def memory(g):
    g.wait(answer='10010000', target='10010000', match='Exact match', caption2='Writer', caption6='Query')
    g.layout('key bit0 bit7 write erase relay memory-reset answer matrix0 matrix7')
    g.press('erase')
    g.wait(answer='10111000', target='10010000', match='6 of 8 bits match')
    g.press('write')
    g.wait(answer='10010000', match='Exact match')
    g.press('relay')
    g.wait(answer='00101000', path='Relay off. The query stays at cell 6 for all eight reads.')
    g.press('relay')
    g.wait(answer='10010000', match='Exact match')
    g.press('bit0')
    g.wait(bit0='0', target='10010000')
    g.press('write')
    g.wait(answer='00010000', target='00010000')
    g.change('key', '1')
    g.wait(answer='01110010', caption5='Writer')
    g.change('key', '0')
    g.wait(answer='00010000', caption2='Writer')
    g.press('memory-reset')
    g.wait(answer='10010000', bit0='1', match='Exact match')


def language(g, sample):
    g.wait(bytes='4 / 384 bytes', label0='g', chance0='50.5%')
    g.layout('prompt seed temp generate contrast byte-step stages completion')
    g.press('byte-step')
    g.wait(bytes='5 / 384 bytes', completion='The b')
    g.press('generate')
    g.wait(generate='Stop')
    g.wait(generate='Generate', completion=sample, bytes='116 / 384 bytes')
    g.change('prompt', 'The red ')
    g.wait(completion='The red ', bytes='8 / 384 bytes', chance0='93.8%')
    g.change('temp', '1.3')
    g.wait(chance0='29.0%', **{'temp-value': '1.3'})
    g.change('seed', '42')
    g.change('temp', '0.3')
    g.wait(chance0='93.8%')
    g.press('byte-step')
    g.wait(completion='The red a', bytes='9 / 384 bytes')
    g.press('contrast')
    g.wait(generate='Stop', **{'previous-sample': 'The red a', 'temp-value': '1.3'})
    g.press('generate')
    g.wait(generate='Generate')
    g.change('prompt', '')
    g.wait(lstatus='Use a prompt of 1–64 UTF-8 bytes.')
    assert g.page.evaluate("()=>window.testRoot.querySelector('#generate').disabled")
    long_prompt = 'The red ' * 8
    g.change('prompt', long_prompt)
    g.wait(completion=long_prompt, bytes='64 / 384 bytes', lstatus='')
    g.press('generate')
    g.wait(generate='Stop')
    g.wait(generate='Generate', bytes='176 / 384 bytes')
    g.press('language-reset')
    g.wait(completion='The ', bytes='4 / 384 bytes', chance0='50.5%', lstatus='')


def texture(g):
    # Reference values from the full 32-step model in texture/texture.js.
    g.wait(tstatus='Replay · 32 steps', fraction='99.99993%', peak='0.00661')
    g.layout('style noise margin full corner patch-x patch-y tile0 tile1 tile2 fraction peak')
    g.change('margin', '0')
    g.wait(fraction='81.38803%', peak='1.45116')
    g.press('corner')
    g.wait(fraction='99.90678%', peak='0.30953')
    g.press('full')
    g.wait(fraction='10.91058%', peak='1.88568')
    g.press('texture-reset')
    g.wait(fraction='99.99993%', peak='0.00661')
    g.change('patch-x', '24')
    g.wait(fraction='99.99992%', peak='0.01013')
    g.change('style', '1')
    g.wait(fraction='99.99995%', peak='0.00751')
    g.change('noise', '49226')
    g.wait(fraction='99.99999%', peak='0.00239')
    g.change('patch-y', '72')
    g.wait(fraction='99.99998%', peak='0.00246', brush='Patch centre (24, 72)  ·  Local edit  ·  Seed 49226')
    g.layout('tile0 tile1 tile2 brush')


apps = ['cellular-memory', 'causal-language', 'texture-editing']
requested = argv[2:] or apps
assert set(requested) <= set(apps), requested
with sync_playwright() as api:
    browser = api.chromium.launch(channel='chrome', headless=True)
    try:
        passage = reference(browser) if 'causal-language' in requested else None
        for width in (1366, 390):
            for app in requested:
                context = browser.new_context(viewport={'width': width, 'height': 920},
                                              has_touch=True, reduced_motion='reduce')
                try:
                    guest = Guest(context.new_page(), width, app)
                    if app == 'cellular-memory':
                        memory(guest)
                    elif app == 'causal-language':
                        language(guest, passage)
                    else:
                        texture(guest)
                    guest.finish()
                    print('Selected research', app, width, 'passed', flush=True)
                finally:
                    context.close()
    finally:
        browser.close()
