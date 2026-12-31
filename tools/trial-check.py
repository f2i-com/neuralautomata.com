"""Chrome checks for live graphs and the nine locally hosted SoftN containers."""
from pathlib import Path
from sys import argv
from time import monotonic
from zipfile import ZipFile
from io import BytesIO
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parent.parent
base=(argv[1] if len(argv)>1 else 'http://127.0.0.1:4190').rstrip('/')+'/'
new=['influence','traffic','clock']
apps=new+([] if '--new' in argv else ['reach','relay','swap','freeze','maze','pulse'])
errors=[]

def create(width):
    page=browser.new_page(viewport={'width':width,'height':940},has_touch=True,reduced_motion='reduce')
    page.set_default_timeout(9000)
    page.on('console',lambda m: errors.append(m.text[:280]) if m.type=='error' else None)
    page.on('pageerror',lambda e: errors.append(str(e)[:280]))
    page.on('response',lambda r: errors.append([r.status,r.url]) if r.status>=400 else None)
    return page

def layout(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),page.url
    assert not errors,errors[:5]

def site(width,cpu=False):
    p=create(width)
    if cpu:
        p.add_init_script('Object.defineProperty(window,"WebAssembly",{value:undefined})')
    for key in new+([] if '--new' in argv else ['swap','freeze','maze']):
        p.goto(base+'experiments/'+key+'/')
        p.wait_for_selector('#trial[data-ready=yes]')
        expect(p.locator('#processor')).to_contain_text('JavaScript' if cpu else 'WebAssembly')
        if key=='influence':
            expect(p.locator('#right')).to_have_text('2 of 2 correct')
            p.tap('#i2')
            expect(p.locator('#value2')).to_have_text('0.00%')
            p.tap('#i3')
            expect(p.locator('#value2')).to_have_text('23.49%')
            p.select_option('#links','topk')
            expect(p.locator('#value2')).to_have_text('0.00%')
            p.tap('#i10')
            expect(p.locator('#value2')).to_have_text('0.57%')
            p.select_option('#links','off')
            expect(p.locator('#value2')).to_have_text('0.00%')
            p.tap('#pair')
            expect(p.locator('#left')).to_contain_text('Pair 2')
            p.focus('#distance')
            p.keyboard.press('Home')
            expect(p.locator('#left')).to_contain_text('position 43')
        if key=='traffic':
            expect(p.locator('#value0')).to_have_text('Step 24')
            expect(p.locator('#value1')).to_have_text('Step 32')
            p.tap('#route0')
            expect(p.locator('#note2')).to_contain_text('2 failed')
            p.focus('#delay')
            for k in range(3): p.keyboard.press('ArrowRight')
            expect(p.locator('#value1')).to_have_text('Lost')
            p.keyboard.press('ArrowRight')
            expect(p.locator('#value1')).to_have_text('Step 28')
            expect(p.locator('#route0')).to_have_text('2')
            p.tap('#route8')
            expect(p.locator('#note2')).to_contain_text('2 delivered')
        if key=='clock':
            expect(p.locator('#note0')).to_contain_text('163 correct')
            expect(p.locator('#note1')).to_contain_text('629 correct')
            p.select_option('#noise','time')
            expect(p.locator('#note1')).to_contain_text('163 correct')
            p.select_option('#match','transfer')
            expect(p.locator('#note1')).to_contain_text('11 correct')
            p.select_option('#noise','transfer')
            expect(p.locator('#note1')).to_contain_text('163 correct')
            p.select_option('#denominator','0')
            expect(p.locator('#note1')).to_contain_text('1024 correct')
            p.tap('#c32')
            expect(p.locator('#counter')).to_have_text('Move 32')
        if key in new:
            with p.expect_download() as dl:
                p.locator('.experiment-text a[download]').click()
            assert Path(dl.value.path()).read_bytes()==(root/f'site/data/{key}.csv').read_bytes()
        if key=='swap':
            expect(p.locator('#value2')).to_have_text('4 / 4')
            p.tap('#exchange')
            expect(p.locator('#value2')).to_have_text('2 / 4')
            p.select_option('#bank','shared')
            expect(p.locator('#value2')).to_have_text('4 / 4')
            p.check('#noise')
            expect(p.locator('#value2')).to_have_text('1 / 4')
            p.click('#d128')
            expect(p.locator('#counter')).to_have_text('Step 128')
        if key=='freeze':
            p.tap('#f30')
            expect(p.locator('#counter')).to_have_text('Step 30')
            expect(p.locator('#note0')).to_contain_text('95% at 17')
            expect(p.locator('#note1')).to_contain_text('Below 95%')
            p.click('#f60')
            expect(p.locator('#note1')).to_contain_text('95% at 33')
            p.uncheck('#block')
            expect(p.locator('#counter')).to_have_text('Step 0')
            p.click('#f30')
            expect(p.locator('#note1')).to_contain_text('95% at 17')
        if key=='maze':
            expect(p.locator('#value0')).to_have_text('Step 67')
            expect(p.locator('#value1')).to_have_text('Step 115')
            expect(p.locator('#value2')).to_have_text('Step 115')
            for layer in ['lag','neural','bfs','wave']:
                p.tap('#'+layer)
                expect(p.locator('#'+layer)).to_have_attribute('aria-pressed','true')
            p.select_option('#gap','2')
            p.click('#play')
            expect(p.locator('#value1')).to_have_text('Step 78')
            p.click('#play')
        layout(p)
        for w in [320,390,768,821,1150,1440,width]:
            p.set_viewport_size({'width':w,'height':940})
            layout(p)
        p.click('#reset')
        expect(p.locator('#counter')).to_have_text('Move 0' if key=='clock' else 'Step 0')
        p.click('#step')
        expect(p.locator('#counter')).to_have_text('Move 1' if key=='clock' else 'Step 1')
        print(key,width,'CPU' if cpu else 'WASM','passed',flush=True)
    p.close()

def portable(width):
    p=create(width)
    # Test adapter for the supported mountSoftNContainer return value. Only
    # expose the guest document to this test. Guest bytes are unchanged.
    def expose(route):
        response=route.fetch()
        script=response.text().replace('loading.hidden=true;', 'window.testRoot=app.shadowRoot;loading.hidden=true;')
        route.fulfill(response=response,body=script)
    p.route('**/player.js',expose)
    def check(name,text):
        limit=monotonic()+8
        while monotonic()<limit:
            actual=p.evaluate('id=>window.testRoot?.querySelector("#"+id)?.textContent',name)
            if actual and text in actual:return
            p.wait_for_timeout(70)
        raise AssertionError((key,name,actual,text,errors))
    def press(name):
        xy=p.evaluate("""id=>{
          const e=testRoot.querySelector('#'+id)
          e.scrollIntoView({behavior:'instant',block:'center'})
          let b=e.getBoundingClientRect()
          return [b.left+b.width/2,b.top+b.height/2]
        }""",name)
        p.touchscreen.tap(*xy) if width<500 else p.mouse.click(*xy)
    for key in apps:
        p.goto(base+'softn/#'+key)
        p.wait_for_selector('#guest[data-running="'+key+'"]')
        p.wait_for_timeout(220)
        layout(p)
        if key=='influence':
            check('right','2 of 2 correct')
            press('i2')
            check('value2','0.00%')
            press('i3')
            check('value2','23.49%')
            press('pair')
            check('left','Pair 2')
        if key=='traffic':
            check('value1','Step 32')
            press('route0')
            check('note2','2 failed')
            press('route8')
            check('value0','Step 32')
            check('value1','Step 32')
        if key=='clock':
            check('note1','629 correct')
            press('c32')
            check('note0','629 correct')
            press('c128')
            check('note0','163 correct')
        if key=='reach':
            check('total','64 / 64')
            press('local')
            check('total','21 / 64')
        if key=='relay':
            check('arrival','34 steps')
            press('direct')
            check('arrival','56 steps')
            press('outer')
            check('arrival','No route')
        if key=='swap':
            check('value2','4 / 4')
            press('exchange')
            check('value2','2 / 4')
            press('d32')
            check('counter','32')
        if key=='freeze':
            press('f60')
            check('note0','95% at 17')
            check('note1','95% at 33')
        if key=='maze':
            press('reset')
            press('play')
            check('value1','Step 115')
            check('value2','Step 115')
        if key=='pulse':
            press('reset')
            press('step')
            check('counter','Step 1')
        layout(p)
        with p.expect_download() as dl:
            p.locator('[data-app="'+key+'"] a[download]').first.click()
        data=Path(dl.value.path()).read_bytes()
        assert data==(root/'site/downloads'/dl.value.suggested_filename).read_bytes()
        assert ZipFile(BytesIO(data)).testzip() is None
        print(key,width,'SoftN passed',flush=True)
        p.goto('about:blank')
    p.close()

with sync_playwright() as api:
    browser=api.chromium.launch(channel='chrome',headless=True)
    if '--apps' not in argv:
        site(1366)
        site(390,True)
    if '--graphs' not in argv:
        portable(1366)
        portable(390)
    browser.close()
    assert not errors,errors[:5]
