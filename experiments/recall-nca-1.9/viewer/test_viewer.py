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
          'button,nav,.pair,.line,.record,.prob,.inputbar,.panel,.reading,.playback,dialog,.card,#map,.flow,.entity,.edge,#rewrite,.attributes,#trial,.pager,.queryLinks,#expansion,#views,#route,#fields,.by,.phrase'))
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
        assert data['version']=='1.9'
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
    outputs('answers',['Unknown','blue'])
    assert page.is_visible('#expansion') and not page.is_visible('#map')
    assert page.inner_text('#route .source .name')=='Jules'
    assert page.inner_text('#route .expanded .name')=='Saskia'
    assert page.locator('#route mark').all_text_contents()==['likes blue','likes blue']
    assert 'Cato' in page.inner_text('#sources')
    assert 'so does Saskia' in page.inner_text('#turns mark')
    capture('preview.png')
    click('#details')
    assert 'Jules' in page.inner_text('#content .copied')
    assert 'Saskia' in page.inner_text('#content .quote')
    assert 'Sharing score' in page.inner_text('#content')
    assert page.locator('#content .attributes span').count()==4
    layout()
    click('#content .pager button:first-child')
    assert 'Jules' in page.inner_text('#content .quote')
    click('#content .queryLinks button:first-child')
    outputs('answers',['blue','blue'])
    assert page.input_value('#ask')=='What colour does Jules like?'
    click('#route .expanded')
    outputs('answers',['Unknown','blue'])
    click('#sources .record')
    assert 'Cato' in page.inner_text('#content .attributes')
    layout();close()
    click('#prior')
    assert 'Jules' in page.inner_text('#content .quote')
    close()
    click('#mapTab')
    layout()
    assert page.locator('#graph .edge').count()==2
    assert page.locator('#graph path').count()==2
    edge(0)
    outputs('answers',['blue','blue'])
    edge(1)
    outputs('answers',['Unknown','blue'])
    click('#expansionTab')
    click('#inspect')
    assert 'Saskia' in page.inner_text('#content .focus')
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
    assert page.locator('#facts tbody tr').count()==3
    assert page.locator('#facts td.changed').count()==1
    click('#facts td.changed button')
    outputs('answers',['Unknown','blue'])
    click('[data-view=grid]')
    trial(['blue','blue'])
    assert page.locator('#cells [aria-pressed=true]').count()==0
    click('#readout')
    trial(['blue','blue'])
    assert page.locator('#cells button').last.inner_text()=='0%'
    assert '79.03%' in page.inner_text('#evidence')
    page.select_option('#mode','clamp')
    trial(['blue','Unknown'])
    assert 'blue' in page.inner_text('#evidence')
    click('#none')
    trial(['blue','blue'])
    page.select_option('#mode','erase')
    click('#cells button:first-child')
    page.eval_on_selector('#wait',"(x)=>{x.value=20;x.dispatchEvent(new Event('input'))}")
    assert page.inner_text('#ticks')=='20'
    trial(['blue','Unknown'])
    capture('grid.png')
    if not touch:
        page.focus('#wait');page.keyboard.press('ArrowRight')
        assert page.input_value('#wait')=='21'
    setup=export()
    assert setup['view']=='grid' and setup['probe']['cells']==[0]
    assert page.evaluate('s=>Recall19.run(s.transcript,s.question,s.probe).answer',setup)=='Unknown'
    click('#all');trial(['blue','Unknown'])
    click('#reset');trial(['blue','blue'])
    click('#back')
    preset('across')
    outputs('answers',['Unknown','Darwin'])
    assert 'Ana' in page.inner_text('#route .source')
    assert 'Tom' in page.inner_text('#route .expanded')
    assert 'Tom' in page.inner_text('#sources')
    click('#prior')
    assert 'Léa' in page.inner_text('#content .quote')
    close()
    click('#route .source')
    outputs('answers',['Darwin','Darwin'])
    assert 'Ana' in page.inner_text('#sources')
    click('#route .expanded')
    outputs('answers',['Unknown','Darwin'])
    click('#details')
    assert 'Tom' in page.inner_text('#content .quote')
    assert 'Léa' in page.inner_text('#content .copied')
    click('#content > button.link:first-of-type')
    assert 'Ana' in page.inner_text('#content .quote')
    close()
    preset('group')
    outputs('answers',['Rosa','Rosa'])
    assert page.locator('#fields button').count()==2
    capture('group.png')
    page.locator('#fields button').filter(has_text='Job').click()
    outputs('answers',['baker','baker'])
    assert page.inner_text('#route .expanded .name')=='Inez'
    click('#mapTab')
    assert page.locator('#graph .edge').count()==4
    layout()
    capture('map.png')
    query('Who helps Rosa?')
    assert 'Inez' in page.locator('#answers .focus .result').inner_text()
    click('#sources .link')
    assert 'Incoming' in page.inner_text('#content')
    layout();close()
    click('[data-view=grid]')
    assert not page.is_visible('#options')
    layout();click('#back')
    preset('change')
    outputs('answers',['Perth','Perth'])
    assert 'Darwin' in page.inner_text('#route')
    click('#details')
    assert 'Perth' in page.inner_text('#content')
    assert 'Darwin' in page.inner_text('#content .quote')
    click('#content > button:last-child')
    assert page.input_value('#draft').startswith('Ana:')
    click('#editor .close')
    preset('copy')
    outputs('answers',['blue','blue'])
    click('#route .source')
    outputs('answers',['green','green'])
    click('#route .expanded')
    outputs('answers',['blue','blue'])
    preset('first')
    outputs('answers',['Unknown','teacher'])
    preset('both')
    outputs('answers',['Unknown','nurse'])
    query('Where does Lin live?')
    outputs('answers',['Unknown','Darwin'])
    preset('unsure')
    outputs('answers',['Unknown','Unknown'])
    assert not page.is_visible('#expansion')
    assert page.locator('#graph .edge').count()==0
    preset('dispute')
    outputs('answers',['Perth','Conflict'])
    assert page.locator('#sources .record').count()==2
    page.fill('#message','Jin: I take that back.')
    click('#add')
    outputs('answers',['Unknown','Darwin'])
    click('#editAll')
    page.fill('#draft','Ana: Omar is helped by Jules and so is Saskia.')
    click('#apply')
    assert page.inner_text('#route .expanded .name')=='Saskia'
    assert page.inner_text('#route .source .name')=='Omar'
    click('#route .expanded')
    assert page.input_value('#ask')=='Who helps Saskia?'
    layout()
    preset('place')
    outputs('answers',['baker','baker'])
    preset('linked')
    outputs('answers',['Perth','Perth'])
    assert page.locator('#graph .edge').count()==3
    click('#editAll')
    page.fill('#draft','Yuri: Mari lives in Darwin.\nZara: Kai likes gold.')
    click('#apply')
    query('Where does Mari live?')
    outputs('answers',['Darwin','Darwin'])
    setup=export()
    assert setup['view']=='conversation'
    assert page.evaluate('s=>Recall19.run(s.transcript,s.question).answer',setup)=='Darwin'
    query('I retract that.')
    outputs('answers',['Skipped','Skipped'])
    layout()
    click('#help');layout();close()
    preset('uniform')
    outputs('answers',['Unknown','blue'])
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
