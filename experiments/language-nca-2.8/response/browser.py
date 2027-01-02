"""Offline production bundle checks. Start in a fresh Playwright context."""
import hashlib,json,runpy
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

HERE=Path(__file__).resolve().parent
base=runpy.run_path(str(HERE.parent/'chat'/'test_browser.py'))
ready,ask,click=map(base.get,['ready','ask','click'])
bundle=base['HTML']
kit=json.loads((HERE.parent/'kit28/learning/writer-review.json').read_bytes())

def check(p):
    p.goto(bundle.as_uri())
    ready(p)
    first=kit['cases'][0]['message']
    ask(p,kit['lesson'])
    expect(p.locator('#desk')).to_contain_text('Approve response')
    click(p,'Approve response','#desk')
    expect(p.locator('#desk')).to_contain_text('Remove response')
    template=ask(p,first)
    assert 'restoring the old motorbike' in template and template.count('?')==1,template
    example=p.locator('.assistant').last.get_by_role('button',name='Use this wording')
    expect(example).to_be_visible()
    p.click('#settings')
    p.locator('#content select').last.select_option('decoder')
    click(p,'Apply settings')
    initial=ask(p,first)
    assert 'restoring the old motorbike' in initial and initial.count('?')==1,initial
    assert initial!=template
    # Teach a reviewed, delexicalised preference from the first answer only.
    p.locator('#history').get_by_role('button',name='Use this wording').first.click()
    ready(p)
    expect(p.locator('#desk')).to_contain_text('Undo wording')
    after=ask(p,first)
    assert after==template,after
    click(p,'Undo wording','#desk')
    expect(p.locator('#desk')).not_to_contain_text('Undo wording')
    undone=ask(p,first)
    assert undone==initial,undone
    film=ask(p,kit['cases'][1]['message'])
    assert 'short film' in film and '?' not in film,film
    tentative=ask(p,kit['cases'][2]['message'])
    assert 'possibility' in tentative and '?' not in tentative,tentative
    friend=ask(p,kit['cases'][3]['message'])
    assert 'your friend' in friend.lower() and '?' not in friend,friend
    p.reload()
    ready(p)
    expect(p.locator('#desk')).to_contain_text('Remove response')
    expect(p.locator('#desk')).not_to_contain_text('Undo wording')
    click(p,'Remove response','#desk')
    expect(p.locator('#desk')).not_to_contain_text('Remove response')
    expect(p.locator('#history').get_by_role('button',name='Use this wording')).to_have_count(0)
    return dict(template=template,decoder=initial,approved=after,undo=undone,noQuestions=film,
                uncertain=tentative,otherActor=friend,reload=True,remove=True)

def main():
    with sync_playwright() as pw:
        browser=base['launch'](pw,'chromium')
        page=browser.new_page(viewport={'width':1366,'height':960},offline=True)
        page.set_default_timeout(4500)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('request',lambda r:errors.append(r.url) if r.url.startswith(('https:','http:')) else None)
        try:
            result=check(page)
            assert not errors,errors
            info=dict(bundle=hashlib.sha256(bundle.read_bytes()).hexdigest(),chromium=browser.version,
                      offline=True,results=result,errors=errors)
            print(json.dumps(info,ensure_ascii=False))
            (HERE/'browser.json').write_text(json.dumps(info,indent=2)+'\n',encoding='utf8',newline='\n')
        except Exception:
            print(page.locator('body').inner_text()[-1500:],errors)
            raise
        finally:
            browser.close()

if __name__=='__main__':main()
