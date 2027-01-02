"""Exercise the standalone book reader on desktop browsers with all network access blocked."""
import argparse
import hashlib
import json
import re
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

HERE=Path(__file__).resolve().parent
HTML=HERE/'Language NCA 2.6.html'
def launch(pw,name):
    engine=getattr(pw,name)
    expected=Path(engine.executable_path)
    kwargs={}
    if not expected.is_file():
        folder=next(p for p in expected.parents if p.name.startswith(name+'-'))
        found=sorted(folder.parent.glob(name+'-*/'+expected.relative_to(folder).as_posix()))
        if found:
            if name=='webkit':
                def revision(p):
                    return int(next(t.name for t in p.parents if t.name.startswith('webkit-')).split('-')[-1])
                found.sort(key=lambda p:-abs(revision(p)-revision(expected)))
            kwargs['executable_path']=str(found[-1])
    return engine.launch(**kwargs)


def exercise(p,capture=False):
    p.set_default_timeout(12000)
    def ready():
        p.wait_for_selector('#import:enabled')
        assert not p.locator('#error').is_visible(),p.locator('#error').inner_text()
    def ask(q):
        count=p.locator('.answer').count()
        p.fill('#question',q)
        p.press('#question','Enter')
        ready()
        expect(p.locator('.answer')).to_have_count(count+1)
        return p.locator('.answer').last.inner_text()
    def open_book(text,title,revision=False):
        p.click('#revise' if revision else '#import')
        if isinstance(text,bytes):
            p.set_input_files('#file',{'name':'novel.txt','mimeType':'text/plain','buffer':text})
            expect(p.locator('#text')).not_to_be_empty()
        else:p.fill('#text',text)
        p.fill('#bookTitle',title)
        p.click('#preview')
        expect(p.locator('#addBook')).to_be_enabled()
    def index(title):
        p.click('#addBook')
        ready()
        expect(p.locator('#bookName')).to_have_text(title)
    def remove():
        p.click('#remove')
        p.click('#contents .primary')
        ready()
    ready()
    p.click('#sample')
    ready()
    temporary=p.locator('#storage').inner_text()=='Temporary library'
    if temporary:
        expect(p.locator('#warnings')).to_contain_text('lost when the reader closes')
    expect(p.locator('#limit')).to_have_value('1')
    expect(p.locator('#people')).to_contain_text('Mira Vale')
    expect(p.locator('#people')).to_contain_text('Pip')
    expect(p.locator('#people')).not_to_contain_text('Leo Park')
    assert 'Mira Vale' in ask('Who is Pip?')
    assert 'Leo Park' not in ask('Who does Dr. Vale trust?')
    expect(p.locator('article').last.locator('.ref')).to_have_count(0)
    p.click('#characters')
    p.fill('#findPerson','Dr. Vale')
    expect(p.locator('#castList .person')).to_have_count(1)
    p.fill('#findPerson','pip')
    expect(p.locator('#castList .person')).to_have_count(1)
    p.locator('#castList .person').first.click()
    expect(p.locator('#castTitle')).to_have_text('Mira Vale')
    expect(p.locator('#profile')).to_contain_text('Pip')
    p.locator('#profile .mention').filter(has_text='Pip').first.click()
    ready()
    expect(p.locator('mark')).to_contain_text('Pip')
    nickname=p.locator('mark').text_content()
    assert 'Leo Park' not in p.locator('#passage').inner_text()
    p.click('#traceBack')
    expect(p.locator('#castTitle')).to_have_text('Mira Vale')
    p.click('#profiles')
    expect(p.locator('#findPerson')).to_be_visible()
    p.click('#cast .close')
    p.fill('#note','Read this again')
    p.click('#saveNote')
    ready()
    expect(p.locator('#saved')).to_have_text('Saved')
    p.click('#scope .advance')
    ready()
    expect(p.locator('.answer')).to_have_count(0)
    expect(p.locator('#people')).to_contain_text('Leo Park')
    expect(p.locator('#people')).not_to_contain_text('Sam Vale')
    assert 'Leo Park' in ask('Who does Dr. Vale trust?')
    p.locator('article .ref').last.click()
    ready()
    assert 'Hobart' in ask('Where does he live?')
    p.locator('.diagnostics').last.click()
    expect(p.locator('#contents pre')).to_contain_text('evidence')
    p.click('#details .close')
    if not temporary:
        p.reload()
        ready()
    expect(p.locator('#bookName')).to_have_text('The lighthouse keeper')
    expect(p.locator('#limit')).to_have_value('2')
    p.click('#notes')
    p.locator('#contents button').filter(has_text='Read this again').click()
    ready()
    assert p.locator('mark').text_content()==nickname
    p.click('#clearNote')
    ready()
    expect(p.locator('#saved')).to_have_text('Removed')
    p.select_option('#limit','3')
    ready()
    expect(p.locator('#people')).to_contain_text('Sam Vale')
    assert 'Leo Park' in ask('Who does Dr. Vale trust?')
    assert 'Hobart' in ask('Where does he live?')
    expect(p.locator('article .miniPerson').first).to_be_visible()
    refs=p.locator('article').last.locator('.ref').all_inner_texts()
    assert len(refs)==len(set(refs))
    p.locator('article .ref').last.click()
    ready()
    if capture:
        p.evaluate('document.fonts.ready')
        p.mouse.move(3,3)
        p.screenshot(path=str(HERE/'preview.png'),full_page=True,animations='disabled')
    assert 'Hobart' in ask('Where does the person Pip trusts live?')
    ask('Where does Vale live?')
    expect(p.locator('article').last.locator('small').first).to_contain_text('clarify')
    expect(p.locator('article').last.locator('.ref')).to_have_count(0)
    assert 'Sam Vale' in ask('Who lives in Perth?')
    p.locator('#people .person').filter(has_text='Sam Vale').first.click()
    expect(p.locator('#profile')).to_contain_text('pronoun')
    p.locator('#profile .mention').filter(has_text='pronoun').first.click()
    ready()
    expect(p.locator('mark')).to_contain_text('He')
    p.select_option('#limit','1')
    ready()
    expect(p.locator('#traceBack')).to_be_hidden()
    assert 'Sam Vale' not in p.locator('#workspace').text_content()
    assert 'Sam Vale' not in p.locator('#cast').text_content()
    expect(p.locator('#people')).not_to_contain_text('Leo Park')
    assert 'Hobart' not in ask('Where does he live?')
    mixed='\n\n'.join(['Preface text.','Prologue','Chapter I','did. He spoke.','Chapter II','42','Chapter III','Epilogue','Section 1. Licence'])
    open_book(mixed,'Boundary preview')
    expect(p.locator('.chapter')).to_have_count(5)
    expect(p.locator('.chapter input:first-child').first).to_have_value('Prologue')
    expect(p.locator('.chapter input:first-child').last).to_have_value('Epilogue')
    expect(p.locator('.chapter input[type=number]').first).to_have_value('0')
    p.click('#detection button')
    expect(p.locator('.chapter')).to_have_count(8)
    p.click('#importer .close[aria-label]')
    text='Chapter I\r\n\r\n🌒 cafe\u0301\r\n\r\nOrla trusts Dana.\r\n\r\n<script>window.bad=1</script>\r\n\r\nChapter II\r\n\r\nDana lives in York.'
    open_book(text.encode('utf8'),'Another story')
    expect(p.locator('.chapter')).to_have_count(2)
    p.locator('.chapter').last.locator('input').first.fill('A different title')
    index('Another story')
    assert 'Dana' in ask('Who does Orla trust?')
    p.locator('.ref').first.click()
    ready()
    lo,hi=map(int,re.findall(r'\[(\d+), (\d+)\)',p.locator('#location').inner_text())[0])
    quote=text.encode('utf-16-le')[lo*2:hi*2].decode('utf-16-le')
    assert 'Dana' in quote and p.locator('mark').text_content()==quote
    assert not p.evaluate('Boolean(window.bad)')
    assert not p.locator('#passage script').count()
    open_book('Orla trusts Mara.\n\nMara lives in Lyon.','Revised story',True)
    p.locator('#text').evaluate('e=>e.setSelectionRange(19,19)')
    p.click('#split')
    expect(p.locator('.chapter')).to_have_count(2)
    p.locator('.chapter').last.locator('button').click()
    expect(p.locator('.chapter')).to_have_count(1)
    index('Revised story')
    expect(p.locator('#meta')).to_contain_text('Rev 2')
    assert 'Mara' in ask('Who does Orla trust?')
    remove()
    expect(p.locator('#shelf button')).to_have_count(1)
    expect(p.locator('#people')).not_to_contain_text('Mara')
    assert 'Mira Vale' in ask('Who is Pip?')
    for width in (320,390,760,761,1080,1366):
        p.set_viewport_size({'width':width,'height':900})
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
        p.click('#characters')
        p.fill('#findPerson','Mira')
        p.locator('#castList .person').first.click()
        assert p.evaluate('document.querySelector("#cast").scrollWidth<=document.querySelector("#cast").clientWidth+1'),width
        p.locator('#profile .mention').filter(has_text='Pip').first.click()
        ready()
        expect(p.locator('mark')).to_contain_text('Pip')
        if width<=760:
            expect(p.locator('#thread')).to_be_hidden()
            p.click('#back')
            expect(p.locator('#thread')).to_be_visible()
    # Interrupt an actual worker import after the first committed chapter.
    large='\n\n'.join(f'Chapter {n}\n\nOrla trusts Vera.' for n in range(1,90))
    open_book(large,'Checkpoint test')
    p.evaluate("""() => {
      const task=document.querySelector('#task');
      const stop=new MutationObserver(()=>{
        if(/^Indexed [1-9]/.test(task.textContent)){
          stop.disconnect();document.querySelector('#cancel').click();
        }
      });
      stop.observe(task,{childList:true});
    }""")
    p.click('#addBook')
    expect(p.locator('#resume')).to_be_visible(timeout=30000)
    if not temporary:
        p.reload()
        ready()
    p.click('#resume')
    expect(p.locator('#resume')).to_be_hidden(timeout=30000)
    ready()
    expect(p.locator('#meta')).to_contain_text('89 / 89')
    assert 'Vera' in ask('Who does Orla trust?')
    remove()
    remove()
    expect(p.locator('#shelf button')).to_have_count(0)
    p.reload()
    ready()
    expect(p.locator('#empty')).to_be_visible()
    return temporary


def run(name):
    with sync_playwright() as pw:
        b=launch(pw,name)
        # Windows WebKit blocks file navigation under offline emulation.
        proxy={'server':'http://127.0.0.1:1'} if name=='webkit' else None
        ctx=b.new_context(viewport={'width':1366,'height':1152},offline=not proxy,proxy=proxy,service_workers='block')
        remote=[];errors=[]
        ctx.on('request',lambda r:remote.append(r.url[:100]) if r.url.startswith(('http:','https:')) else None)
        p=ctx.new_page()
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(HTML.as_uri())
        temporary=exercise(p,name=='chromium')
        assert not remote and not errors,(remote,errors)
        result=dict(browser=name,version=b.version,network='closed local proxy' if proxy else 'offline emulation',
            remote_requests=len(remote),errors=errors,standalone_bytes=HTML.stat().st_size,
            standalone_sha256=hashlib.sha256(HTML.read_bytes()).hexdigest(),layout='desktop emulation at 320–1366 CSS px',
            persistent=not temporary,
            checks=['nickname and title references','pronoun follow-up after citation jump','ambiguous family name','profile search and chapter jumps','chapter limit','source jump','notes','temporary storage warning' if temporary else 'offline reopen','UTF-8 file and exact UTF-16 offsets',
                    'inert text','paste','boundary changes','chapter sequence, prologue, epilogue and restore',
                    'revision','book isolation','cancel and resume','delete'])
        b.close()
        return result


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--browser',choices=['chromium','firefox','webkit'])
    args=cli.parse_args()
    names=[args.browser] if args.browser else ['chromium','firefox','webkit']
    result={name:run(name) for name in names}
    if not args.browser:
        (HERE/'browser.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf8',newline='\n')
    print(json.dumps(result,indent=2))
