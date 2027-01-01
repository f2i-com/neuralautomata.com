"""Offline lab interaction and visual consistency checks with Python Playwright."""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from pack import BASE, OUTPUT, render


def exercise(browser,source,width,preview):
    touch=width<=820
    page=browser.new_page(viewport={"width":width,"height":940},offline=True,has_touch=touch,
                          reduced_motion='reduce' if width==320 else 'no-preference')
    page.set_default_timeout(20000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
    if browser.browser_type.name=='webkit':
        # Windows WebKit can block local file navigation when offline.
        page.set_content(source.read_text(encoding='utf8'))
    else:
        page.goto(source.as_uri())
    page.wait_for_selector('#lab')
    page.evaluate('document.fonts.ready')

    def click(q):
        target=page.locator(q)
        target.tap() if touch else target.click()
    def layout():
        assert not errors,errors
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not page.is_visible('#alert'),page.inner_text('#alert')
        overflow=page.evaluate("""Array.from(document.querySelectorAll(
          'button,nav,.pair,.line,.record,.prob,.inputbar,.panel,.reading,.playback,dialog,.card,#map,.flow,.entity,.edge,#rewrite,.attributes,#trial,.pager,.queryLinks,.record'))
          .filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+2)
          .map(x=>[x.id||x.className||x.textContent,x.scrollWidth-x.clientWidth])""")
        assert not overflow,(width,overflow)
    def outputs(panel,labels):
        actual=page.locator('#'+panel+' .result').all_text_contents()
        assert actual==labels,(actual,labels)

    def close():
        click('#detail .close')
    def query(q):
        page.fill('#ask',q)
        click('#askForm button')
    def export():
        with page.expect_download() as event:
            click('#save')
        data=json.loads(event.value.path().read_text(encoding='utf8'))
        assert data['version']=='1.8'
        return data
    def preset(k):
        page.select_option('#preset',k)
        layout()

    def capture(name):
        if preview and width==1366:
            page.evaluate('document.activeElement.blur()')
            page.mouse.move(1,1)
            page.screenshot(path=BASE/name,full_page=True)
    def trial(values):
        outputs('trial',values)
        assert page.locator('#cells button').count()==16
        layout()
    def edge(k):
        click('#graph [data-index="'+str(k)+'"]')

    layout()
    outputs('answers',['Unknown','baker'])
    assert page.locator('#graph .edge').count()==2
    assert page.locator('#graph path').count()==2
    assert 'Hobart' in page.inner_text('#graph')
    assert 'Baran works as a baker' in page.inner_text('#clause')
    assert 'Nadiya' in page.inner_text('#sources')
    capture('preview.png')
    click('#details')
    assert 'where he works' in page.inner_text('#content')
    assert 'baker' in page.inner_text('#content .quote')
    assert page.locator('#content .attributes span').count()==4
    assert 'Name binding' in page.inner_text('#content')
    layout()
    click('#content .pager button:first-child')
    assert 'Hobart' in page.inner_text('#content .quote')
    click('#content .queryLinks button:first-child')
    outputs('answers',['Unknown','Hobart'])
    assert page.input_value('#ask')=='Where does Baran live?'
    click('#sources .record')
    assert 'Nadiya' in page.inner_text('#content .attributes')
    layout();close()
    edge(1)
    outputs('answers',['Unknown','baker'])
    click('#inspect')
    assert 'baker' in page.inner_text('#content .focus')
    assert page.locator('#content .focus .readingPart').count()==2
    layout();close()
    click('#parse')
    assert page.locator('#content .pair').count()==5
    layout();close()
    click('#answers .focus button')
    assert page.locator('#content .prob').count()==30
    layout();close()
    click('[data-view=people]')
    layout()
    assert page.locator('#facts tbody tr').count()==2
    assert page.locator('#facts td.changed').count()>=2
    click('#facts tbody tr:nth-child(2) td:nth-child(4) button')
    outputs('answers',['Unknown','baker'])
    click('[data-view=grid]')
    trial(['baker','baker'])
    assert page.locator('#cells [aria-pressed=true]').count()==0
    click('#readout')
    trial(['baker','baker'])
    assert page.locator('#cells button').last.inner_text()=='0%'
    assert '79.03%' in page.inner_text('#evidence')
    page.select_option('#mode','clamp')
    trial(['baker','Unknown'])
    assert 'baker' in page.inner_text('#evidence')
    click('#none')
    trial(['baker','baker'])
    page.select_option('#mode','erase')
    click('#cells button:first-child')
    page.eval_on_selector('#wait',"(x)=>{x.value=20;x.dispatchEvent(new Event('input'))}")
    assert page.inner_text('#ticks')=='20'
    trial(['baker','Unknown'])
    capture('grid.png')
    if not touch:
        page.focus('#wait');page.keyboard.press('ArrowRight')
        assert page.input_value('#wait')=='21'
    setup=export()
    assert setup['view']=='grid' and setup['probe']['cells']==[0]
    assert page.evaluate('s=>Recall18.run(s.transcript,s.question,s.probe).answer',setup)=='Unknown'
    click('#all');trial(['baker','Unknown'])
    click('#reset');trial(['baker','baker'])
    click('#back')
    preset('chain')
    outputs('answers',['Unknown','Cécile'])
    assert page.locator('#graph .edge').count()==2
    assert page.locator('#graph path').count()==2
    if width==820 or width>=1024:
        assert page.locator('#graph .entity').all_text_contents()==['Akio','Cécile','Eoin']
    query('Who follows Cécile?')
    assert page.locator('#answers .focus .result').inner_text()=='Akio'
    click('#sources .link')
    assert 'Incoming' in page.inner_text('#content')
    layout();close()
    click('[data-view=grid]')
    assert not page.is_visible('#options')
    layout();click('#back')
    query('Who does Cécile follow?')
    assert page.locator('#answers .focus .result').inner_text()=='Eoin'
    preset('linked')
    assert page.locator('#graph .edge').count()==3
    assert page.locator('#answers .focus .result').inner_text()=='Perth'
    capture('linked.png')
    for q,answer in [('Who does Amara help?','Niko'),('Who does Niko trust?','Lúcia')]:
        query(q)
        assert page.locator('#answers .focus .result').inner_text()==answer
    preset('mixed')
    outputs('answers',['Unknown','blue'])
    assert page.locator('#graph .edge').count()==3
    preset('correction')
    outputs('answers',['Vera','Vera'])
    click('#turns li:first-child button')
    outputs('answers',['Darwin','Darwin'])
    click('#details')
    assert 'Perth' in page.inner_text('#content')
    assert 'Darwin' in page.inner_text('#content')
    click('#content > button')
    assert page.input_value('#draft').startswith('Mika:')
    click('#editor .close')
    preset('dispute')
    outputs('answers',['pilot','Conflict'])
    page.fill('#message','Jin: I take that back.')
    click('#add')
    outputs('answers',['Unknown','baker'])
    preset('direction')
    outputs('answers',['Davi','Davi'])
    preset('replies')
    outputs('answers',['Perth','Perth'])
    click('#turns li:nth-child(4) button')
    outputs('answers',['Sydney','Sydney'])
    preset('unsafe')
    outputs('answers',['Unknown','Unknown'])
    assert page.locator('#graph .edge').count()==0
    click('#editAll')
    page.fill('#draft','Yuri: Mari lives in Darwin.\nZara: Kai likes gold.')
    click('#apply')
    query('Where does Mari live?')
    outputs('answers',['Darwin','Darwin'])
    setup=export()
    assert setup['view']=='conversation'
    assert page.evaluate('s=>Recall18.run(s.transcript,s.question).answer',setup)=='Darwin'
    query('I retract that.')
    outputs('answers',['Skipped','Skipped'])
    layout()
    click('#help');layout();close()
    preset('place')
    outputs('answers',['Unknown','baker'])
    page.close()
    print('Passed',browser.browser_type.name,width,source.name,flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--browser',choices=('chrome','chromium','firefox','webkit'),default='chrome')
    parser.add_argument('--width',type=int,nargs='+',default=[1366,820,375,320])
    parser.add_argument('--executable')
    parser.add_argument('--preview',action='store_true')
    args=parser.parse_args()
    assert render()==OUTPUT.read_bytes(),'Rebuild the standalone lab first.'
    with sync_playwright() as p:
        engine=p.chromium if args.browser=='chrome' else getattr(p,args.browser)
        options=dict(channel='chrome') if args.browser=='chrome' else {}
        if args.executable:options['executable_path']=args.executable
        b=engine.launch(headless=True,**options)
        for width in args.width:
            source=BASE/'index.html' if width==820 and args.browser!='webkit' else OUTPUT
            exercise(b,source,width,args.preview)
        b.close()
