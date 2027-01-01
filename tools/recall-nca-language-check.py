"""Check Recall NCA 1.5 on the hosted site, including both downloads and offline inference."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

SOURCE=Path(__file__).resolve().parents[1]/'experiments/recall-nca-1.5'
SLUG='recall-nca-one-five'


def check(browser, base, width, entry):
    touch=width<=820
    errors=[]

    def open_page(offline=False):
        p=browser.new_page(viewport={'width':width,'height':900},has_touch=touch,offline=offline)
        p.set_default_timeout(15000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda m:errors.append(m.text[:180]) if m.type=='error' else None)
        p.on('response',lambda r:errors.append((r.url,r.status)) if r.status>=400 else None)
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
        assert page.inner_text('#answer')=='Conflict'
        page.fill('#message','Ana: I retract my claim about who Zoë trusts.')
        press('#add')
        assert page.inner_text('#answer')=='Émile'
        page.fill('#ask','Where does Zoë live?')
        press('#askForm button')
        assert page.inner_text('#answer')=='Perth'
        page.select_option('#preset','eight')
        assert page.locator('#sources > div').count()==8
        assert page.inner_text('#lineInfo')=='9 turns · 1 skipped'
        page.select_option('#preset','full')
        assert page.inner_text('#answer')=='Unknown'
        press('[data-view=people]')
        assert page.locator('#facts tbody tr').count()==16
        press('#slots button[type=submit]')
        assert page.locator('#facts tbody tr:first-child td').all_inner_texts()==['01','Márta']+['Unknown']*6
        press('#restore')
        layout()
        page.select_option('#preset','sixteen')
        press('[data-view=edit]')
        assert page.locator('#comparisons b').all_text_contents()==['red','red','green']
        press('#invert')
        assert page.locator('#comparisons b').all_text_contents()==['red','green','red']
        page.select_option('#mode','clamp')
        page.select_option('#mask','reader')
        assert page.locator('#comparisons b').last.inner_text()=='Unknown'
        layout()

    page=open_page()
    try:
        page.goto(base+entry)
        link='a[href*="experiments/'+SLUG+'/"]'
        page.wait_for_selector(link)
        layout()
        press(link)
        exercise()
        assert page.locator('.resources a[href*="recall-nca-1.5"]').count()==2
        assert page.locator('.resources a[href*="recall-nca-one-four"]').count()==1
        for ext,name in [('csv','fresh/summary.csv'),('html','viewer/Recall NCA 1.5.html')]:
            with page.expect_download() as download:
                press(f'a[download][href$=".{ext}"]')
            assert download.value.path().read_bytes()==(SOURCE/name).read_bytes()
        with TemporaryDirectory() as folder:
            offline=Path(folder)/'Recall NCA 1.5.html'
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
