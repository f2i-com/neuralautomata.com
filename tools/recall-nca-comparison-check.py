"""Check Recall NCA 1.10 on the hosted site, including both downloads and offline inference."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

SOURCE=Path(__file__).resolve().parents[1]/'experiments/recall-nca-1.10'
SLUG='recall-nca-one-ten'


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

        def comparison(expected,status='Resolved'):
            assert page.is_visible('#comparison')
            assert page.locator('#steps strong').all_text_contents()==expected
            assert page.inner_text('#cmpStatus')==status
            if status!='Resolved':
                assert 'No report added' in page.inner_text('#effect')
                assert not page.is_visible('#mapTab')
            layout()

        outputs('answers',['Mara','Zita'])
        comparison(['Mara','Follows','Zita','Orla'])
        assert 'Gwen' in page.inner_text('#support')
        assert 'Sanjay' in page.inner_text('#sources')
        press('#anchor')
        outputs('answers',['Zita','Zita'])
        press('#recipient')
        outputs('answers',['Mara','Zita'])
        press('#fieldLookup')
        assert 'Mara trusts Ivo' in page.inner_text('#content .traceReport')
        press('#detail .close')
        press('#mapTab')
        assert page.locator('#graph path').count()==1
        press('#graph [data-index="0"]')
        outputs('answers',['Mara','Zita'])
        press('#expansionTab')
        press('[data-field=trusts]')
        comparison(['Mara','Trusts','Ivo','Orla'])
        outputs('answers',['Mara','Ivo'])
        press('[data-field=helps]')
        comparison(['Mara','Helps','Unknown','Orla'],'Unknown')
        outputs('answers',['Mara','Unknown'])
        press('[data-field=follows]')
        press('[data-view=people]')
        assert page.locator('#facts td.changed').count()==1
        press('#facts td.changed button')
        outputs('answers',['Mara','Zita'])
        press('[data-view=grid]')
        outputs('trial',['Zita','Zita'])
        assert page.locator('#cells button').count()==16
        press('#readout')
        assert '79.03%' in page.inner_text('#evidence')
        page.select_option('#mode','clamp')
        outputs('trial',['Zita','Unknown'])
        press('#none')
        outputs('trial',['Zita','Zita'])
        page.select_option('#mode','erase')
        press('#all')
        outputs('trial',['Zita','Unknown'])
        press('#reset')
        outputs('trial',['Zita','Zita'])
        layout()
        press('#back')
        page.select_option('#preset','across')
        comparison(['Mara','Follows','Zita','Orla'])
        assert 'Orla trusts Zita' in page.inner_text('#effect')
        page.select_option('#preset','correction')
        outputs('answers',['Mara','Zita'])
        press('#anchor')
        outputs('answers',['Ivo','Ivo'])
        assert 'Zita' in page.inner_text('#support')
        page.select_option('#preset','conflict')
        comparison(['Mara','Follows','Conflict','Orla'],'Conflict')
        outputs('answers',['Mara','Unknown'])
        assert page.locator('#support .record').count()==2
        assert page.locator('#sources .record').count()==0
        press('#editAll')
        page.fill('#draft','Yuri: Mari lives in Darwin.\nZara: Kai lives in the same city as Mari.')
        press('#apply')
        page.fill('#ask','Where does Kai live?')
        press('#askForm button')
        outputs('answers',['Unknown','Darwin'])
        comparison(['Mari','Location','Darwin','Kai'])

    page=open_page()
    try:
        page.goto(base+entry)
        link='a[href*="experiments/'+SLUG+'/"]'
        page.wait_for_selector(link)
        labs=page.locator('a[href*="experiments/recall-nca-one-"]').evaluate_all(
            'links=>links.map(a=>a.getAttribute("href").split("/").at(-2))')
        start=labs.index(SLUG)
        assert labs[start:start+2]==[SLUG,'recall-nca-one-nine'],labs
        layout()
        press(link)
        exercise()
        assert page.locator('.brand').get_attribute('href')=='../../index.html'
        assert page.locator('.resources a[href*="recall-nca-1.10"]').count()==2
        assert page.locator('.resources a[href*="recall-nca-one-nine"]').count()==1
        for ext,name in [('csv','results/answers.csv'),('html','viewer/Recall NCA 1.10.html')]:
            with page.expect_download() as download:
                press(f'a[download][href$=".{ext}"]')
            assert download.value.path().read_bytes()==(SOURCE/name).read_bytes()
        with TemporaryDirectory() as folder:
            offline=Path(folder)/'Recall NCA 1.10.html'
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
