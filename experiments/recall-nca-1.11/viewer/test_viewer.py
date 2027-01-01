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
          'button,nav,.pair,.line,.record,.prob,.inputbar,.panel,.reading,.playback,dialog,.card,#map,.flow,.entity,.edge,#rewrite,.attributes,#trial,.pager,.queryLinks,#expansion,#views,#route,#fields,.by,.phrase,#comparison,#steps,.step,.lookupSources,#variation,#symmetric,#sides,.side,#linkNote,#history,#supply,.valueLine,#pathPanel,.pathProbe,.pathList,.hop,.readAnswer,#pick'))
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
        assert data['version']=='1.11'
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

    def link(values,status='Resolved',direction='right'):
        assert page.is_visible('#symmetric')
        assert not page.is_visible('#map')
        assert page.inner_text('#linkState')==status,(page.inner_text('#linkState'),status)
        actual=page.locator('#sides .value').all_text_contents()
        assert actual==values,(actual,values)
        assert page.get_attribute('#sides .connector','data-direction')==direction
        assert not page.is_visible('#expansion')
        layout()
    def no_pending():
        assert not page.is_visible('#pending')

    layout()
    outputs('answers',['Unknown','Anouk'])
    link(['Anouk','Anouk'])
    assert page.locator('#sides .person').all_text_contents()==['Rafi','Edda']
    assert page.locator('#sides .sourceBy').all_text_contents()==['From Uma','From Nell']
    assert 'the same person' in page.inner_text('#turns mark')
    assert 'Edda follows Anouk' in page.inner_text('#linkNote')
    assert 'Nell' in page.inner_text('#sources')
    no_pending()
    capture('preview.png')
    click('#sides .side:first-child')
    outputs('answers',['Anouk','Anouk'])
    assert 'Uma' in page.inner_text('#sources')
    click('#sides .side:last-child')
    outputs('answers',['Unknown','Anouk'])
    click('#prior')
    assert page.inner_text('#detailTitle')=='Link history'
    assert 'Uma' in page.inner_text('#content .lookupSources')
    layout()
    click('#content .record')
    assert 'Rafi follows Anouk' in page.inner_text('#content .quote')
    layout();close()
    click('#details')
    assert 'Edda follows Anouk' in page.inner_text('#content .quote')
    assert 'Nell' in page.inner_text('#content .attributes')
    layout();close()
    click('#sides .connector')
    assert 'The link is closed' in page.inner_text('#content')
    close()
    click('#mapTab')
    assert page.locator('#graph .edge').count()==1
    assert page.locator('#graph path').count()==1
    layout();edge(0)
    outputs('answers',['Unknown','Anouk'])
    click('#expansionTab')
    click('#inspect')
    assert 'Edda follows Anouk' in page.inner_text('#content .focus')
    layout();close()
    click('#parse')
    assert page.locator('#content .pair').count()==3
    layout();close()
    click('#answers .focus button')
    assert page.locator('#content .prob').count()==30
    layout();close()
    click('[data-order=right]')
    link(['Anouk','Anouk'],direction='left')
    outputs('answers',['Unknown','Anouk'])
    assert page.input_value('#ask')=='Who does Rafi follow?'
    assert page.locator('#sides .sourceBy').all_text_contents()==['From Nell','From Uma']
    click('[data-order=disagree]')
    link(['Anouk','Zita'],'Conflict','conflict')
    outputs('answers',['Zita','Zita'])
    no_pending()
    assert 'Kai' in page.inner_text('#sources')
    click('#sides .side:first-child')
    outputs('answers',['Anouk','Anouk'])
    click('[data-order=link]')
    link(['Unknown','Unknown'],'Waiting','waiting')
    outputs('answers',['Unknown','Unknown'])
    assert page.inner_text('#pending')=='1 open link'
    capture('waiting.png')
    click('#pending')
    assert 'Rafi & Edda' in page.inner_text('#content')
    layout();click('#content .traceReport')
    click('[data-supply=Rafi]')
    link(['Anouk','Anouk'])
    outputs('answers',['Unknown','Anouk'])
    assert 'Nell' in page.inner_text('#sources')
    assert page.locator('#history button').all_text_contents()==['1 · Waiting','2 · Resolved']
    no_pending()
    capture('resolved.png')
    click('#history button:first-of-type')
    link(['Unknown','Unknown'],'Waiting','waiting')
    assert not page.is_visible('#supply')
    outputs('answers',['Unknown','Anouk'])
    click('#history button:last-of-type')
    link(['Anouk','Anouk'])
    click('#sources .record')
    assert 'Nell' in page.inner_text('#content .attributes')
    assert 'Uma' in page.inner_text('#content .lookupSources')
    layout();close()
    click('[data-order=link]')
    click('[data-supply=Edda]')
    link(['Anouk','Anouk'],direction='left')
    outputs('answers',['Unknown','Anouk'])
    assert page.input_value('#ask')=='Who does Rafi follow?'
    click('[data-order=left]')
    click('[data-view=people]')
    layout()
    assert page.locator('#facts tbody tr').count()==3
    assert page.locator('#facts td.changed').count()==1
    click('#facts td.changed button')
    outputs('answers',['Unknown','Anouk'])
    click('[data-view=grid]')
    trial(['Anouk','Anouk'])
    assert page.locator('#cells [aria-pressed=true]').count()==0
    click('#readout')
    trial(['Anouk','Anouk'])
    assert page.locator('#cells button').last.inner_text()=='0%'
    assert '79.03%' in page.inner_text('#evidence')
    page.select_option('#mode','clamp')
    trial(['Anouk','Unknown'])
    assert 'Anouk' in page.inner_text('#evidence')
    click('#none')
    trial(['Anouk','Anouk'])
    page.select_option('#mode','erase')
    click('#cells button:first-child')
    page.eval_on_selector('#wait',"(x)=>{x.value=20;x.dispatchEvent(new Event('input'))}")
    assert page.inner_text('#ticks')=='20'
    trial(['Anouk','Unknown'])
    capture('grid.png')
    if not touch:
        page.focus('#wait');page.keyboard.press('ArrowRight')
        assert page.input_value('#wait')=='21'
    setup=export()
    assert setup['view']=='grid' and setup['probe']['cells']==[0]
    assert page.evaluate('s=>Recall111.run(s.transcript,s.question,s.probe).answer',setup)=='Unknown'
    click('#all');trial(['Anouk','Unknown'])
    click('#reset');trial(['Anouk','Anouk'])
    click('#back')
    # A question can visit several fields, with a separate score on each read.
    click('#jump')
    assert page.input_value('#ask')=='Who does the person Lance trusts trust?'
    outputs('answers',['Alice','Vera'])
    assert page.locator('#hopList .readAnswer strong').all_text_contents()==['Alice','Vera']
    assert page.locator('#hopList .readQ span').all_text_contents()==['Who does Lance trust?','Who does Alice trust?']
    assert '%' not in page.inner_text('#answers')
    assert page.inner_text('#answers .focus .mono')=='2 of 2 reads'
    assert page.inner_text('#answers .focus button')=='Last read scores'
    assert 'Mia' in page.inner_text('#sources')
    layout();capture('hops.png')
    click('#inspectPath')
    assert page.locator('#content .focus .readQ span').all_text_contents()==['Who does Lance trust?','Who does Alice trust?']
    assert page.locator('#content .focus .readAnswer strong').all_text_contents()==['Alice','Vera']
    layout();close()
    click('#answers .focus button')
    assert 'Who does Alice trust?' in page.inner_text('#content')
    assert 'no combined score' in page.inner_text('#content')
    assert page.locator('#content .prob').count()==30
    layout();close()
    click('#hopList li:first-child button')
    assert 'Mia' in page.inner_text('#content .record')
    assert '339 parameters' in page.inner_text('#content')
    assert 'Proposed · continue' in page.inner_text('#content')
    click('#content .record')
    assert 'Lance trusts Alice' in page.inner_text('#content .quote')
    layout();close()
    click('#hopList li:last-child button')
    click('#content .queryLinks button:first-child')
    outputs('answers',['Vera','Vera'])
    assert not page.is_visible('#pathPanel')
    click('#resume')
    outputs('answers',['Alice','Vera'])
    click('#turns li:last-child button')
    comparison(['Alice','Trusts','Vera','Orla'])
    outputs('answers',['Vera','Vera'])
    click('#resume')
    click('[data-view=grid]')
    trial(['Vera','Vera'])
    assert '%' not in page.inner_text('#trial')
    assert page.locator('#evidence .pathList').count()==2
    click('#cells button:nth-child(9)')
    trial(['Vera','Unknown'])
    assert 'Raw Alice' in page.inner_text('#evidence')
    assert 'changed the action' in page.inner_text('#evidence .overridden')
    assert page.evaluate("""()=>Recall111.run(
        'Mia: Lance trusts Alice.\\nMia: Alice trusts Vera.\\nJin: Orla trusts whoever Alice trusts.',
        'Who does Lance trust?',{mode:'erase',cells:[8]}).answer""")=='Alice'
    click('#readout')
    page.select_option('#mode','clamp')
    trial(['Vera','Unknown'])
    assert page.inner_text('#trial .focus .mono')=='1 of 2 reads'
    assert page.locator('#evidence .pathList').last.locator('.readAnswer strong').all_text_contents()==['Unknown']
    assert 'Who does Lance trust?' in page.inner_text('#probeHelp')
    capture('hop-probe.png')
    setup=export()
    assert page.evaluate('s=>Recall111.run(s.transcript,s.question,s.probe).answer',setup)=='Unknown'
    click('#reset');trial(['Vera','Vera'])
    click('#back')
    preset('mixed')
    outputs('answers',['Unknown','Orla'])
    assert page.locator('#hopList .readAnswer strong').all_text_contents()==['Alice','Vera','Orla']
    query('Lance -> trusts -> follows -> helps?')
    assert page.inner_text('#answers .focus .result')=='Orla'
    assert page.locator('#hopList .hop').count()==3
    preset('chain')
    outputs('answers',['Skipped','Anouk'])
    assert page.locator('#hopList .readAnswer strong').all_text_contents()==['Alice','Vera','Orla','Edda','Rafi','Anouk']
    click('#inspectPath')
    assert page.locator('#content .focus .hop').count()==6
    layout();close()
    preset('hopMissing')
    outputs('answers',['Skipped','Unknown'])
    assert page.locator('#hopList .readAnswer strong').all_text_contents()==['Alice','Unknown']
    assert 'Skipped' in page.inner_text('#pathNote')
    page.fill('#message','Mia: Alice follows Vera.')
    click('#add')
    outputs('answers',['Skipped','Orla'])
    preset('through')
    outputs('answers',['Skipped','Perth'])
    assert page.locator('#hopList .readAnswer strong').all_text_contents()==['Edda','Anouk','Perth']
    click('#hopList li:nth-child(2) button')
    assert 'Nell' in page.inner_text('#content .record')
    click('#content .record')
    assert 'Uma' in page.inner_text('#content .lookupSources')
    layout();close()
    query('Lance → likes → trusts?')
    assert not page.is_visible('#pathPanel')
    assert page.inner_text('#answers .focus .result')=='Skipped'
    assert 'two to six' in page.inner_text('#answers .focus')
    click('#sources .link')
    assert 'Skipped' in page.inner_text('#content .focus')
    layout();close()
    click('[data-view=grid]')
    assert not page.is_visible('#options')
    layout();click('#back')
    click('#editAll')
    page.fill('#draft','Mia: Lance trusts Alice.\nMia: Alice works as a nurse.')
    click('#apply')
    query('What does the person Lance trusts work as?')
    assert page.inner_text('#answers .focus .result')=='nurse'
    assert page.locator('#hopList .hop').count()==2
    layout()
    preset('hopConflict')
    outputs('answers',['Conflict','Conflict'])
    assert page.locator('#hopList .hop').count()==1
    assert page.locator('#sources .record').count()==2
    click('#hopList .hop')
    assert page.locator('#content .record').count()==2
    layout();close()
    click('#jump')
    outputs('answers',['Unknown','Anouk'])
    preset('later')
    outputs('answers',['Unknown','Anouk'])
    link(['Anouk','Anouk'])
    assert page.locator('#history button').count()==2
    click('#mapTab')
    assert page.locator('#graph .edge').count()==2
    layout()
    preset('indirect')
    outputs('answers',['Unknown','Anouk'])
    link(['Anouk','Anouk'])
    assert page.locator('#history button').all_text_contents()==['1 · Waiting','3 · Resolved']
    preset('clash')
    outputs('answers',['Unknown','Unknown'])
    link(['Conflict','Unknown'],'Conflict','conflict')
    assert page.inner_text('#pending')=='1 open link'
    assert page.locator('#sources .record').count()==0
    click('#sides .side:first-child')
    outputs('answers',['Conflict','Conflict'])
    assert page.locator('#sources .record').count()==2
    click('#sides .side:last-child')
    page.fill('#message','Kai: Actually, Rafi follows Anouk.')
    click('#add')
    outputs('answers',['Unknown','Anouk'])
    link(['Anouk','Anouk'])
    no_pending()
    preset('clear')
    outputs('answers',['Unknown','Anouk'])
    link(['Anouk','Anouk'])
    assert page.locator('#history button').all_text_contents()==['3 · Conflict','4 · Resolved']
    click('#history button:first-of-type')
    link(['Conflict','Unknown'],'Conflict','conflict')
    no_pending()
    assert 'Nell' in page.inner_text('#sources')
    capture('dispute.png')
    click('#prior')
    assert 'Kai' in page.inner_text('#content')
    assert 'Resolved at turn 4' in page.inner_text('#content')
    layout();close()
    preset('agree')
    outputs('answers',['Anouk','Anouk'])
    link(['Anouk','Anouk'],'Agreed','agreed')
    assert 'Kai' in page.inner_text('#sources')
    assert 'Nell' not in page.inner_text('#sources')
    no_pending()
    preset('withdraw')
    outputs('answers',['Unknown','Unknown'])
    assert page.inner_text('#linkState')=='Cancelled'
    no_pending()
    click('#sides .side:first-child')
    outputs('answers',['Anouk','Anouk'])
    preset('change')
    outputs('answers',['Unknown','Anouk'])
    link(['Anouk','Anouk'])
    click('#sides .side:first-child')
    outputs('answers',['Zita','Zita'])
    link(['Anouk','Anouk'])
    for example,value,direction in [('city','Darwin','left'),('work','nurse','right'),('colour','green','right'),('trust','Ivo','left')]:
        preset(example)
        outputs('answers',['Unknown',value])
        link([value,value],direction=direction)
    preset('bridge')
    outputs('answers',['Unknown','Anouk'])
    link(['Anouk','Anouk'])
    click('#details')
    click('#content .lookupSources .record')
    assert 'Nell' in page.inner_text('#content .quote')
    assert 'Uma' in page.inner_text('#content .lookupSources')
    click('#content .lookupSources .record')
    assert 'Uma' in page.inner_text('#content .quote')
    layout();close()
    query('Who follows Anouk?')
    assert 'Orla' in page.inner_text('#answers .focus .result')
    click('#sources .link')
    assert 'Incoming' in page.inner_text('#content')
    layout();close()
    click('[data-view=grid]')
    assert not page.is_visible('#options')
    layout();click('#back')
    preset('named')
    comparison(['Mara','Follows','Zita','Orla'])
    outputs('answers',['Zita','Zita'])
    click('#fieldLookup')
    assert 'Mara trusts Ivo' in page.inner_text('#content .traceReport')
    layout();close()
    preset('missing')
    comparison(['Mara','Follows','Unknown','Orla'],'Unknown')
    outputs('answers',['Unknown','Unknown'])
    no_pending()
    preset('across')
    comparison(['Mara','Follows','Zita','Orla'])
    outputs('answers',['Zita','Zita'])
    click('#anchor')
    assert page.input_value('#ask')=='Who does Mara follow?'
    click('#recipient')
    assert page.input_value('#ask')=='Who does Orla trust?'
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
    outputs('answers',['Darwin','Darwin'])
    comparison(['Mari','Location','Darwin','Kai'])
    assert not page.is_visible('#variation')
    setup=export()
    assert setup['view']=='conversation'
    assert page.evaluate('s=>Recall111.run(s.transcript,s.question).answer',setup)=='Darwin'
    page.fill('#message','Zara: Actually, Kai lives in Sydney.')
    click('#add')
    outputs('answers',['Sydney','Sydney'])
    click('#editAll')
    page.fill('#draft','Nell: Rafi and Edda follow the same person.\nKai: Edda and Mei follow the same person.')
    click('#apply')
    assert page.inner_text('#pending')=='2 open links'
    click('#pending')
    assert page.locator('#content .traceReport').count()==2
    layout();close()
    page.fill('#message','Uma: Rafi follows Anouk.')
    click('#add')
    no_pending()
    assert page.locator('#linkOptions button').count()==2
    click('#linkOptions button:last-child')
    click('#sides .side:last-child')
    outputs('answers',['Unknown','Anouk'])
    click('#prior')
    layout()
    click('#content .lookupSources .record')
    assert 'Nell' in page.inner_text('#content .quote')
    click('#content .lookupSources .record')
    assert 'Uma' in page.inner_text('#content .quote')
    layout();close()
    query('I retract that.')
    outputs('answers',['Skipped','Skipped'])
    layout()
    click('#help');layout();close()
    preset('pair')
    outputs('answers',['Unknown','Anouk'])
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
