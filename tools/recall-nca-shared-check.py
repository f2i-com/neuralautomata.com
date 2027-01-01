"""Check Recall NCA 1.9 on the hosted site, including both downloads and offline inference."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

SOURCE=Path(__file__).resolve().parents[1]/'experiments/recall-nca-1.9'
SLUG='recall-nca-one-nine'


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

        outputs('answers',['Unknown','blue'])
        assert page.inner_text('#route .source .name')=='Jules'
        assert page.inner_text('#route .expanded .name')=='Saskia'
        assert page.locator('#route mark').all_text_contents()==['likes blue','likes blue']
        press('#details')
        assert 'Sharing score' in page.inner_text('#content')
        press('#content .pager button:first-child')
        press('#content .queryLinks button:first-child')
        outputs('answers',['blue','blue'])
        assert page.input_value('#ask')=='What colour does Jules like?'
        press('#route .expanded')
        outputs('answers',['Unknown','blue'])
        press('#mapTab')
        assert page.locator('#graph .edge').count()==2
        assert page.locator('#graph path').count()==2
        press('#graph [data-index="0"]')
        outputs('answers',['blue','blue'])
        press('#graph [data-index="1"]')
        outputs('answers',['Unknown','blue'])
        press('#expansionTab')
        press('[data-view=people]')
        assert page.locator('#facts td.changed').count()==1
        press('#facts td.changed button')
        outputs('answers',['Unknown','blue'])
        press('[data-view=grid]')
        outputs('trial',['blue','blue'])
        assert page.locator('#cells button').count()==16
        press('#readout')
        assert '79.03%' in page.inner_text('#evidence')
        page.select_option('#mode','clamp')
        outputs('trial',['blue','Unknown'])
        press('#none')
        outputs('trial',['blue','blue'])
        page.select_option('#mode','erase')
        press('#all')
        outputs('trial',['blue','Unknown'])
        press('#reset')
        outputs('trial',['blue','blue'])
        layout()
        press('#back')
        page.select_option('#preset','across')
        outputs('answers',['Unknown','Darwin'])
        assert 'Tom' in page.inner_text('#sources')
        press('#route .source')
        outputs('answers',['Darwin','Darwin'])
        assert 'Ana' in page.inner_text('#sources')
        page.select_option('#preset','both')
        outputs('answers',['Unknown','nurse'])
        page.fill('#ask','Where does Lin live?')
        press('#askForm button')
        outputs('answers',['Unknown','Darwin'])
        page.select_option('#preset','unsure')
        outputs('answers',['Unknown','Unknown'])
        page.select_option('#preset','dispute')
        outputs('answers',['Perth','Conflict'])
        page.fill('#message','Jin: I take that back.')
        press('#add')
        outputs('answers',['Unknown','Darwin'])
        press('#editAll')
        page.fill('#draft','Ken: Jules likes blue and lives in Perth.\nMai: Same city for Saskia.')
        press('#apply')
        page.fill('#ask','Where does Saskia live?')
        press('#askForm button')
        assert page.inner_text('#answers .focus .result')=='Perth'
        page.fill('#ask','What colour does Saskia like?')
        press('#askForm button')
        assert page.inner_text('#answers .focus .result')=='Unknown'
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
        assert page.locator('.resources a[href*="recall-nca-1.9"]').count()==2
        assert page.locator('.resources a[href*="recall-nca-one-eight"]').count()==1
        for ext,name in [('csv','results/answers.csv'),('html','viewer/Recall NCA 1.9.html')]:
            with page.expect_download() as download:
                press(f'a[download][href$=".{ext}"]')
            assert download.value.path().read_bytes()==(SOURCE/name).read_bytes()
        with TemporaryDirectory() as folder:
            offline=Path(folder)/'Recall NCA 1.9.html'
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
