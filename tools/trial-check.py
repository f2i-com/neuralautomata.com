"""Chrome checks for live graphs and the eighteen locally hosted SoftN containers."""
from pathlib import Path
from sys import argv
from time import monotonic
from zipfile import ZipFile
from io import BytesIO
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parent.parent
base=(argv[1] if len(argv)>1 else 'http://127.0.0.1:4190').rstrip('/')+'/'
new=['copy','sort','chase']
neighbours=['snow','sync','vote']
emergence=['ink','jam','pile']
kits={'copy':('rules',new),'snow':('neighbours',neighbours),'ink':('emergence',emergence)}
trials=new+([] if '--new' in argv else neighbours+emergence+['influence','traffic','clock'])
apps=trials+([] if '--new' in argv else ['reach','relay','swap','freeze','maze','pulse'])
errors=[]
# Expected example outcomes after the manual controls below.
examples={'ink':('left','Neutral bias'),'jam':('value0','35 / 35'),'pile':('counter','Round 32'),
          'swap':('value2','4 / 4'),'freeze':('counter','Step 60'),'maze':('value1','Step 115'),
          'traffic':('note2','2 failed'),'clock':('note1','1024 correct'),'influence':('right','2 of 2 correct')}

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
    for key in trials+([] if '--new' in argv else ['swap','freeze','maze']):
        p.goto(base+'experiments/'+key+'/')
        p.wait_for_selector('#trial[data-ready=yes]')
        expect(p.locator('#processor')).to_contain_text('JavaScript' if cpu else 'WebAssembly')
        if key=='copy':
            expect(p.locator('#counter')).to_have_text('Step 16')
            expect(p.locator('#value0')).to_have_text('34')
            expect(p.locator('#value1')).to_have_text('8 / 8')
            expect(p.locator('#value2')).to_have_text('0')
            p.tap('#example')
            expect(p.locator('#counter')).to_have_text('Step 15')
            expect(p.locator('#value1')).to_have_text('0 / 8')
            expect(p.locator('#value2')).to_have_text('598')
            p.tap('#example')
            expect(p.locator('#counter')).to_have_text('Step 16')
            expect(p.locator('#value1')).to_have_text('8 / 8')
            p.tap('#pixel0')
            expect(p.locator('#pixel0')).to_have_attribute('aria-pressed','true')
            expect(p.locator('#value0')).to_have_text('35')
            p.tap('#clearstamp')
            expect(p.locator('#pixel0')).to_have_attribute('aria-pressed','false')
            expect(p.locator('#value0')).to_have_text('0')
            p.tap('#pixel0')
            expect(p.locator('#value0')).to_have_text('1')
            p.tap('#t32')
            expect(p.locator('#counter')).to_have_text('Step 32')
            expect(p.locator('#value1')).to_have_text('8 / 8')
            expect(p.locator('#value2')).to_have_text('0')
            for design,count in [('boat','26'),('rocket','17'),('heart','34')]:
                p.tap('#'+design)
                expect(p.locator('#value0')).to_have_text(count)
            p.select_option('#sides','4')
            expect(p.locator('#value1')).to_have_text('4 / 4')
            expect(p.locator('#value2')).to_have_text('0')
        if key=='sort':
            expect(p.locator('#counter')).to_have_text('Step 32')
            expect(p.locator('#value0')).to_have_text('0')
            expect(p.locator('#value2')).to_have_text('Step 31')
            p.tap('#example')
            expect(p.locator('#mode')).to_have_value('cut')
            expect(p.locator('#value0')).to_have_text('105')
            p.tap('#example')
            expect(p.locator('#mode')).to_have_value('alternate')
            expect(p.locator('#value0')).to_have_text('0')
            p.select_option('#values','raw')
            expect(p.locator('#value0')).to_have_text('28')
            p.select_option('#values','centred')
            p.select_option('#order','near')
            expect(p.locator('#value1')).to_have_text('31')
            p.select_option('#order','reverse')
            expect(p.locator('#value1')).to_have_text('496')
            p.select_option('#size','64')
            p.tap('#t64')
            expect(p.locator('#value2')).to_have_text('Step 64')
            expect(p.locator('#play')).to_have_text('Replay')
        if key=='chase':
            expect(p.locator('#counter')).to_have_text('Step 96')
            expect(p.locator('#value0')).to_have_text('461')
            expect(p.locator('#value1')).to_have_text('1766')
            p.tap('#example')
            expect(p.locator('#start')).to_have_value('random')
            expect(p.locator('#value0')).to_have_text('4096')
            expect(p.locator('#value1')).to_have_text('0')
            p.tap('#need4')
            expect(p.locator('#value0')).to_have_text('0')
            p.tap('#need3')
            expect(p.locator('#value0')).to_have_text('450')
            p.select_option('#seed','17')
            p.tap('#need4')
            expect(p.locator('#value0')).to_have_text('7')
            expect(p.locator('#value1')).to_have_text('28')
            p.tap('#need2')
            expect(p.locator('#value0')).to_have_text('4096')
            expect(p.locator('#value1')).to_have_text('0')
        if key=='snow':
            expect(p.locator('#value2')).to_have_text('1661')
            p.tap('#example')
            expect(p.locator('#value2')).to_have_text('0')
            p.select_option('#growth','solid')
            expect(p.locator('#value1')).to_have_text('4921')
            p.check('#extra')
            expect(p.locator('#value1')).to_have_text('5002')
            p.tap('#t1')
            expect(p.locator('#value0')).to_have_text('7')
            p.tap('#example')
            expect(p.locator('#growth')).to_have_value('solid')
            expect(p.locator('#counter')).to_have_text('Step 1')
        if key=='sync':
            expect(p.locator('#value0')).to_have_text('122 / 144')
            p.tap('#example')
            expect(p.locator('#value2')).to_have_text('Step 48')
            p.tap('#example')
            expect(p.locator('#value0')).to_have_text('72 / 144')
            p.select_option('#links','off')
            expect(p.locator('#value0')).to_have_text('41 / 144')
            p.select_option('#seed','4')
            p.select_option('#links','gate')
            p.tap('#t160')
            expect(p.locator('#value2')).to_have_text('Step 88')
        if key=='vote':
            expect(p.locator('#value2')).to_have_text('153')
            p.tap('#t35')
            expect(p.locator('#value2')).to_have_text('0')
            p.tap('#example')
            expect(p.locator('#value2')).to_have_text('324')
            p.tap('#example')
            expect(p.locator('#note2')).to_contain_text('44')
            p.select_option('#shape','scatter')
            expect(p.locator('#value1')).to_have_text('50')
        if key=='ink':
            expect(p.locator('#value2')).to_have_text('44')
            expect(p.locator('#note0')).to_have_text('1330 boundaries')
            p.tap('#stripes')
            expect(p.locator('#value2')).to_have_text('6')
            p.select_option('#reference','fixed')
            p.tap('#holes')
            expect(p.locator('#value0')).to_have_text('100.0%')
            expect(p.locator('#value1')).to_have_text('77.4%')
            p.focus('#bias')
            p.keyboard.press('ArrowLeft')
            expect(p.locator('#bias-value')).to_have_text('+14 pp')
            p.tap('#spots')
            expect(p.locator('#value0')).to_have_text('0.0%')
            p.tap('#newseed')
            expect(p.locator('#legend')).to_contain_text('Seed 2')
            p.tap('#first')
            expect(p.locator('#value2')).to_have_text('44')
        if key=='jam':
            expect(p.locator('#value2')).to_have_text('49 sites')
            expect(p.locator('#value1')).to_have_text('30')
            p.tap('#light')
            expect(p.locator('#value0')).to_have_text('35 / 35')
            p.tap('#peak')
            expect(p.locator('#value0')).to_have_text('50 / 50')
            p.tap('#at1')
            expect(p.locator('#value0')).to_have_text('2 / 50')
            p.select_option('#start','even')
            expect(p.locator('#value0')).to_have_text('50 / 50')
            p.select_option('#view','gaps')
            expect(p.locator('#legend')).to_contain_text('gap')
            p.focus('#cars')
            p.keyboard.press('End')
            expect(p.locator('#value0')).to_have_text('1 / 99')
        if key=='pile':
            expect(p.locator('#value2')).to_have_text('185')
            p.tap('#split')
            expect(p.locator('#value2')).to_have_text('993')
            expect(p.locator('#counter')).to_have_text('Round 226')
            p.tap('#finish')
            expect(p.locator('#counter')).to_have_text('Round 664')
            expect(p.locator('#value2')).to_have_text('0')
            expect(p.locator('#value0')).to_have_text('338752')
            p.tap('#original')
            expect(p.locator('#value2')).to_have_text('185')
            p.select_option('#layout','point')
            expect(p.locator('#value2')).to_have_text('0')
            p.select_option('#view','work')
            expect(p.locator('#legend')).to_contain_text('toppled')
            p.select_option('#layout','twins')
            p.select_option('#grains','512')
            p.tap('#finish')
            expect(p.locator('#counter')).to_have_text('Round 41')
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
        if key in trials:
            with p.expect_download() as dl:
                p.locator('.experiment-text a[download][href$=".csv"]').click()
            assert Path(dl.value.path()).read_bytes()==(root/f'site/data/{key}.csv').read_bytes()
        if key in kits:
            with p.expect_download() as dl:
                p.locator('.experiment-text a[download][href$=".zip"]').click()
            kit=Path(dl.value.path()).read_bytes()
            name,members=kits[key]
            assert kit==(root/f'site/downloads/{name}.zip').read_bytes()
            with ZipFile(BytesIO(kit)) as z:
                assert z.testzip() is None
                for app in members:
                    assert z.read(app+'.softn')==(root/'site/downloads'/(app+'.softn')).read_bytes()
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
        if key in examples:
            outcome=examples[key]
            p.tap('#example')
            expect(p.locator('#'+outcome[0])).to_contain_text(outcome[1])
        layout(p)
        for w in [320,390,768,821,1150,1440,width]:
            p.set_viewport_size({'width':w,'height':940})
            layout(p)
        p.click('#reset')
        expect(p.locator('#counter')).to_have_text('Tick 0' if key=='clock' else 'Round 0' if key=='pile' else 'Step 0')
        p.click('#step')
        expect(p.locator('#counter')).to_have_text('Tick 1' if key=='clock' else 'Round 1' if key=='pile' else 'Step 1')
        if key in new:
            p.tap('#play')
            expect(p.locator('#play')).to_have_text('Pause')
            expect(p.locator('#counter')).not_to_have_text('Step 1')
            p.tap('#play')
            expect(p.locator('#play')).to_have_text('Run')
        print(key,width,'CPU' if cpu else 'WASM','passed',flush=True)
    p.close()

portable_examples={'ink':('left','Fixed 50%'),'jam':('value0','35 / 65'),'pile':('counter','Round 389'),
                   'swap':('value2','4 / 4'),'freeze':('counter','Step 30'),'maze':('value1','Step 78'),
                   'traffic':('note2','2 failed'),'clock':('note1','163 correct'),'influence':('value2','0.00%')}

def portable(width):
    p=create(width)
    # Test adapter for the supported mountSoftNContainer return value. Only
    # expose the guest document to this test. Guest bytes are unchanged.
    def expose(route):
        response=route.fetch()
        script=response.text().replace('loading.hidden=true;', 'window.testRoot=app.shadowRoot;loading.hidden=true;')
        route.fulfill(response=response,body=script)
    p.route('**/player.js*',expose)
    def check(name,text):
        limit=monotonic()+8
        while monotonic()<limit:
            actual=p.evaluate('id=>window.testRoot?.querySelector("#"+id)?.textContent',name)
            if actual and (actual.strip()==text if key in new else text in actual):return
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
        if key=='copy':
            check('counter','Step 16')
            check('value1','8 / 8')
            check('value2','0')
            press('example')
            check('counter','Step 15')
            check('value1','0 / 8')
            check('value2','598')
            press('example')
            check('value1','8 / 8')
            press('clearstamp')
            check('value0','0')
            press('pixel0')
            check('value0','1')
            press('t32')
            check('counter','Step 32')
            check('value1','8 / 8')
            check('value2','0')
            for design,count in [('boat','26'),('rocket','17'),('heart','34')]:
                press(design)
                check('value0',count)
        if key=='sort':
            check('counter','Step 32')
            check('value0','0')
            check('value2','Step 31')
            press('example')
            check('value0','105')
            press('example')
            check('value0','0')
            check('value2','Step 31')
        if key=='chase':
            check('counter','Step 96')
            check('value0','461')
            check('value1','1766')
            press('example')
            check('value0','4096')
            check('value1','0')
            press('need4')
            check('value0','0')
            press('need3')
            check('value0','450')
            press('need2')
            check('value0','4096')
            check('value1','0')
        if key in new:
            press('reset')
            check('counter','Step 0')
            press('step')
            check('counter','Step 1')
        if key=='snow':
            check('value2','1661')
            press('example')
            check('value1','2545')
            press('t1')
            check('counter','Step 1')
        if key=='sync':
            check('value0','122 / 144')
            press('example')
            check('value2','Step 48')
            press('example')
            check('value0','72 / 144')
        if key=='vote':
            check('value2','153')
            press('example')
            check('value2','324')
            press('example')
            check('note2','44')
        if key=='ink':
            check('value2','44')
            press('holes')
            check('value1','77.4%')
            press('stripes')
            check('value2','6')
            press('newseed')
            check('legend','Seed 2')
            press('at1')
            check('counter','Step 1')
        if key=='jam':
            check('value2','49 sites')
            press('peak')
            check('value0','50 / 50')
            press('at1')
            check('value0','2 / 50')
            press('light')
            press('at100')
            check('value0','35 / 35')
        if key=='pile':
            check('value2','185')
            press('split')
            check('value2','993')
            press('finish')
            check('counter','Round 664')
            check('value0','338752')
            press('original')
            check('value2','185')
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
        if key in portable_examples:
            press('example')
            check(*portable_examples[key])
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
