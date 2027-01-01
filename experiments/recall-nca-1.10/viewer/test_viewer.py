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
          'button,nav,.pair,.line,.record,.prob,.inputbar,.panel,.reading,.playback,dialog,.card,#map,.flow,.entity,.edge,#rewrite,.attributes,#trial,.pager,.queryLinks,#expansion,#views,#route,#fields,.by,.phrase,#comparison,#steps,.step,.lookupSources,#variation'))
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
        assert data['version']=='1.10'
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

    def comparison(values,status='Resolved'):
        assert page.is_visible('#comparison')
        assert not page.is_visible('#map')
        assert page.locator('#steps strong').all_text_contents()==values
        assert page.inner_text('#cmpStatus')==status
        assert not page.is_visible('#expansion')
        if status!='Resolved':
            assert 'No report added' in page.inner_text('#effect')
            assert not page.is_visible('#mapTab')
        layout()

    layout()
    outputs('answers',['Mara','Zita'])
    comparison(['Mara','Follows','Zita','Orla'])
    assert 'the same person as' in page.inner_text('#turns mark')
    assert 'Gwen' in page.inner_text('#support')
    assert 'Sanjay' in page.inner_text('#sources')
    assert 'Orla follows Zita.' in page.inner_text('#effect')
    capture('preview.png')
    click('#anchor')
    outputs('answers',['Zita','Zita'])
    assert 'Gwen' in page.inner_text('#sources')
    click('#recipient')
    outputs('answers',['Mara','Zita'])
    click('#support .record')
    assert 'Mara follows Zita' in page.inner_text('#content .quote')
    assert page.locator('#content .attributes span').count()==4
    layout();close()
    click('#fieldLookup')
    assert page.inner_text('#detailTitle')=='Field lookup'
    assert 'Mara trusts Ivo' in page.inner_text('#content .traceReport')
    layout();click('#content .traceReport')
    assert 'Mara trusts Ivo' in page.inner_text('#content .quote')
    close()
    click('#lookupValue')
    assert page.inner_text('#detailTitle')=='Field lookup'
    close()
    click('#prior')
    assert 'Gwen' in page.inner_text('#content .lookupSources')
    close()
    click('#details')
    assert 'Orla follows Zita' in page.inner_text('#content .quote')
    assert 'Sanjay' in page.inner_text('#content .attributes')
    layout();close()
    click('#mapTab')
    assert page.locator('#graph .edge').count()==1
    assert page.locator('#graph path').count()==1
    layout();edge(0)
    outputs('answers',['Mara','Zita'])
    click('#expansionTab')
    click('#inspect')
    assert 'Orla follows Zita' in page.inner_text('#content .focus')
    assert 'Orla follows Mara' in page.inner_text('#content .card:not(.focus)')
    layout();close()
    click('#parse')
    assert page.locator('#content .pair').count()==3
    layout();close()
    click('#answers .focus button')
    assert page.locator('#content .prob').count()==30
    layout();close()
    click('[data-field=trusts]')
    comparison(['Mara','Trusts','Ivo','Orla'])
    outputs('answers',['Mara','Ivo'])
    assert page.input_value('#ask')=='Who does Orla trust?'
    click('[data-field=helps]')
    comparison(['Mara','Helps','Unknown','Orla'],'Unknown')
    outputs('answers',['Mara','Unknown'])
    assert page.locator('#sources .record').count()==0
    click('[data-field=follows]')
    click('[data-view=people]')
    layout()
    assert page.locator('#facts tbody tr').count()==4
    assert page.locator('#facts td.changed').count()==1
    click('#facts td.changed button')
    outputs('answers',['Mara','Zita'])
    click('[data-view=grid]')
    trial(['Zita','Zita'])
    assert page.locator('#cells [aria-pressed=true]').count()==0
    click('#readout')
    trial(['Zita','Zita'])
    assert page.locator('#cells button').last.inner_text()=='0%'
    assert '79.03%' in page.inner_text('#evidence')
    page.select_option('#mode','clamp')
    trial(['Zita','Unknown'])
    assert 'Zita' in page.inner_text('#evidence')
    click('#none')
    trial(['Zita','Zita'])
    page.select_option('#mode','erase')
    click('#cells button:first-child')
    page.eval_on_selector('#wait',"(x)=>{x.value=20;x.dispatchEvent(new Event('input'))}")
    assert page.inner_text('#ticks')=='20'
    trial(['Zita','Unknown'])
    capture('grid.png')
    if not touch:
        page.focus('#wait');page.keyboard.press('ArrowRight')
        assert page.input_value('#wait')=='21'
    setup=export()
    assert setup['view']=='grid' and setup['probe']['cells']==[0]
    assert page.evaluate('s=>Recall110.run(s.transcript,s.question,s.probe).answer',setup)=='Unknown'
    click('#all');trial(['Zita','Unknown'])
    click('#reset');trial(['Zita','Zita'])
    click('#back')
    preset('across')
    comparison(['Mara','Follows','Zita','Orla'])
    assert 'Orla trusts Zita' in page.inner_text('#effect')
    outputs('answers',['Mara','Zita'])
    click('#anchor')
    assert page.input_value('#ask')=='Who does Mara follow?'
    click('#recipient')
    assert page.input_value('#ask')=='Who does Orla trust?'
    preset('city')
    outputs('answers',['Unknown','Darwin'])
    comparison(['Léa','Location','Darwin','Niko'])
    assert 'Tom' in page.inner_text('#sources')
    assert 'Ana' in page.inner_text('#support')
    click('#anchor')
    outputs('answers',['Darwin','Darwin'])
    preset('work')
    outputs('answers',['Unknown','nurse'])
    comparison(['Léa','Job','nurse','Niko'])
    preset('colour')
    outputs('answers',['Unknown','green'])
    comparison(['Léa','Colour','green','Niko'])
    preset('chain')
    outputs('answers',['Orla','Zita'])
    comparison(['Orla','Follows','Zita','Téo'])
    assert 'Ana' in page.inner_text('#sources')
    capture('chain.png')
    click('#support .record')
    assert 'Sanjay' in page.inner_text('#content .quote')
    assert 'Gwen' in page.inner_text('#content .lookupSources')
    click('#content .lookupSources .record')
    assert 'Gwen' in page.inner_text('#content .quote')
    layout();close()
    query('Who follows Zita?')
    assert 'Téo' in page.inner_text('#answers .focus .result')
    click('#sources .link')
    assert 'Incoming' in page.inner_text('#content')
    layout();close()
    click('[data-view=grid]')
    assert not page.is_visible('#options')
    layout();click('#back')
    preset('correction')
    outputs('answers',['Mara','Zita'])
    comparison(['Mara','Follows','Zita','Orla'])
    click('#anchor')
    outputs('answers',['Ivo','Ivo'])
    assert 'Zita' in page.inner_text('#support')
    click('#support .record')
    assert 'Ivo' in page.inner_text('#content')
    assert 'Zita' in page.inner_text('#content .quote')
    close()
    click('#recipient')
    outputs('answers',['Mara','Zita'])
    preset('conflict')
    outputs('answers',['Mara','Unknown'])
    comparison(['Mara','Follows','Conflict','Orla'],'Conflict')
    assert page.locator('#support .record').count()==2
    assert page.locator('#sources .record').count()==0
    capture('conflict.png')
    click('#anchor')
    outputs('answers',['Conflict','Conflict'])
    assert page.locator('#sources .record').count()==2
    click('#recipient')
    outputs('answers',['Mara','Unknown'])
    click('#details')
    assert not page.is_visible('#content .quote')
    assert 'No report added' in page.inner_text('#content')
    layout();close()
    preset('missing')
    outputs('answers',['Mara','Unknown'])
    comparison(['Mara','Follows','Unknown','Orla'],'Unknown')
    assert page.locator('#support .record').count()==0
    assert page.locator('#sources .record').count()==0
    preset('protect')
    outputs('answers',['Mara','Zita'])
    comparison(['Mara','Follows','Unknown','Orla'],'Unknown')
    click('#sources .record')
    assert 'Original turn 2' in page.inner_text('#content')
    close()
    preset('echo')
    outputs('answers',['Mara','Zita'])
    assert page.inner_text('#route .source .name')=='Orla'
    assert page.inner_text('#route .expanded .name')=='Téo'
    click('#prior')
    assert 'Sanjay' in page.inner_text('#content .quote')
    close()
    preset('uniform')
    outputs('answers',['blue','blue'])
    assert page.locator('#route mark').all_text_contents()==['likes blue','likes blue']
    click('#details')
    assert 'Sharing score' in page.inner_text('#content')
    layout();close()
    preset('linked')
    outputs('answers',['Perth','Perth'])
    assert page.locator('#graph .edge').count()==3
    click('#editAll')
    page.fill('#draft','Yuri: Mari lives in Darwin.\nZara: Kai lives in the same city as Mari.')
    click('#apply')
    query('Where does Kai live?')
    outputs('answers',['Unknown','Darwin'])
    comparison(['Mari','Location','Darwin','Kai'])
    assert not page.is_visible('#variation')
    setup=export()
    assert setup['view']=='conversation'
    assert page.evaluate('s=>Recall110.run(s.transcript,s.question).answer',setup)=='Darwin'
    page.fill('#message','Zara: Actually, Kai lives in Sydney.')
    click('#add')
    outputs('answers',['Sydney','Sydney'])
    query('I retract that.')
    outputs('answers',['Skipped','Skipped'])
    layout()
    click('#help');layout();close()
    preset('follows')
    outputs('answers',['Mara','Zita'])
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
