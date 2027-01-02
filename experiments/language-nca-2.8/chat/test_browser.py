"""Exercise the assembled chat via offline Playwright browser engines."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

HERE=Path(__file__).resolve().parent
HTML=HERE/'Language NCA 2.8 Chat.html'


def launch(pw,name):
    engine=getattr(pw,name)
    expected=Path(engine.executable_path)
    kwargs={}
    if not expected.is_file():
        folder=next(p for p in expected.parents if p.name.startswith(name+'-'))
        found=sorted(folder.parent.glob(name+'-*/'+expected.relative_to(folder).as_posix()))
        if found:
            def revision(p):
                return int(next(t.name for t in p.parents if t.name.startswith(name+'-')).split('-')[-1])
            kwargs['executable_path']=str(min(found,key=lambda p:abs(revision(p)-revision(expected))) if name=='webkit' else found[-1])
    return engine.launch(**kwargs)


def ready(p):
    expect(p.locator('#app')).to_have_attribute('aria-busy','false',timeout=18000)
    for sel in ('#alert','#problem'):
        assert not p.is_visible(sel),p.inner_text(sel)


def ask(p,message):
    count=p.locator('#history .assistant').count()
    p.fill('#input',message)
    p.press('#input','Enter')
    ready(p)
    expect(p.locator('#history .assistant')).to_have_count(count+1)
    return p.locator('.assistant .message').last.inner_text()


def click(p,label,place='#content'):
    p.locator(place).get_by_role('button',name=label,exact=True).first.click()
    ready(p)


def desk(p,label):
    click(p,label,'#desk')


def learning_tests(p, persistent):
    def open_learning():
        p.click('#learning')
        expect(p.locator('#heading')).to_contain_text('Learning')
        expect(p.locator('#content .detailsGrid')).to_contain_text('Weight norm')

    def metrics():
        return dict(p.locator('#content .detailsGrid').evaluate(
            'e=>Array.from(e.querySelectorAll("dt"),dt=>[dt.textContent,dt.nextElementSibling.textContent])'))

    def check_progress(expected,tested):
        expect(p.locator('#desk .progressCard .score strong')).to_have_text(f'{expected} / {tested}')

    # No training until the user reviews the proposal.
    p.click('#teach')
    click(p,'Use example phrase')
    click(p,'Review lesson')
    click(p,'Back')
    expect(p.locator('#phrase')).to_have_value('Blue lantern rising')
    click(p,'Review lesson')
    click(p,'Teach')
    expect(p.locator('#desk')).to_contain_text('Blue lantern rising')
    ask(p,'Blue lantern rising')
    expect(p.locator('.assistant').last.locator('.applied')).to_be_visible()
    p.locator('.assistant').last.get_by_text('Diagnostics').click()
    expect(p.locator('#content')).to_contain_text('Celebrate')
    p.click('#close')
    open_learning()
    before=metrics()
    assert before['Active phrases']=='1' and float(before['Weight norm'])>0
    click(p,'Change')
    p.select_option('#reaction','empathise')
    click(p,'Review lesson')
    click(p,'Teach')
    ask(p,'Blue lantern rising')
    p.locator('.assistant').last.get_by_text('Diagnostics').click()
    expect(p.locator('#content')).to_contain_text('Empathise')
    p.click('#close')
    open_learning()
    expect(p.locator('#content')).to_contain_text('Replaced')
    click(p,'Undo lesson')
    assert metrics()['Weight norm']==before['Weight norm']
    click(p,'Test')
    expect(p.locator('#input')).to_have_value('Blue lantern rising')
    p.fill('#input','')
    open_learning()
    click(p,'Undo lesson')
    assert float(metrics()['Weight norm'])==0
    p.click('#close')
    expect(p.locator('#desk')).not_to_contain_text('Blue lantern rising')
    # A linked lesson is isolated and removing the source chat also removes the update.
    p.click('#new')
    ready(p)
    ask(p,'Amber skies over the harbour')
    p.locator('.turnTeach').last.click()
    expect(p.locator('#phrase')).to_have_value('Amber skies over the harbour')
    expect(p.locator('#phrase')).to_have_attribute('readonly','')
    click(p,'Review lesson')
    click(p,'Teach')
    expect(p.locator('#desk')).to_contain_text('Amber skies')
    p.click('#new')
    ready(p)
    open_learning()
    click(p,'Change')
    p.select_option('#reaction','greet')
    click(p,'Review lesson')
    click(p,'Teach')
    expect(p.locator('#desk')).to_contain_text('Amber skies over the harbour” → Greet')
    p.locator('#sessions button').filter(has_text='Amber skies').first.click()
    ready(p)
    p.click('#more')
    click(p,'Delete chat')
    click(p,'Delete chat')
    expect(p.locator('#desk')).not_to_contain_text('Amber skies')
    # A reading session can propose facts and skills independently.
    p.click('#new')
    ready(p)
    p.click('#notes')
    click(p,'Use example note')
    click(p,'Find suggestions')
    expect(p.locator('#content .green')).to_have_count(3)
    p.click('#close')
    expect(p.locator('#desk .green')).to_have_count(3)
    open_learning()
    assert metrics()['Active phrases']=='0'
    p.click('#close')
    desk(p,'Accept lesson')
    desk(p,'Approve')
    desk(p,'Approve')
    assert 'York' in ask(p,'Where does the person Orla trusts live?')
    p.click('#teach')
    click(p,'Read a note')
    p.set_input_files('#noteFile',{'name':'note.txt','mimeType':'text/plain','buffer':'When I say “Harbour lights”, welcome me back.'.encode()})
    ready(p)
    expect(p.locator('#note')).to_have_value('When I say “Harbour lights”, welcome me back.')
    click(p,'Find suggestions')
    click(p,'Dismiss')
    expect(p.locator('#desk .green')).to_have_count(0)
    ask(p,'When I say “Harbour lights”, welcome me back.')
    expect(p.locator('#desk .green')).to_contain_text('Harbour lights')
    desk(p,'Accept lesson')
    check_progress(1,1)
    # A learned relationship wording generalises to new names, but every fact needs review.
    p.click('#teach')
    click(p,'Wording')
    click(p,'Use example wording')
    click(p,'Review wording')
    click(p,'Teach wording')
    assert metrics()['Wording examples']=='1'
    assert metrics()['Active phrases']=='2'
    assert float(metrics()['Last weight change'])>0
    p.click('#close')
    check_progress(2,2)
    ask(p,'Dana hangs her hat in Perth.')
    expect(p.locator('#desk .green')).to_contain_text('Perth')
    desk(p,'Approve')
    assert 'Perth' in ask(p,'Where does Dana live?')
    if persistent:
        p.reload()
        ready(p)
    open_learning()
    assert metrics()['Wording examples']=='1'
    assert metrics()['Active phrases']=='2'
    click(p,'Change wording')
    click(p,'Swap names')
    expect(p.locator('#subject')).to_have_value('York')
    p.select_option('#relation','follows')
    click(p,'Review wording')
    click(p,'Teach wording')
    expect(p.locator('#content')).to_contain_text('York follows Mira')
    assert metrics()['Wording examples']=='1'
    click(p,'Undo wording')
    assert metrics()['Wording examples']=='1'
    click(p,'Undo wording')
    assert metrics()['Wording examples']=='0'
    p.click('#close')
    check_progress(2,2)
    assert 'Perth' in ask(p,'Where does Dana live?')
    # Earlier lessons should still work after new learning and a restart.
    p.click('#new')
    ready(p)
    ask(p,'Blue lantern rising')
    expect(p.locator('.assistant').last.locator('.applied')).to_be_visible()
    p.locator('.assistant').last.get_by_text('Diagnostics').click()
    expect(p.locator('#content')).to_contain_text('Celebrate')
    p.click('#close')
    assert 'York' in ask(p,'Where does the person Orla trusts live?')
    p.click('#temporary')
    ready(p)
    open_learning()
    assert metrics()['Active phrases']=='0'
    p.click('#close')
    p.click('#temporary')
    ready(p)
    check_progress(2,2)


def exercise(p,engine):
    p.set_default_timeout(10000)
    ready(p)
    persistent='Saved' in p.inner_text('#storage')
    assert persistent or 'reload' in p.inner_text('#storage')
    p.click('#preference')
    p.press('#input','Enter')
    ready(p)
    expect(p.locator('#desk .green')).to_contain_text('short answers')
    desk(p,'Approve')
    ask(p,'For the book import, next check the citations.')
    assert '9' in ask(p,'I scored nine out of ten!') or 'nine' in p.locator('.assistant').last.inner_text().lower()
    if persistent:
        p.reload()
        ready(p)
        expect(p.locator('#desk')).to_contain_text('short answers')
    assert 'citation' in ask(p,'Back to the import. What was next?').lower()
    p.locator('.assistant .ref').last.click()
    expect(p.locator('#content')).to_contain_text('check the citations')
    p.keyboard.press('Escape')
    p.locator('.assistant').last.get_by_text('Diagnostics').click()
    expect(p.locator('#content')).to_contain_text('Weight norm')
    p.click('#close')
    p.select_option('#voice','professional')
    ready(p)
    expect(p.locator('#desk')).to_contain_text('short answers')
    p.click('#new')
    ready(p)
    expect(p.locator('#history article')).to_have_count(0)
    desk(p,'Correct')
    p.fill('#value','detailed replies')
    click(p,'Save correction')
    desk(p,'History')
    expect(p.locator('#content')).to_contain_text('short answers')
    expect(p.locator('#content')).to_contain_text('detailed replies')
    p.click('#close')
    p.click('#account')
    p.fill('#userName','Alex')
    click(p,'Switch user')
    expect(p.locator('#desk')).not_to_contain_text('detailed replies')
    expect(p.locator('#history article')).to_have_count(0)
    p.click('#account')
    p.fill('#userName','Me')
    click(p,'Switch user')
    expect(p.locator('#desk')).to_contain_text('detailed replies')
    p.click('#sessions button:first-child')
    ready(p)
    expect(p.locator('#history')).to_contain_text('Back to the import')
    p.click('#temporary')
    ready(p)
    expect(p.locator('#storage')).to_contain_text('reload')
    expect(p.locator('#desk')).not_to_contain_text('detailed replies')
    ask(p,'I live in York.')
    p.click('#temporary')
    ready(p)
    expect(p.locator('#history')).not_to_contain_text('York')
    expect(p.locator('#desk')).to_contain_text('detailed replies')
    desk(p,'Retract')
    click(p,'Retract')
    p.locator('#desk details summary').click()
    desk(p,'Forget')
    p.check('#content input[type=checkbox]')
    click(p,'Forget')
    expect(p.locator('#desk')).not_to_contain_text('detailed replies')
    expect(p.locator('#history')).not_to_contain_text('short answers')
    p.click('#new')
    ready(p)
    ask(p,'I live in Perth.')
    desk(p,'Dismiss')
    expect(p.locator('#desk .green')).to_have_count(0)
    p.click('#more')
    click(p,'Delete chat')
    click(p,'Delete chat')
    expect(p.locator('#sessions')).not_to_contain_text('Perth')
    p.click('#new')
    ready(p)
    ask(p,'Remember that I live in Hobart.')
    desk(p,'Approve')
    p.click('#transfer')
    file=p.locator('#bundle')
    file.set_input_files({'name':'bad.json','mimeType':'application/json','buffer':b'{"id":"bad","id":"other"}'})
    p.get_by_role('button',name='Preview import').click()
    expect(p.locator('#problem')).to_be_visible()
    if engine=='chromium':
        with p.expect_download() as dl:
            click(p,'Download JSON')
        saved=json.loads(dl.value.path().read_text('utf8'))
        assert saved['id']=='professional' and 'Hobart' not in json.dumps(saved)
        saved.update({'name':'New voice','revision':saved['revision']+1})
        file.set_input_files({'name':'new.json','mimeType':'application/json','buffer':json.dumps(saved).encode()})
        click(p,'Preview import')
        expect(p.locator('#content')).to_contain_text('New voice')
        click(p,'Cancel')
        p.click('#close')
        p.reload()
        ready(p)
        expect(p.locator('#voice')).not_to_contain_text('New voice')
        p.click('#transfer')
        file.set_input_files({'name':'new.json','mimeType':'application/json','buffer':json.dumps(saved).encode()})
        click(p,'Preview import')
        click(p,'Import')
        expect(p.locator('#voice')).to_contain_text('New voice')
        p.click('#profile')
        click(p,'Undo personality change')
        expect(p.locator('#voice')).not_to_contain_text('New voice')
    else:
        p.click('#close')
    p.select_option('#voice','alice')
    ready(p)
    learning_tests(p,persistent)
    ask(p,'Harbour lights')
    expect(p.locator('.assistant').last.locator('.applied')).to_be_visible()
    if engine=='chromium':
        p.mouse.move(0,0)
        p.evaluate('document.fonts.ready')
        p.screenshot(path=HERE/'preview.png')
    ask(p,'For the book import, next check the citations.')
    ask(p,'I scored nine out of ten!')
    assert 'citation' in ask(p,'Back to the import. What was next?').lower()
    p.click('#books')
    click(p,'Try The lighthouse keeper')
    click(p,'Attach book')
    assert 'Leo Park' not in ask(p,'Who does Dr. Vale trust?')
    p.click('#books')
    click(p,'The lighthouse keeper · 3 chapters')
    p.select_option('#limit','2')
    click(p,'Update limit')
    assert 'Leo Park' in ask(p,'Who does Dr. Vale trust?')
    p.locator('.assistant .ref').last.click()
    expect(p.locator('mark')).to_be_visible()
    p.click('#close')
    p.click('#books')
    click(p,'The lighthouse keeper · 3 chapters')
    p.select_option('#limit','1')
    click(p,'Update limit')
    expect(p.locator('body')).not_to_contain_text('Leo Park')
    desk(p,'Detach book')
    expect(p.locator('#history')).to_contain_text('citation')
    for width in (320,390,768,1024,1366):
        p.set_viewport_size({'width':width,'height':680})
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
        if width<800:
            p.click('#menu')
            expect(p.locator('#content')).to_contain_text('New chat')
            p.keyboard.press('Escape')
        if width<1120:
            p.click('#inspector')
            expect(p.locator('#content')).to_contain_text('York')
            click(p,'View learning')
            expect(p.locator('#content .score strong').first).to_have_text('2 / 2')
            click(p,'Teach wording')
            click(p,'Use example wording')
            assert p.locator('#panel').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),width
            click(p,'Review wording')
            click(p,'Back')
            expect(p.locator('#sentence')).to_have_value('Mira hangs her hat in York.')
            p.keyboard.press('Escape')
        expect(p.locator('#input')).to_be_in_viewport()
    for i,policy in enumerate(('rules','context','last','grid','local')):
        p.click('#settings')
        p.locator('#content select').first.select_option(policy)
        p.locator('#content select').last.select_option(('template','retrieval','learned')[i%3])
        click(p,'Apply settings')
        answer=ask(p,'I got nine out of ten!')
        assert '9' in answer or 'nine' in answer.lower()
        p.locator('.assistant').last.get_by_text('Diagnostics').click()
        expect(p.locator('#content')).to_contain_text(policy.capitalize())
        p.click('#close')
    return persistent

def austen_chapters(p):
    sources=[root/'kit'/'runs'/'austen.txt' for root in
             (HERE.parent,HERE.parent.parent/'language-nca-2.6',HERE.parent.parent/'language-nca-2.5')]
    source=next((f for f in sources if f.is_file()),None)
    if source is None:
        return False
    assert hashlib.sha256(source.read_bytes()).hexdigest()=='48e0522844402a86a3ea98f0947ba85ea54838db3c59022299298ed968a5a163'
    p.click('#books')
    p.set_input_files('#bookFile',source)
    click(p,'Import book')
    expect(p.locator('#limit option')).to_have_count(61)
    p.select_option('#limit','34')
    click(p,'Attach book')
    question='Who does Elizabeth Bennet marry?'
    assert 'Darcy' not in ask(p,question)
    p.click('#books')
    click(p,'austen.txt · 61 chapters')
    p.select_option('#limit','61')
    click(p,'Update limit')
    assert 'Darcy' in ask(p,question)
    refs=p.locator('.assistant').last.locator('.ref')
    assert refs.count()>0
    refs.first.click()
    expect(p.locator('mark')).to_be_visible()
    p.click('#close')
    assert 'Wickham' in ask(p,'Why did she refuse him the first time?')
    p.click('#books')
    click(p,'austen.txt · 61 chapters')
    p.select_option('#limit','34')
    click(p,'Update limit')
    p.reload()
    ready(p)
    expect(p.locator('body')).not_to_contain_text('Darcy')
    expect(p.locator('body')).not_to_contain_text('Wickham')
    assert 'Darcy' not in ask(p,question)
    desk(p,'Detach book')
    return True


def failure_cases(page):
    # Two real tabs share a generation. Exactly one write based on it may commit.
    first=page()
    second=page()
    for tab in (first,second):
        tab.goto(HTML.as_uri())
        ready(tab)
    for tab,msg in ((first,'My name is Willow.'),(second,'My name is Claire.')):
        tab.fill('#input',msg)
    for tab in (first,second):
        tab.evaluate("document.querySelector('#ask').requestSubmit()")
    for tab in (first,second):
        expect(tab.locator('#app')).to_have_attribute('aria-busy','false')
    assert sum('Reload' in tab.inner_text('#alert') for tab in (first,second))==1
    first.reload()
    ready(first)
    thread=first.inner_text('#history')
    assert ('Willow' in thread)!=('Claire' in thread)
    # Deliberately corrupt only this test browser context's synthetic record.
    first.evaluate("""async () => {
        const {name}=(await indexedDB.databases()).find(db=>db.name==='LanguageNCA-Chat-28');
        const db=await new Promise((resolve,reject)=>{
            const r=indexedDB.open(name);
            r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
        });
        await new Promise((resolve,reject)=>{
            const tx=db.transaction('accounts','readwrite'),store=tx.objectStore('accounts');
            const key=JSON.stringify(['Me','local']),get=store.get(key);
            get.onsuccess=()=>store.put({...get.result,schemaVersion:999},key);
            tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
        });
        db.close();
    }""")
    first.reload()
    expect(first.locator('#problem')).to_be_visible()
    click(first,'Start temporary chat')
    expect(first.locator('#storage')).to_contain_text('reload')
    expect(first.locator('#history article')).to_have_count(0)
    first.close()
    second.close()


def run(name):
    with sync_playwright() as pw:
        browser=launch(pw,name)
        proxy={'server':'http://127.0.0.1:1'} if name=='webkit' else None
        ctx=browser.new_context(viewport={'width':1366,'height':990},offline=not proxy,proxy=proxy,service_workers='block')
        remote=[];errors=[]
        ctx.on('request',lambda req:remote.append(req.url[:90]) if req.url.startswith(('http:','https:')) else None)
        def page():
            tab=ctx.new_page()
            tab.on('pageerror',lambda error:errors.append(str(error)))
            return tab
        p=page()
        p.goto(HTML.as_uri())
        persistent=exercise(p,name)
        checks=['keyboard','review and dismiss','user switch','new chat and resume','temporary mode',
                'preference correction, retraction and source removal','delete session','detour and resumption',
                'offline reload' if persistent else 'unavailable storage notice',
                'voice swap and malformed import','lesson training, correction and undo','teaching a chat turn, revising from another session and deleting its source',
                'review text and query nested relationship','note import, dismiss and accept from chat',
                'wording learned for new names, reversed and undone','earlier example retention and user isolation',
                'source and diagnostics','chapter limit lowered again','menu, memory and learning at narrow widths','five policies and three writer selections']
        skipped=[]
        if name=='chromium':
            if austen_chapters(p):
                checks.append('Austen chapter 34 to 61 to 34 and reload')
            else:
                skipped.append('Austen corpus missing. Add pinned text to kit/runs/austen.txt.')
            failure_cases(page)
            checks+=['profile export, cancelled preview, import and undo','two writers on one revision','corrupt account recovery']
        assert not remote and not errors,(remote,errors)
        result=dict(browser=name,version=browser.version,network='closed local proxy' if proxy else 'offline emulation',
            remote_requests=len(remote),errors=errors,standalone_bytes=HTML.stat().st_size,
            standalone_sha256=hashlib.sha256(HTML.read_bytes()).hexdigest(),layout='desktop emulation at 320–1366 CSS px',
            persistent=persistent,checks=checks,skipped=skipped)
        browser.close()
        return result


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--browser',choices=['chromium','firefox','webkit'])
    args=cli.parse_args()
    names=[args.browser] if args.browser else ['chromium','firefox','webkit']
    with ThreadPoolExecutor(max_workers=len(names)) as pool:
        result=dict(zip(names,pool.map(run,names)))
    if not args.browser:
        (HERE/'browser.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf8',newline='\n')
    print(json.dumps(result,indent=2))
