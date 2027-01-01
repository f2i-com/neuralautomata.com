"""Check Recall NCA 1.6 on the hosted site, including both downloads and offline inference."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

SOURCE=Path(__file__).resolve().parents[1]/'experiments/recall-nca-1.6'
SLUG='recall-nca-one-six'


def check(browser, base, width, entry):
    touch=width<=820
    errors=[]

    def open_page(offline=False):
        p=browser.new_page(viewport={'width':width,'height':900},has_touch=touch,offline=offline)
        p.set_default_timeout(15000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda m:errors.append(m.text[:180]) if m.type=='error' else None)
        p.on('response',lambda r:errors.append((r.url,r.status)) if r.status>=400 else None)
        if offline:
            p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
        return p

    def press(selector):
        loc=page.locator(selector)
        loc.tap() if touch else loc.click()

    def layout():
        page.evaluate('document.fonts.ready')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,page.url)
        assert not errors,errors

    def exercise():
        page.wait_for_selector('#lab')
        layout()
        def outputs(panel, expected):
            actual=page.locator('#'+panel+' .result').all_text_contents()
            assert actual==expected,(panel,actual,expected)

        outputs('answers',['Perth','Hobart'])
        press('#parse')
        assert page.locator('#content .pair').count()==6
        press('#detail .close')
        press('[data-view=people]')
        assert page.locator('#facts td.changed').count()==1
        press('#facts tbody tr:first-child td:nth-child(4) button')
        outputs('answers',['pilot','pilot'])
        page.select_option('#preset','pronoun')
        outputs('answers',['Skipped','teacher'])
        page.select_option('#preset','withdrawal')
        outputs('answers',['Conflict','Émile'])
        page.select_option('#preset','phrasing')
        outputs('answers',['Anders','Iván'])
        page.select_option('#preset','dispute')
        page.fill('#message','Ana: I take that back.')
        press('#add')
        outputs('answers',['Conflict','Sydney'])
        press('#editAll')
        page.fill('#draft','Yuri: Mari lives in Darwin.\nZara: Kai likes gold.')
        press('#apply')
        page.fill('#ask','Where does Mari live?')
        press('#askForm button')
        outputs('answers',['Darwin','Darwin'])
        layout()
        press('[data-view=transplant]')
        outputs('judgement',['Conflict','Unsettled'])
        assert '77.66%' in page.inner_text('#judgement')
        assert 'tick 28' in page.inner_text('#readClock')
        assert page.locator('#plot path').count()==3
        press('[data-lag="64"]')
        outputs('judgement',['Bill','Confirmed'])
        press('#invert')
        outputs('judgement',['Maya','Confirmed'])
        press('#gridB button:nth-child(4)')
        assert page.input_value('#mask')=='custom'
        press('#undo')
        assert page.input_value('#mask')=='inverse'
        page.select_option('#mode','real')
        outputs('judgement',['Conflict','Conflict'])
        press('#reset')
        outputs('judgement',['Conflict','Unsettled'])
        layout()

    page=open_page()
    try:
        page.goto(base+entry)
        link='a[href*="experiments/'+SLUG+'/"]'
        page.wait_for_selector(link)
        layout()
        press(link)
        exercise()
        assert page.locator('.brand').get_attribute('href')=='../../index.html'
        assert page.locator('.resources a[href*="recall-nca-1.6"]').count()==2
        assert page.locator('.resources a[href*="recall-nca-one-five"]').count()==1
        for ext,name in [('csv','results/final.csv'),('html','viewer/Recall NCA 1.6.html')]:
            with page.expect_download() as download:
                press(f'a[download][href$=".{ext}"]')
            assert download.value.path().read_bytes()==(SOURCE/name).read_bytes()
        with TemporaryDirectory() as folder:
            offline=Path(folder)/'Recall NCA 1.6.html'
            download.value.save_as(offline)
            # Isolate the standalone HTML from the site's policy for bundled scripts.
            page.close()
            page=open_page(offline=True)
            if browser.browser_type.name=='webkit':
                page.set_content(offline.read_text(encoding='utf8'))
            else:
                page.goto(offline.as_uri())
            exercise()
        print('Passed',browser.browser_type.name,width,entry,'hosted, downloads and offline',flush=True)
    finally:
        page.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('base',nargs='?',default='http://127.0.0.1:4190')
    parser.add_argument('--browser',choices=['chrome','firefox','webkit'],default='chrome')
    parser.add_argument('--executable')
    args=parser.parse_args()
    with sync_playwright() as api:
        engine=api.chromium if args.browser=='chrome' else getattr(api,args.browser)
        kwargs={'channel':'chrome'} if args.browser=='chrome' else {}
        if args.executable:kwargs['executable_path']=args.executable
        browser=engine.launch(headless=True,**kwargs)
        for width,entry in [(1366,'/'),(820,'/research/'),(375,'/experiments/'),(320,'/')]:
            check(browser,args.base.rstrip('/'),width,entry)
        browser.close()
