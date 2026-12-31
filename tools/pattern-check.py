"""Exercise Pattern lab controls on disk, a preview server, or the production site."""
from pathlib import Path
from sys import argv
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parent.parent
base=argv[1].rstrip('/')+'/' if len(argv)>1 else (root/'site').as_uri()+'/'
url=base+'experiments/'+('index.html' if base.startswith('file:') else '')
errors=[]

def test(browser, fallback=False):
    p=browser.new_page(viewport={'width':1366,'height':940},reduced_motion='reduce',has_touch=True)
    p.set_default_timeout(10000)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('response',lambda r:errors.append(str(r.status)+' '+r.url) if r.status>=400 else None)
    p.on('console',lambda m:errors.append(m.text[:200]) if m.type=='error' else None)
    if fallback:
        p.add_init_script('Object.defineProperty(window,"WebAssembly",{value:undefined})')
    def ready(mode):
        p.wait_for_selector('.bench.'+mode+':not(.loading)')
        expect(p.locator('#processor')).to_contain_text('JavaScript' if fallback else 'WebAssembly')
        assert p.is_visible('[data-notes="'+mode+'"]')
    def select(mode):
        p.click('.lab-nav summary')
        p.click('[data-demo="'+mode+'"]')
        ready(mode)
    def step(n=1):
        p.locator('#forward').evaluate('(el,n)=>new Promise(async resolve=>{for(let i=0;i<n;i++){el.click();await new Promise(r=>setTimeout(r,0))}resolve()})',n)
    def check(selector,text):
        expect(p.locator(selector)).to_contain_text(text)
    def width():
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth'),p.url
    p.goto(url+'#bloom')
    ready('bloom')
    check('#left-meter','99.2%')
    check('#ticks','Step 90')
    p.click('#corners')
    check('#left-meter','Overlap 0.0%')
    check('#right-meter','Signal 0.1%')
    p.click('[data-choice="signal"]')
    if not fallback:
        step(72)
        check('#message','Back to 95%')
        check('#ticks','Step 162')
    p.click('#empty')
    step(2)
    check('#right-meter','Signal 0.0%')
    p.click('#grow')
    expect(p.locator('#ticks')).not_to_have_text('Step 0')
    p.click('#run')
    p.click('#reset-pattern')
    ready('bloom')
    p.focus('#board')
    p.keyboard.press('ArrowLeft')
    p.keyboard.press('Space')
    expect(p.locator('#left-meter')).not_to_have_text('Overlap 99.2%')
    select('afterimage')
    p.click('#wipe')
    step(8)
    check('#left-meter','Input cut 0.0%')
    check('#right-meter','Replay 100.0%')
    p.select_option('#motif','lace')
    p.click('#surface')
    step()
    check('#left-meter','Input cut 100.0%')
    p.uncheck('#copies')
    p.click('#surface')
    step()
    check('#left-meter','Input cut 0.0%')
    p.check('#copies')
    p.click('#scatter')
    step(8)
    check('#message','After eight steps')
    select('pulse')
    p.select_option('#preset','gates')
    p.uncheck('#paced')
    def opening(n):
        p.locator('#gap').evaluate('(el,n)=>{el.value=n;el.dispatchEvent(new Event("input"))}',n)
    opening(1)
    step(32)
    check('#right-meter','waiting')
    check('#message','stalled')
    opening(2)
    step(28)
    check('#right-meter','Passed · 28')
    if not fallback:
        step(104)
        check('#message','Right edge reached at step 132.')
    # Pulse Garden has separate links for launch and download.
    launch=p.locator('.softn:not([download])')
    assert launch.count()==1
    assert launch.evaluate("a=>a.href").split('#')[-1]=='pulse'
    assert '/softn/' in launch.evaluate("a=>a.href")
    with p.expect_download() as dl:
        p.click('.softn[download]')
    assert Path(dl.value.path()).read_bytes()==(root/'experiments/pulse/pulse-garden.softn').read_bytes()
    p.set_viewport_size({'width':390,'height':870})
    p.select_option('#preset','blank')
    p.tap('#board')
    expect(p.locator('#left-meter')).not_to_have_text('0 firing')
    p.click('[data-choice="wall"]')
    p.tap('#board')
    check('#left-meter','0 firing')
    for key in ['bloom','afterimage','pulse']:
        select(key)
        for w in [320,390,751,821,1024,1440]:
            p.set_viewport_size({'width':w,'height':920})
            width()
            assert p.locator('#board').evaluate('e=>{const a=e.getBoundingClientRect(), b=e.parentElement.getBoundingClientRect();return a.y>=b.y-1&&a.bottom<=b.bottom+1}')
        with p.expect_download() as dl:
            p.locator('[data-notes="'+key+'"] a[download]').click()
        raw=Path(dl.value.path()).read_bytes().replace(b'\r\n',b'\n')
        assert raw==(root/f'experiments/{key}/measurements.csv').read_bytes().replace(b'\r\n',b'\n')
    p.close()
    assert not errors,errors
    print('Pattern lab passed on',base,'JavaScript' if fallback else 'WebAssembly')

with sync_playwright() as api:
    browser=api.chromium.launch(channel='chrome',headless=True)
    test(browser)
    test(browser,True)
    browser.close()
