"""Check Recall NCA 1.7 on the hosted site, including both downloads and offline inference."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

SOURCE=Path(__file__).resolve().parents[1]/'experiments/recall-nca-1.7'
SLUG='recall-nca-one-seven'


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

        outputs('answers',['Unknown','Davi'])
        assert page.inner_text('.direction .from')=='Maël'
        assert page.inner_text('.direction .to')=='Davi'
        press('#inspect')
        assert 'Maël follows Davi' in page.inner_text('#content')
        assert 'Davi follows Maël' in page.inner_text('#content')
        press('#detail .close')
        press('.queries button:nth-child(3)')
        outputs('answers',['Maël','Unknown'])
        press('.queries button:nth-child(2)')
        outputs('answers',['Maël','Maël'])
        assert page.input_value('#ask')=='Who follows Davi?'
        press('[data-view=people]')
        assert page.locator('#facts td.changed').count()==2
        press('#facts tbody tr:nth-child(2) td:last-child button')
        outputs('answers',['Unknown','Davi'])
        page.select_option('#preset','incoming')
        outputs('answers',['Conflict','Dev, Hye'])
        page.select_option('#preset','replies')
        outputs('answers',['Unknown','Perth'])
        page.select_option('#preset','unsafe')
        outputs('answers',['Unknown','Unknown'])
        assert 'Aside' in page.inner_text('#reason')
        page.select_option('#preset','dispute')
        page.fill('#message','Ana: I take that back.')
        press('#add')
        outputs('answers',['Sydney','Sydney'])
        press('#editAll')
        page.fill('#draft','Ken: Davi is the one Maël follows.')
        press('#apply')
        page.fill('#ask','Who does Maël follow?')
        press('#askForm button')
        outputs('answers',['Unknown','Davi'])
        layout()
        press('[data-view=pooling]')
        outputs('readers',['Conflict','Maya','Maya'])
        assert 'Tick 28' in page.inner_text('#tick')
        assert page.locator('#grid button').count()==16
        assert page.locator('#raw tbody tr').count()==8
        assert '99.79%' in page.inner_text('#reader-sum')
        press('#reader-max')
        assert '0.5005' in page.inner_text('#pool')
        press('#grid button:nth-child(4)')
        assert page.input_value('#mask')=='custom'
        page.select_option('#mask','all')
        outputs('readers',['Bill']*3)
        page.select_option('#mask','none')
        outputs('readers',['Maya']*3)
        page.select_option('#mode','dissent')
        outputs('readers',['Conflict']*3)
        page.select_option('#mode','withdraw')
        outputs('readers',['Unknown']*3)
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
        assert page.locator('.resources a[href*="recall-nca-1.7"]').count()==2
        assert page.locator('.resources a[href*="recall-nca-one-six"]').count()==1
        for ext,name in [('csv','results/questions.csv'),('html','viewer/Recall NCA 1.7.html')]:
            with page.expect_download() as download:
                press(f'a[download][href$=".{ext}"]')
            assert download.value.path().read_bytes()==(SOURCE/name).read_bytes()
        with TemporaryDirectory() as folder:
            offline=Path(folder)/'Recall NCA 1.7.html'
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
