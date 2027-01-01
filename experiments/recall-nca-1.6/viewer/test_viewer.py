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
          'button,nav,.grid,.pair,.line,.record,.prob,.inputbar,.panel,.reading,.playback,dialog,.card,.projection'))
          .filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+2)
          .map(x=>[x.id||x.className||x.textContent,x.scrollWidth-x.clientWidth])""")
        assert not overflow,(width,overflow)
    def outputs(panel,labels):
        actual=page.locator('#'+panel+' .result').all_text_contents()
        assert actual==labels,(actual,labels)
    def jump(n):
        click('[data-lag="'+str(n)+'"]')
        assert page.input_value('#wait')==str(n)
        assert 'read at tick '+str(n+7) in page.inner_text('#readClock')
    def close():
        click('#detail .close')
    def query(q):
        page.fill('#ask',q)
        click('#askForm button')
    def export():
        with page.expect_download() as event:
            click('#save')
        data=json.loads(event.value.path().read_text(encoding='utf8'))
        assert data['version']=='1.6'
        return data

    layout()
    outputs('answers',['Perth','Hobart'])
    assert 'Noor' in page.inner_text('#reason')
    assert 'Zoë' in page.inner_text('#reason')
    if preview and width==1366:page.screenshot(path=BASE/'preview.png',full_page=True)
    click('#inspect')
    assert 'Skipped' in page.inner_text('#content')
    assert 'Hobart' in page.inner_text('#content')
    layout();close()
    click('#parse')
    assert page.locator('#content .pair').count()==6
    layout();close()
    click('#answers .focus button')
    assert page.locator('#content .prob').count()==30
    layout();close()
    click('#turns li:nth-child(2) button')
    assert 'Luca' in page.inner_text('#reason')
    click('#inspect');click('#content > button')
    assert page.input_value('#draft').startswith('Noor:')
    click('#editor .line .link.close')
    click('[data-view=people]')
    layout()
    assert page.locator('#facts tbody tr').count()==3
    assert page.locator('#facts td.changed').count()==1
    click('#facts tbody tr:first-child td:nth-child(4) button')
    outputs('answers',['pilot','pilot'])
    page.select_option('#preset','pronoun')
    outputs('answers',['Skipped','teacher'])
    layout()
    click('#sources .link')
    assert 'Kai' in page.inner_text('#reason')
    page.select_option('#preset','withdrawal')
    outputs('answers',['Conflict','Émile'])
    page.select_option('#preset','phrasing')
    outputs('answers',['Anders','Iván'])
    page.select_option('#preset','empty')
    outputs('answers',['Unknown','Unknown'])
    assert '1 skipped' in page.inner_text('#lineInfo')
    page.select_option('#preset','dispute')
    outputs('answers',['Conflict','Conflict'])
    page.fill('#message','Ana: I take that back.')
    click('#add')
    outputs('answers',['Conflict','Sydney'])
    click('#editAll')
    page.fill('#draft','Yuri: Mari lives in Darwin.\nZara: Kai likes gold.')
    click('#apply')
    query('Where does Mari live?')
    outputs('answers',['Darwin','Darwin'])
    setup=export()
    assert setup['view']=='conversation'
    assert page.evaluate("s=>Recall16.run(s.transcript,s.question).answer",setup)=='Darwin'
    query('I retract that.')
    outputs('answers',['Skipped','Skipped'])
    layout()
    click('[data-view=transplant]')
    layout()
    outputs('judgement',['Conflict','Unsettled'])
    assert page.input_value('#wait')=='21' and 'tick 28' in page.inner_text('#readClock')
    assert page.locator('#gridA button').count()==16
    assert page.locator('#gridB button').count()==16
    assert page.locator('#gridA [aria-pressed=true]').count()==1
    assert page.locator('#plot path').count()==3
    assert '77.66%' in page.inner_text('#judgement')
    assert '63/63' in page.inner_text('#explanation')
    if preview and width==1366:page.screenshot(path=BASE/'transition.png',full_page=True)
    click('#allScores')
    layout()
    assert page.locator('#content .prob').count()==10
    close()
    click('#seeds')
    assert page.locator('#content .smallChart').count()==5
    layout()
    click('#content .smallChart:nth-of-type(3) button')
    assert page.input_value('#seed')=='2'
    click('#reset')
    jump(0)
    assert page.locator('#judgement .result').first.inner_text()=='Maya'
    jump(64)
    outputs('judgement',['Bill','Confirmed'])
    click('#invert')
    assert page.input_value('#mask')=='inverse'
    outputs('judgement',['Maya','Confirmed'])
    jump(0)
    assert page.locator('#judgement .result').first.inner_text()=='Bill'
    jump(21)
    outputs('judgement',['Conflict','Unsettled'])
    click('#gridB button:nth-child(4)')
    assert page.input_value('#mask')=='custom'
    assert page.locator('#gridA [aria-pressed=true]').count()==14
    click('#undo')
    assert page.input_value('#mask')=='inverse'
    page.select_option('#mask','all')
    outputs('judgement',['Bill','Confirmed'])
    page.select_option('#mask','none')
    outputs('judgement',['Maya','Confirmed'])
    page.select_option('#mask','input')
    for mode,answer in [('real',['Conflict','Conflict']),('correction',['Bill','Confirmed']),
                        ('clone',['Conflict','Confirmed']),('missing',['Unknown','Unknown'])]:
        page.select_option('#mode',mode)
        assert not page.is_visible('#mask')
        outputs('judgement',answer)
        layout()
    page.select_option('#mode','A')
    assert page.locator('#gridB button').first.is_disabled()
    assert page.locator('#gridA button').first.is_enabled()
    jump(64)
    outputs('judgement',['Conflict','Conflict'])
    page.select_option('#rate','0')
    assert 'zero mixing' in page.inner_text('#explanation')
    page.select_option('#rate','0.4')
    page.eval_on_selector('#strength',"x=>{x.value=0.75;x.dispatchEvent(new Event('input'))}")
    assert page.inner_text('#alpha')=='75%'
    click('#prev')
    assert page.input_value('#wait')=='63'
    click('#next')
    assert page.input_value('#wait')=='64'
    click('#play')
    assert page.inner_text('#play')=='Pause'
    click('#play')
    assert page.inner_text('#play')=='Play'
    click('#reset')
    if not touch:
        page.focus('#wait');page.keyboard.press('ArrowRight')
        assert page.input_value('#wait')=='22'
    click('#gridA button:nth-child(10)')
    setup=export()
    assert setup['view']=='transplant' and setup['transplant']['mask']==[0,9]
    frame=page.evaluate('s=>Transition16.run(s)[s.wait]',setup['transplant'])
    outputs('judgement',[frame['answer'],'Unsettled' if frame['unsettled'] else frame['evidence']])
    for field in ('gridA','gridB'):
        assert page.evaluate("""([field,data])=>Array.from(document.querySelectorAll('#'+field+' button'))
            .every((b,i)=>b.innerText==String(Math.round(data[i]*100)))""",[field,frame[field]])
    click('#help');layout();close()
    click('[data-view=conversation]')
    page.select_option('#preset','correction')
    outputs('answers',['Perth','Hobart']);layout()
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
