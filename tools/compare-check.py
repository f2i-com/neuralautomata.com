"""Check frame capture, measurements, local PNGs and navigation across Pattern lab."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright,expect

base=(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4190').rstrip('/')+'/experiments/'
errors=[]
with sync_playwright() as api:
    browser=api.chromium.launch(channel='chrome',headless=True)
    page=browser.new_page(viewport={'width':1280,'height':900},reduced_motion='reduce',has_touch=True)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:240]) if m.type=='error' else None)
    page.set_default_timeout(9500)
    # Simulate returning with an old bare stylesheet cached. The page must
    # fetch the new URL even when the previous entry hasn't expired.
    stale=[]
    def previous(route):
        stale.append(route.request.url)
        route.fulfill(content_type='text/css',body='.compare figcaption{position:absolute}')
    page.route('**/patterns.css',previous)
    page.goto(base)
    items=page.locator('.lab-nav [data-key]').evaluate_all('a=>a.map(e=>[e.dataset.key,e.href])')
    assert len(items)==len(list((Path(__file__).resolve().parents[1]/'site/experiments').glob('*/index.html')))+3
    saved='#frames figure:first-child'
    live='#frames figure:last-child'
    def capture(sel):
        return page.locator(sel).evaluate('e=>[e.innerText,e.querySelector("canvas").toDataURL()]')
    for key,url in items:
        page.goto(url)
        classic=key in ['afterimage','bloom','pulse']
        page.wait_for_selector('.bench.'+key+':not(.loading)' if classic else '#trial[data-ready=yes]')
        expect(page.locator('#frames')).to_be_hidden()
        page.tap('#keep')
        expect(page.locator('#frames')).to_be_visible()
        assert page.locator(saved).evaluate("""panel=>{
            const cap=panel.querySelector('figcaption').getBoundingClientRect()
            const box=panel.getBoundingClientRect()
            return cap.top>=box.top && cap.bottom<=panel.querySelector('canvas').getBoundingClientRect().top+1
        }"""),key
        assert not stale,stale
        assert page.locator('.compare-tools').evaluate("""bar=>{
            const tools=getComputedStyle(bar)
            const [a,b]=Array.from(document.querySelectorAll('#frames figure'),e=>e.getBoundingClientRect())
            return tools.display==='flex' && parseFloat(tools.gap)>0 && b.left>a.right && a.top===b.top &&
              a.top>document.querySelector('#plot,#board').getBoundingClientRect().bottom
        }"""),key
        frozen=capture(saved)
        assert frozen[0] and len(frozen[1])>110
        if key=='afterimage':
            assert page.locator(saved+' canvas').evaluate('e=>e.width>document.querySelector("#board").width*2')
        if key=='freeze':
            assert 'Freeze outside' in frozen[0],frozen[0]
        if key=='copy':
            page.tap('#example')
            expect(page.locator(live+' span')).to_have_text('Step 15')
            expect(page.locator(live+' p')).to_contain_text('Pixels off target 598')
            assert capture(live)[1]!=frozen[1]
        elif key=='recall':
            page.tap('#teach')
            expect(page.locator(live+' span')).to_have_text('Step 5')
            page.tap('#ask')
            expect(page.locator(live+' p')).to_contain_text('Next word teal')
            assert capture(live)[1]!=frozen[1]
        elif classic:
            page.tap('#forward')
        else:
            page.tap('#reset')
            expect(page.locator(live+' span')).to_have_text(page.locator('#counter').inner_text())
            page.tap('#step')
            expect(page.locator(live+' span')).to_have_text(page.locator('#counter').inner_text())
        assert capture(saved)==frozen,key
        if key in ('copy','afterimage','chase','sort','clock','bloom','recall'):
            with page.expect_download() as download:
                page.tap('#save-frames')
            png=Path(download.value.path()).read_bytes()
            assert png.startswith(b'\x89PNG') and int.from_bytes(png[16:20],'big')==1600
        page.set_viewport_size({'width':320,'height':740})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),key
        page.tap('#keep')
        if key=='copy':expect(page.locator(saved+' span')).to_have_text('Step 15')
        if key in ('bloom','afterimage'):
            page.goto(base+('#pulse' if key=='bloom' else '#bloom'))
        else:
            page.tap('#discard')
        expect(page.locator('#frames')).to_be_hidden()
        page.set_viewport_size({'width':1280,'height':900})
        assert not errors,(key,errors)
        print(key,'comparison passed',flush=True)
    browser.close()
