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
          'button,nav,.pair,.line,.record,.prob,.inputbar,.panel,.reading,.playback,dialog,.card,#raw,#key,#pool,.direction,.queries'))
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
        assert data['version']=='1.7'
        return data
    def jump(n):
        page.eval_on_selector('#wait',"(x,n)=>{x.value=n;x.dispatchEvent(new Event('input'))}",n)
        assert page.inner_text('#tick')=='Tick '+str(n+7)
    def preset(k):
        page.select_option('#preset',k)
        layout()

    layout()
    outputs('answers',['Unknown','Davi'])
    assert page.inner_text('.direction .from')=='Maël'
    assert page.inner_text('.direction .to')=='Davi'
    if preview and width==1366:page.screenshot(path=BASE/'preview.png',full_page=True)
    click('#inspect')
    assert 'Maël follows Davi' in page.inner_text('#content')
    assert 'Davi follows Maël' in page.inner_text('#content')
    layout();close()
    click('.queries button:nth-child(3)')
    outputs('answers',['Maël','Unknown'])
    click('.queries button:nth-child(2)')
    outputs('answers',['Maël','Maël'])
    assert page.input_value('#ask')=='Who follows Davi?'
    click('#sources .link')
    assert 'Incoming' in page.inner_text('#content')
    assert 'Who does Davi follow?' in page.inner_text('#content')
    layout();close()
    click('#answers .focus button')
    assert page.locator('#content .prob').count()==3
    layout();close()
    click('.queries button:first-child')
    click('#answers .focus button')
    assert page.locator('#content .prob').count()==30
    layout();close()
    click('#parse')
    assert page.locator('#content .pair').count()==6
    layout();close()
    click('#turns li:nth-child(2) button')
    assert 'Céline' in page.inner_text('#reason')
    click('#inspect');click('#content > button')
    assert 'Ken:' in page.input_value('#draft')
    click('#editor .close')
    click('[data-view=people]')
    layout()
    assert page.locator('#facts tbody tr').count()==3
    assert page.locator('#facts td.changed').count()==2
    click('#facts tbody tr:nth-child(2) td:last-child button')
    outputs('answers',['Unknown','Davi'])
    preset('clauses')
    outputs('answers',['Unknown','Perth'])
    click('.queries button:nth-child(2)')
    outputs('answers',['Unknown','nurse'])
    preset('incoming')
    outputs('answers',['Conflict','Dev, Hye'])
    preset('passive')
    outputs('answers',['Lúcia','Lúcia'])
    preset('replies')
    outputs('answers',['Unknown','Perth'])
    click('#turns li:nth-child(4) button')
    click('.queries button')
    outputs('answers',['Unknown','Sydney'])
    preset('chatter')
    outputs('answers',['Unknown','teacher'])
    query('Who does Eira trust?')
    outputs('answers',['Unknown','Saša'])
    preset('unsafe')
    outputs('answers',['Unknown','Unknown'])
    assert 'Aside' in page.inner_text('#reason')
    preset('correction')
    outputs('answers',['Hobart','Hobart'])
    preset('dispute')
    outputs('answers',['Conflict','Conflict'])
    page.fill('#message','Ana: I take that back.')
    click('#add')
    outputs('answers',['Sydney','Sydney'])
    click('#editAll')
    page.fill('#draft','Yuri: Mari lives in Darwin.\nZara: Kai likes gold.')
    click('#apply')
    query('Where does Mari live?')
    outputs('answers',['Darwin','Darwin'])
    setup=export()
    assert setup['view']=='conversation'
    assert page.evaluate('s=>Recall17.run(s.transcript,s.question).answer',setup)=='Darwin'
    query('I retract that.')
    outputs('answers',['Skipped','Skipped'])
    layout()
    click('[data-view=pooling]')
    layout()
    outputs('readers',['Conflict','Maya','Maya'])
    assert page.input_value('#wait')=='21' and 'Tick 28' in page.inner_text('#tick')
    assert page.locator('#grid button').count()==16
    assert page.locator('#grid [aria-pressed=true]').count()==1
    assert page.locator('#chart polyline').count()==4
    assert page.locator('#raw tbody tr').count()==8
    assert page.locator('#raw tbody tr:first-child td').all_text_contents()==['0.501','0.499']
    assert '99.79%' in page.inner_text('#reader-sum')
    assert '34.04%' in page.inner_text('#reader-max')
    if preview and width==1366:page.screenshot(path=BASE/'readers.png',full_page=True)
    assert 'agreement' in page.inner_text('#evidence') and 'change' in page.inner_text('#motion')
    click('#aboutDetector')
    assert 'Unknown' in page.inner_text('#content')
    layout();close()
    click('#allScores')
    layout()
    assert page.locator('#content .prob').count()==15
    close()
    click('#reader-max')
    assert '0.5005' in page.inner_text('#pool')
    click('#reader-scaled')
    assert 'Gain' in page.inner_text('#pool')
    jump(0);outputs('readers',['Maya']*3)
    jump(64);outputs('readers',['Bill']*3)
    page.select_option('#mask','inverse')
    outputs('readers',['Maya']*3)
    jump(0);outputs('readers',['Bill']*3)
    jump(21)
    click('#grid button:nth-child(4)')
    assert page.input_value('#mask')=='custom'
    assert page.locator('#grid [aria-pressed=true]').count()==14
    page.select_option('#mask','all')
    outputs('readers',['Bill']*3)
    page.select_option('#mask','none')
    outputs('readers',['Maya']*3)
    for mode,answer in [('dissent',['Conflict']*3),('agreement',['Maya']*3),
                        ('clone',['Conflict','Maya','Maya']),('withdraw',['Unknown']*3)]:
        page.select_option('#mode',mode)
        assert not page.is_visible('#mask')
        outputs('readers',answer)
        if mode=='clone':assert 'stability' in page.inner_text('#motion')
        if mode=='withdraw':assert 'agreement' in page.inner_text('#evidence')
        layout()
    page.select_option('#mode','partial')
    assert page.input_value('#wait')=='12'
    outputs('readers',['Conflict','Maya','Maya'])
    assert '0.163' in page.inner_text('#raw')
    assert 'conflict' in page.inner_text('#evidence') and 'change' in page.inner_text('#motion')
    assert '95.11%' in page.inner_text('#reader-max')
    page.select_option('#mode','full')
    page.select_option('#speakers','3')
    page.select_option('#k','1')
    assert page.locator('#raw tbody tr').count()==3
    page.select_option('#seed','5')
    click('#clamp')
    page.eval_on_selector('#strength',"x=>{x.value=75;x.dispatchEvent(new Event('input'))}")
    assert page.inner_text('#power')=='75%'
    click('#prev')
    assert page.input_value('#wait')=='11'
    click('#next')
    assert page.input_value('#wait')=='12'
    click('#play')
    assert page.inner_text('#play')=='Pause'
    click('#play')
    assert page.inner_text('#play')=='Play'
    layout()
    click('#reset')
    if not touch:
        page.focus('#wait');page.keyboard.press('ArrowRight')
        assert page.input_value('#wait')=='22'
    click('#grid button:nth-child(10)')
    setup=export()
    assert setup['view']=='pooling' and setup['readers']['cells']==[0,9]
    frame=page.evaluate('s=>RecallReaders.run(s)[s.wait]',setup['readers'])
    outputs('readers',[frame[k]['answer'] for k in ('sum','max','scaled')])
    click('#help');layout();close()
    click('[data-view=conversation]')
    preset('direction')
    outputs('answers',['Unknown','Davi'])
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
