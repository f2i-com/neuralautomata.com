"""Run the user's coordination and bounded-year examples in the final offline package."""
import sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'viewer'))
from test_viewer import launch
from playwright.sync_api import expect,sync_playwright
with sync_playwright() as pw:
    for kind in ('chromium','firefox','webkit'):
        b=launch(pw,kind)
        ctx=b.new_context(offline=kind!='webkit',service_workers='block',proxy={'server':'http://127.0.0.1:1'} if kind=='webkit' else None)
        page=ctx.new_page()
        errors=[]
        page.on('request',lambda req:errors.append('network request') if req.url.startswith(('https:','http:')) else None)
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto((ROOT/'Language NCA 2.4.html').as_uri())
        def ready():
            expect(page.locator('#status')).to_have_text('Ready',timeout=30000)
        def sample(name):
            page.click('#examples')
            page.locator('#stories button').filter(has_text=name).click()
            ready()
        def ask(q):
            count=page.locator('#turns .reply').count()
            page.fill('#question',q)
            page.press('#question','Enter')
            expect(page.locator('#turns .answerText')).to_have_count(count+1)
            return page.locator('#turns .answerText').last.inner_text()
        ready()
        sample('Who helped Vera?')
        assert ask('Who helped Vera?')=='Noor and Otis helped Vera.'
        assert 'Bea' in ask('Who said Theo helped Vera?')
        sample('A bounded residence')
        assert 'Perth' in ask('Where did Vera live in 2019?')
        assert 'Perth' not in ask('Where did Vera live in 2024?')
        assert 'Sydney' in ask('Where does Vera live now?')
        assert not errors,errors
        print(kind,'offline coordination and finite dates passed',flush=True)
        b.close()
