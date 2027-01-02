"""Exercise the packed application. No remote host, no existing browser profile."""
from pathlib import Path
import runpy,json,hashlib
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
chat=runpy.run_path(str(ROOT/'chat/test_browser.py'))
url=chat['HTML'].as_uri()
ready,ask,desk=map(chat.get,['ready','ask','desk'])
tea='I just made a cup of tea.'
higher='I got 9 out of 10 😅'
lower='I got 7 out of 10.'
condition='The old build got 8 out of 10. If the score drops, ask which test slipped.'
def run(engine):
 with sync_playwright() as pw:
    browser=chat['launch'](pw,engine)
    ctx=browser.new_context(offline=engine!='webkit',proxy={'server':'http://127.0.0.1:1'} if engine=='webkit' else None,viewport={'width':1366,'height':910})
    errors=[];ctx.on('request',lambda r:errors.append(r.url[:60]) if r.url.startswith('http') else None)
    def page():
        tab=ctx.new_page();tab.on('pageerror',lambda e:errors.append(str(e)));tab.set_default_timeout(8000)
        tab.goto(url);ready(tab)
        return tab
    p=page()
    persistent='Saved' in p.inner_text('#storage')
    p.click('#condition');expect(p.locator('#input')).to_have_value(condition)
    replies=[ask(p,condition),ask(p,tea)]
    assert 'tea' in replies[1]
    desk(p,'Pause');desk(p,'Resume')
    desk(p,'Edit');p.fill('#content input','6/10');chat['click'](p,'Save comparison')
    expect(p.locator('#desk')).to_contain_text('below 6/10')
    desk(p,'Undo change')
    p.select_option('#voice',index=1);ready(p)
    replies.append(ask(p,higher))
    assert '9/10' in replies[-1] and 'Which' not in replies[-1]
    if persistent:p.reload();ready(p)
    expect(p.locator('#desk')).to_contain_text('below 8/10')
    p.select_option('#voice',index=2);ready(p)
    replies.append(ask(p,lower))
    assert replies[-1]=='Which test slipped?'
    p.locator('.assistant').last.get_by_role('button',name='2 sources').click()
    assert p.locator('#content blockquote').all_text_contents()==[condition,lower]
    p.click('#close')
    if persistent:p.reload();ready(p)
    replies.append(ask(p,'The import test.'))
    assert 'import test' in replies[-1]
    assert 'Which test' not in ask(p,lower)
    assert p.locator('.assistant .message').all_text_contents().count('Which test slipped?')==1
    p.set_viewport_size({'width':375,'height':812})
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    p.click('#inspector');expect(p.locator('#content')).to_contain_text('Past requests')
    p.click('#close');p.set_viewport_size({'width':1366,'height':910})
    p.click('#temporary');ready(p)
    ask(p,condition);p.reload();ready(p)
    assert p.locator('#desk').get_by_role('button',name='Pause').count()==0
    assert 'Which test' not in ask(p,lower)
    if persistent:
        p.click('#new');ready(p);ask(p,condition)
        q=page()
        for tab in [p,q]:tab.fill('#input',lower)
        for tab in [p,q]:tab.evaluate("document.querySelector('#ask').requestSubmit()")
        for tab in [p,q]:expect(tab.locator('#app')).to_have_attribute('aria-busy','false')
        assert sum('Reload' in tab.inner_text('#alert') for tab in [p,q])==1
        q.close();p.bring_to_front()
        p.reload();ready(p)
        assert p.locator('.assistant .message').all_text_contents().count('Which test slipped?')==1
        try:assert 'Which test' not in ask(p,lower)
        except Exception:
            print(engine,p.inner_text('#alert'),p.inner_text('#problem'),p.inner_text('#history'),errors)
            raise
    if engine=='chromium':
        p.screenshot(path=str(ROOT/'runs/score.png'))
        # Local synthetic legacy records are created in a test-only context.
        ctx.clear_cookies()
        p.click('#account');p.fill('#userName','Upgrade');chat['click'](p,'Switch user')
        p.evaluate("""async()=>{
          const open=name=>new Promise((res,rej)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('accounts');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
          const a=await open('LanguageNCA-Chat-28'),b=await open('LanguageNCA-Chat-27'),key=JSON.stringify(['Upgrade','local']);
          const data=await new Promise(res=>{const r=a.transaction('accounts').objectStore('accounts').get(key);r.onsuccess=()=>res(r.result)});
          data.schemaVersion=2;data.sessions[0].title='Older session';
          await new Promise(res=>{const t=b.transaction('accounts','readwrite');t.objectStore('accounts').put(data,key);t.oncomplete=res});
          a.close();b.close()
        }""")
        p.click('#more');chat['click'](p,'Copy 2.7 chats');chat['click'](p,'Copy my data')
        expect(p.locator('#sessions')).to_contain_text('Older session')
        p.click('#account');p.fill('#userName','NoLegacy');chat['click'](p,'Switch user')
        p.click('#more');chat['click'](p,'Copy 2.7 chats');p.get_by_role('button',name='Copy my data').click()
        expect(p.locator('#problem')).to_contain_text('No 2.7 profile')
        p.reload();ready(p);expect(p.locator('#sessions')).not_to_contain_text('Older session')
    assert not errors,errors
    browser.close()
    return dict(engine=engine,persistence=persistent,acrossTabs=persistent,temporaryReset=True,citations=True,legacyCopy=engine=='chromium',replies=replies)
if __name__=='__main__':
 (ROOT/'runs').mkdir(exist_ok=True)
 with ThreadPoolExecutor(3) as pool:rows=list(pool.map(run,['chromium','firefox','webkit']))
 data=dict(sha256=hashlib.sha256(chat['HTML'].read_bytes()).hexdigest(),runs=rows)
 (ROOT/'results/browser.json').write_text(json.dumps(data,indent=2)+'\n',encoding='utf8',newline='\n')
 print(data)
