"""Use a fresh, offline browser profile for each engine."""
from pathlib import Path
import runpy,json,hashlib
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
chat=runpy.run_path(str(root/'chat/test_browser.py'))
url=chat['HTML'].as_uri()
ready=chat['ready']
def check(engine):
    with sync_playwright() as pw:
        b=chat['launch'](pw,engine)
        p=b.new_page(viewport=dict(width=1240,height=850),offline=engine!='webkit',proxy={'server':'http://127.0.0.1:1'} if engine=='webkit' else None)
        p.set_default_timeout(18000)
        errors=[]
        p.on('pageerror',lambda err:errors.append(str(err)))
        p.on('request',lambda req:errors.append(req.url[:50]) if req.url.startswith('http') else None)
        p.goto(url);ready(p)
        persistent='Saved' in p.inner_text('#storage')
        if engine=='chromium':p.screenshot(path=str(root/'runs/home.png'))
        def click(label):
            p.locator('#content').get_by_role('button',name=label,exact=True).first.click()
            ready(p)
        p.click('#meaning')
        click('Compare')
        expect(p.locator('.matchBox strong').first).to_have_text('Meaning match')
        if engine=='chromium':p.screenshot(path=str(root/'runs/match.png'))
        for w in [320,390,1240]:
            p.set_viewport_size(dict(width=w,height=860))
            assert p.locator('#content').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        for example in ['Opposite','Uncertain']:
            click(example)
            expect(p.locator('.matchBox strong').first).to_have_text('No automatic match')
        click('Reworded')
        original=p.input_value('#alternative')
        click('Save first phrase as a lesson')
        click('Compare');click('Teach same meaning')
        expect(p.locator('.meaningExample')).to_have_count(1)
        click('Try in chat')
        first=chat['ask'](p,original)
        expect(p.locator('.assistant').last.locator('.applied')).to_contain_text('Meaning match')
        p.click('#learning')
        p.locator('.lesson').get_by_role('button',name='Compare meaning').first.click()
        p.fill('#alternative',original);click('Compare');click('Teach different meaning')
        expect(p.locator('.meaningExample')).to_contain_text('Different')
        click('Try in chat')
        second=chat['ask'](p,original)
        expect(p.locator('.assistant').last.locator('.applied')).to_have_count(0)
        if persistent:p.reload();ready(p)
        p.click('#learning')
        p.locator('.lesson').get_by_role('button',name='Compare meaning').first.click()
        expect(p.locator('.meaningExample')).to_contain_text('Different')
        click('Remove')
        expect(p.locator('.meaningExample')).to_have_count(0)
        p.click('#close')
        p.click('#settings')
        expect(p.locator('#semanticMode')).to_have_count(1)
        p.locator('#semanticMode').check()
        click('Apply settings')
        assert 'Meaning matching on' in p.inner_text('#foot')
        assert not errors,errors
        b.close()
        return dict(engine=engine,persistent=persistent,first=first,rejected=second,errors=errors)
if __name__=='__main__':
    (root/'runs').mkdir(exist_ok=True)
    with ThreadPoolExecutor(max_workers=3) as pool: results=list(pool.map(check,['chromium','firefox','webkit']))
    report=dict(sha256=hashlib.sha256(chat['HTML'].read_bytes()).hexdigest(),runs=results)
    (root/'results/browser.json').write_text(json.dumps(report,indent=2)+'\n',newline='\n')
    print(report)
