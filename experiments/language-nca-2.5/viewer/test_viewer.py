"""Offline acceptance, desktop worker timing and responsive layout tests for Language NCA 2.5."""
import argparse, contextlib, functools, hashlib, http.server, json, math, os, platform, statistics, threading, time
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

HERE=Path(__file__).resolve().parent
PACKED=HERE/'Language NCA 2.5.html'
VOICES=['Who spoke first?','Who heard that Finn helped Iris?','Who does Leo believe helped Iris?','Who did Ada say Bea said helped Iris?','Who actually helped Iris?']
SHARED=['Who actually helped Iris?','Who did Bea say helped Iris?','Who said Theo helped Iris?','Who offered to help Iris?']
EVENTS=['Who offered to help Anya?','Who planned to help Anya?','Who actually helped Anya?','Where does Anya live now?','Where did Anya move to?']
STORY=['Where does Sarah live now?','What about her cat?','Why did Sarah move?','How old is Midnight?','Where did Sarah live before?']
LINKS=['Who does Finn trust?','Who trusts Luca?','Who is trusted by the person Finn trusts?','Where does the person Luca trusts live?','Who is trusted by Luca?']

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

@contextlib.contextmanager
def source_url():
    handler=functools.partial(Quiet,directory=str(HERE))
    with http.server.ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:yield 'http://127.0.0.1:%d/index.html'%server.server_port
        finally:server.shutdown()

def launch(pw,name):
    kind=getattr(pw,name)
    path=Path(kind.executable_path)
    options={}
    if not path.exists():
        folder=next(p for p in path.parents if p.name.startswith(name+'-'))
        found=sorted(folder.parent.glob(name+'-*/'+path.relative_to(folder).as_posix()))
        if found:
            # Newer WebKit builds can have incompatible emulation methods.
            if name=='webkit':
                revision=lambda p:int(p.name.split('-')[-1])
                found.sort(key=lambda p:-abs(revision(p.parent)-revision(folder)))
            options['executable_path']=str(found[-1])
    return kind.launch(**options)

def memory():
    """Approximate combined resident sets in this isolated browser run, including driver."""
    try:
        import psutil
    except ImportError:return None
    total=0
    for p in psutil.Process(os.getpid()).children(recursive=True):
        try:total+=p.memory_info().rss
        except psutil.Error:pass
    return total or None

# Observe the worker's actual initialisation. No replacement of its inference or replies.
WATCH="""
window.recorded={};
const post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(msg,...args) {
  if(msg?.type==='init')window.benchWorker=this;
  if(msg?.type==='ask'){
    const answer=e=>{
      const result=e.data;
      if(result.id!==msg.id||result.type!=='answer')return;
      this.removeEventListener('message',answer);
      window.recorded.lastAnswer=result.answer;
    };
    this.addEventListener('message',answer);
  }
  if(msg?.type==='init'||msg?.type==='read'){
    const t=performance.now();
    const capture=e=>{
      const r=e.data;
      if(r.id!==msg.id||r.type==='progress')return;
      this.removeEventListener('message',capture);
      if(msg.type==='init')window.recorded.ready={model:r.model,precision:r.precision,backend:r.backend,bytes:r.bytes};
      window.recorded[msg.type]=performance.now()-t;
    };
    this.addEventListener('message',capture);
  }
  return post.call(this,msg,...args);
};
"""
BENCH="""
async ({questions,iterations})=>{
  const worker=window.benchWorker;
  if(!worker)throw new Error('Worker was not initialised');
  let epoch=0;
  const call=(type,data={})=>new Promise((resolve,reject)=>{
    const id=++epoch;
    const start=performance.now();
    worker.onerror=e=>reject(new Error(e.message));
    worker.onmessage=e=>{
      const m=e.data;
      if(m.id!==id||m.type==='progress')return;
      if(m.type==='error')reject(new Error(m.message));
      else resolve({ms:performance.now()-start,response:m});
    };
    worker.postMessage({id,type,...data});
  });
  try{

    const times=[];
    for(let i=0;i<iterations+11;i++){
      const r=await call('ask',{question:questions[i%questions.length],reader:'graph',mode:'conversation'});
      if(!r.response.answer?.action)throw Error('No structured answer');
      times.push(r.ms);
    }
    return times;
  }finally{worker.terminate();}
}
"""

def exercise(page,capture=None):
    page.set_default_timeout(15000)
    def ready():
        page.wait_for_function("document.querySelector('#status').textContent==='Ready'||!document.querySelector('#error').hidden",timeout=120000)
        assert page.locator('#status').inner_text()=='Ready',page.locator('#problem').text_content()
    def ask(q):
        n=page.locator('#turns .reply').count()
        page.fill('#question',q)
        page.press('#question','Enter')
        expect(page.locator('#turns .answerText')).to_have_count(n+1,timeout=30000)
        return page.locator('#turns .answerText').last.inner_text()
    def width(w):
        page.set_viewport_size({'width':w,'height':920 if w>=900 else 810})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),w
    def close(selector='#drawer'):page.locator(selector+' .exit').first.click()
    def setting(mode,replay=False):
        page.click('#settings')
        page.select_option('#mode',mode)
        page.click('#replayConfig' if replay else '#applyConfig')
        ready()
    def example(name):
        page.click('#examples')
        page.locator('#stories button').filter(has_text=name).click()
        ready()
    def new(story):
        page.click('#clear')
        ready()
        assert page.input_value('#passage')==''
        page.fill('#passage',story)
        page.click('#read')
        ready()
    ready()
    expect(page.locator('#savedCount')).to_have_text('0')
    expect(page.locator('#mode')).to_have_value('conversation')
    expect(page.locator('h1')).to_contain_text('2.5')
    assert 'Mira told Leo' in page.input_value('#passage')
    page.click('#settings')
    expect(page.locator('#config select')).to_have_count(1)
    expect(page.locator('#config option')).to_have_count(3)
    expect(page.locator('#modelInfo')).to_contain_text('Language NCA 2.5')
    expect(page.locator('#engine')).to_contain_text('JavaScript CPU')
    page.select_option('#mode','quote')
    page.keyboard.press('Escape')
    expect(page.locator('#mode')).to_have_value('conversation')

    def answer_values():
        return sorted(page.evaluate("window.recorded.lastAnswer?.values||[]"))
    def answers():
        return page.locator('.answerText').all_text_contents()
    def glossary():
        page.click('#teach')
        expect(page.locator('#glossary')).to_be_visible()
    def applyLesson():
        page.click('#confirmLesson')
        expect(page.locator('#glossary')).to_be_hidden()
        ready()
    def preview(s):
        page.fill('#definition',s)
        page.click('#previewLesson')
        expect(page.locator('#confirmLesson')).to_be_visible()
    def drop():
        page.click('.dropLesson')
        applyLesson()
        expect(page.locator('#lessonCount')).to_be_hidden()
    def askAll():
        page.click('.askAll')
        ready()
        return answers()

    # Each named listener sits beside a speaker. A quote does not start its own turn.
    speaking=page.locator('#speech [data-kind=speech]')
    expect(speaking).to_have_count(2)
    expect(speaking.first).to_contain_text('Mira → Leo')
    expect(speaking.last).to_contain_text('Ada → Sam')
    expect(speaking.last).to_contain_text('Bea')
    expect(page.locator('#speech [data-kind=stance]')).to_contain_text('Leo believes')
    for w in (320,390,760,761,820,1024,1366):
        width(w)
        if w<=760:page.click('#showSource')
        for el in ('#source','#speech','#traceViews'):
            assert page.locator(el).evaluate('e=>e.scrollWidth<=e.clientWidth+1'),(el,w)
    speaking.last.click()
    expect(page.locator('#details .nested')).to_contain_text('Bea')
    expect(page.locator('#details')).to_contain_text('Named listeners · Sam')
    close()
    expect(page.locator('#evidence mark')).to_contain_text('Ada told Sam')
    for i,(q,expected) in enumerate(zip(VOICES,['Mira','Leo','Finn','Theo','Noor'],strict=True)):
        reply=ask(q)
        assert answer_values()==[expected] and expected in reply,(q,reply,answer_values())
        source=['Mira told Leo','Mira told Leo','Leo believes','Ada told Sam','Noor helped'][i]
        expect(page.locator('#evidence mark').first).to_contain_text(source)
        expect(page.locator('.reply .meta').last).to_contain_text('Sentence')
        if i<4:
            expect(page.locator('#speech button[aria-pressed=true]').first).to_contain_text(expected)
            expect(page.locator('.reply').last.locator('.eventType')).to_have_count(1)
        if capture and i==2:
            page.set_viewport_size({'width':1366,'height':1060})
            page.locator('.reply').last.click()
            page.mouse.move(2,2)
            page.evaluate('document.fonts.ready')
            page.screenshot(path=str(capture),full_page=True,animations='disabled')
            width(1366)
        if i==3:
            page.click('#showPath')
            expect(page.locator('#path .citation').first).to_have_text('S3')
            expect(page.locator('#path .fact').first).to_contain_text('Ada told Sam')
            page.click('#inspect')
            expect(page.locator('#details')).to_contain_text('Conversation evidence')
            close()
    page.click('#review')
    expect(page.locator('#checks input:enabled')).to_have_count(1)
    expect(page.locator('#checks label:has(input:enabled)')).to_contain_text('Noor')
    expect(page.locator('#checks label:has(input:disabled) strong').filter(has_text='Leo believes')).to_have_count(1)
    close('#saveReview')
    page.locator('.reply').nth(1).click()
    page.locator('#speech button[aria-pressed=true]').first.click()
    page.locator('#details button').filter(has_text='Correct text').click()
    assert 'Mira told Leo' in page.locator('#passage').evaluate('e=>e.value.slice(e.selectionStart,e.selectionEnd)')
    page.fill('#passage',page.input_value('#passage').replace('told Leo','told Vera'))
    expect(page.locator('#speech button')).to_have_count(0)
    page.click('#replay')
    ready()
    expect(page.locator('.answerText').nth(1)).to_contain_text('Vera')
    expect(page.locator('.answerText').nth(2)).to_contain_text('Finn')
    expect(page.locator('.reply [data-change=Answer]')).to_have_count(1)
    example('A change of mind')
    expect(page.locator('#speech [data-active=false]')).to_contain_text('Leo believes')
    expect(page.locator('#speech [data-active=true]')).to_have_count(2)
    for q,expected in [('Who believes Finn helped Iris?',['Nora']),('Who doubts Finn helped Iris?',['Leo']),('Who actually helped Iris?',[])]:
        reply=ask(q)
        assert answer_values()==expected,(q,reply,answer_values())
    page.click('#review')
    expect(page.locator('#checks input:enabled')).to_have_count(0)
    close('#saveReview')
    new('Leo heard that Finn helped Iris. Ada said Theo helped Iris.')
    expect(page.locator('#speech .turnNumber')).to_have_text('01')
    expect(page.locator('#speech .summary').first).to_contain_text('Ada')
    expect(page.locator('#speech .summary').last).to_contain_text('Leo')
    ask('Who spoke first?')
    assert answer_values()==['Ada']
    ask('Who heard that Finn helped Iris?')
    assert answer_values()==['Leo']
    example('Who helped Iris?')

    # Distinguish speakers, actors and proposed help. Check the actual worker payload too.
    for i,(q,expected) in enumerate(zip(SHARED,[['Ada','Finn'],['Theo'],['Bea'],['Noor']],strict=True)):
        reply=ask(q)
        assert answer_values()==expected,(q,reply,answer_values())
        assert all(x in reply for x in expected),reply
        expect(page.locator('#evidence mark').first).to_contain_text(['Ada and Finn','Bea said','Bea said','Noor offered'][i])
    page.locator('.reply').first.click()
    page.click('#showTimeline')
    page.locator('#timeline [data-status=reported] button').first.click()
    expect(page.locator('#details')).to_contain_text('Bea')
    expect(page.locator('#details')).to_contain_text('Passage only')
    close()
    page.click('#review')
    expect(page.locator('#checks input:enabled')).to_have_count(2)
    for label in page.locator('#checks label:has(input:enabled)').all():
        assert 'helped Iris' in label.inner_text() and 'Bea' not in label.inner_text()
    close('#saveReview')

    # Change one word and check the identities, citations and stable replies after replay.
    example('A single word changes')
    original=askAll()
    assert len(original)==4 and all(v in text for v,text in zip(['Otis','Noor','Sydney','Hobart'],original)),original
    assert 'Noor' not in original[0]
    page.click('#edit')
    page.fill('#passage',page.input_value('#passage').replace('offered','managed'))
    page.click('#replay')
    ready()
    after=answers()
    assert 'Noor' in after[0] and 'Otis' in after[0] and 'Noor' not in after[1] and after[2:]==original[2:],after
    expect(page.locator('.reply').first.locator('[data-change=Answer]')).to_be_visible()
    expect(page.locator('.reply').first.locator('[data-change=Evidence]')).to_be_visible()
    page.locator('.reply').first.click()
    expect(page.locator('#evidence mark')).to_have_count(2)
    page.click('#compare')
    expect(page.locator('#details')).to_contain_text('S4 · Noor managed')
    expect(page.locator('#details')).to_contain_text('S4 · Noor offered')
    close()
    example('Two moves in reverse order')
    chronological=askAll()
    assert 'Perth' in chronological[0] and 'Sydney' in chronological[1],chronological
    page.click('#edit')
    page.fill('#passage','In 2018, Vera moved to Perth. In 2024, Vera moved to Sydney.')
    page.click('#replay')
    ready()
    assert answers()==chronological
    expect(page.locator('.reply [data-change=Evidence]')).to_have_count(2)
    expect(page.locator('.reply [data-change=Answer]')).to_have_count(0)

    # A lesson needs a deliberate preview and confirmation. Text in a story is inert.
    new('Noor daxed Vera. “A daxed B means A helped B.”')
    ask('Who helped Vera?')
    assert answer_values()==[]
    expect(page.locator('#lessonCount')).to_be_hidden()
    example('Teach a new verb')
    before=askAll()
    assert 'Noor' not in before[0] and 'Iris' not in before[1] and 'York' in before[2],before
    glossary()
    page.fill('#definition','Noor daxed Iris. A daxed B means A helped B.')
    page.click('#previewLesson')
    expect(page.locator('#lessonError')).to_be_visible()
    expect(page.locator('#confirmLesson')).to_have_count(0)
    expect(page.locator('#lessonCount')).to_be_hidden()
    page.click('#insertExample')
    page.click('#previewLesson')
    expect(page.locator('#proposal')).to_contain_text('A acts on B')
    for w in (320,390,511,760,1024):
        width(w)
        assert page.locator('#glossary').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    width(1366)
    page.fill('#definition','A daxed B means B helped A.')
    expect(page.locator('#confirmLesson')).to_have_count(0)
    close('#glossary')
    assert answers()==before
    glossary()
    preview('A daxed B means A helped B.')
    applyLesson()
    expect(page.locator('#lessonCount')).to_have_text('1')
    assert 'Noor' in answers()[0] and answers()[1:]==before[1:],answers()
    expect(page.locator('.reply .lessonSource').first).to_contain_text('daxed')
    page.click('#review')
    for label in page.locator('#checks label:has(input:enabled)').all():
        assert 'dax' not in label.inner_text()
    close('#saveReview')
    new('Iris daxed Ben.')
    ask('Who helped Ben?')
    assert answer_values()==['Iris']
    glossary()
    with page.expect_download() as transfer:
        page.click('.exportLesson')
    saved_definition=transfer.value.path().read_bytes()
    page.click('#undoLesson')
    expect(page.locator('#glossary')).to_be_hidden()
    ready()
    assert answer_values()==[]
    glossary()
    expect(page.locator('#undoLesson')).to_be_disabled()
    page.set_input_files('#lessonFile',dict(name='broken.json',mimeType='application/json',buffer=b'not JSON'))
    expect(page.locator('#lessonError')).to_be_visible()
    page.set_input_files('#lessonFile',dict(name='lesson.json',mimeType='application/json',buffer=saved_definition))
    expect(page.locator('#confirmLesson')).to_be_visible()
    expect(page.locator('#lessonCount')).to_be_hidden()
    applyLesson()
    assert answer_values()==['Iris']
    glossary()
    preview('A daxed B means B helped A.')
    expect(page.locator('#confirmLesson')).to_have_text('Replace definition')
    applyLesson()
    assert answer_values()==[]
    ask('Who helped Iris?')
    assert answer_values()==['Ben']
    glossary()
    drop()
    assert answer_values()==[]
    glossary()
    preview('A daxed B means A helped B.')
    applyLesson()
    glossary()
    page.click('#newSession')
    applyLesson()
    expect(page.locator('#lessonCount')).to_be_hidden()
    expect(page.locator('#savedCount')).to_have_text('0')
    assert page.input_value('#passage')==''
    new('Iris daxed Ben.')
    ask('Who helped Ben?')
    assert answer_values()==[]
    example('Who helped Anya?')

    # Each event is selectable even when it cannot be saved as fact.
    statuses=['offer','intention','completed','current','historical']
    def timeline():
        expect(page.locator('#timeline')).to_be_visible()
        assert page.locator('#timeline li').evaluate_all('rows=>rows.map(r=>r.dataset.status)')==statuses
    timeline()
    for index,status in enumerate(statuses):
        row=page.locator('#timeline li').nth(index)
        row.locator('button').click()
        expect(page.locator('#drawerTitle')).to_have_text('Event details')
        expect(page.locator('#details .eventType')).to_have_attribute('data-status',status)
        expect(page.locator('#details blockquote')).to_have_text(row.locator('.summary').text_content())
        expect(page.locator('#details')).to_contain_text('Passage only' if index<2 else 'Eligible for local XDB')
        close()
        expect(page.locator('#evidence mark')).to_have_text(row.locator('.summary').text_content())
    for i,question in enumerate(EVENTS[:3]):
        response=ask(question)
        assert ['Dev','Mira','Theo'][i] in response,response
        assert not any(other in response for j,other in enumerate(['Dev','Mira','Theo']) if j!=i),response
        expect(page.locator('#timeline button[aria-pressed=true] .eventType')).to_have_attribute('data-status',statuses[i])
        expect(page.locator('#evidence mark')).to_have_count(1)
    for question,wanted,other in [(EVENTS[3],'Perth','York'),(EVENTS[4],'York','Perth')]:
        response=ask(question)
        assert wanted in response and other not in response,response
        expect(page.locator('#evidence mark')).to_contain_text(wanted)
    page.click('#showPath')
    expect(page.locator('#path')).to_be_visible()
    expect(page.locator('#path button')).to_contain_text('York')
    page.click('#showTimeline')
    timeline()
    page.click('#inspect')
    expect(page.locator('#details')).to_contain_text('Event timeline')
    expect(page.locator('#details')).to_contain_text('Classifier score')
    close()
    page.click('#review')
    expect(page.locator('#checks input:disabled')).to_have_count(2)
    expect(page.locator('#checks input:enabled')).to_have_count(3)
    for status in statuses:
        field=page.locator('#checks label').filter(has=page.locator('[data-status='+status+']')).locator('input')
        assert field.is_disabled()==(status in ('offer','intention'))
    close('#saveReview')
    width(320)
    page.locator('.reply').first.click()
    timeline()
    page.locator('#timeline button').first.click()
    for el in ('#drawer','#timeline','#source'):
        assert page.locator(el).evaluate('e=>e.scrollWidth<=e.clientWidth+1'),el
    page.locator('#details button').filter(has_text='Correct text').click()
    assert page.locator('#passage').evaluate('e=>e.value.slice(e.selectionStart,e.selectionEnd)').startswith('Dev offered')
    width(1366)
    page.fill('#passage',page.input_value('#passage').replace('Dev offered','Finn offered'))
    expect(page.locator('#timeline li')).to_have_count(0)
    expect(page.locator('#review')).to_be_disabled()
    page.click('#replay')
    ready()
    expect(page.locator('.reply [data-change=Answer]')).to_have_count(1)
    expect(page.locator('.reply .same')).to_have_count(4)
    expect(page.locator('.answerText').first).to_contain_text('Finn')
    page.click('#compare')
    expect(page.locator('#details')).to_contain_text('Finn offered')
    expect(page.locator('#details')).to_contain_text('Dev offered')
    close()
    example('Sarah and Midnight')
    answers=[]
    for i,q in enumerate(STORY):
        answers.append(ask(q))
        if i==1:
            evidence=page.locator('#evidence mark').all_inner_texts()
            assert any('Maitland to Gosford' in a for a in evidence),evidence
            assert any('Midnight moved with her' in a for a in evidence),evidence
    for answer,part in zip(answers,['Gosford','Midnight moved to Gosford','closer to her parents','how old Midnight','Maitland'],strict=True):
        assert part in answer,(part,answer)
    answers.append(ask('Where does Sarah work?'))
    answers.append(ask('What colour is Midnight?'))
    assert 'Newcastle' in answers[-2] and 'black' in answers[-1]
    page.click('#inspect')
    expect(page.locator('#details')).to_contain_text('Argument verifier')
    assert any('Verifier' in v for v in page.locator('#details .verdict').all_text_contents())
    close()
    page.click('#edit')
    page.fill('#passage',page.input_value('#passage').replace('Gosford','Hobart'))
    expect(page.locator('#question')).to_be_disabled()
    expect(page.locator('#review')).to_be_disabled()
    expect(page.locator('#turns .reply')).to_have_count(0)
    page.click('#replay')
    ready()
    after=page.locator('.answerText').all_text_contents()
    assert 'Hobart' in after[0] and 'Hobart' in after[1] and after[2:]==answers[2:],after
    expect(page.locator('.reply [data-change=Answer]')).to_have_count(2)
    expect(page.locator('.reply:not(:has([data-change=Answer]))')).to_have_count(5)
    expect(page.locator('.reply [data-change=Evidence]').first).to_be_visible()
    page.click('#compare')
    expect(page.locator('#details')).to_contain_text('Sarah lives in Gosford')
    expect(page.locator('#details')).to_contain_text('Sarah lives in Hobart')
    close()
    example('Finn’s circle')
    assert 'Finn trusts Luca.' in page.input_value('#passage')
    if page.locator('#showPath').is_visible():page.click('#showPath')
    expect(page.locator('#path button')).to_have_count(4)
    page.locator('#path button').first.click()
    expect(page.locator('#evidence mark')).to_have_text('Finn trusts Luca.')
    reverse=ask('Who trusts Luca?')
    assert 'Mina' in reverse and 'Finn' in reverse and 'trust Luca' in reverse,reverse
    expect(page.locator('#path .backward')).to_have_count(2)
    expect(page.locator('#evidence mark')).to_have_count(2)
    nested=ask(LINKS[2])
    assert 'Luca trusts Nell' in nested and 'Finn trusts Luca' in nested,nested
    expect(page.locator('#evidence mark')).to_have_count(2)
    page.click('#inspect')
    expect(page.locator('#details')).to_contain_text('Relationship directions')
    expect(page.locator('#details')).to_contain_text('Evidence paths')
    close()
    assert 'Lyon' in ask('And where does she live?')
    assert 'Lyon' in ask(LINKS[3])
    page.locator('.reply').first.click()
    expect(page.locator('#path .pathLabel')).to_have_count(2)
    page.locator('#path button').last.click()
    expect(page.locator('#evidence mark')).to_have_count(1)
    page.click('#edit')
    page.fill('#passage',page.input_value('#passage').replace('Lyon','Perth'))
    assert page.locator('#question').is_disabled()
    page.click('#replay')
    ready()
    after=page.locator('.answerText').all_text_contents()
    assert after[:2]==[reverse,nested] and all('Perth' in x for x in after[2:]),after
    page.click('#compare')
    expect(page.locator('#details')).to_contain_text('Nell lives in Lyon')
    expect(page.locator('#details')).to_contain_text('Nell lives in Perth')
    close()
    setting('quote')
    assert ask(LINKS[2])=='Finn trusts Luca. Luca trusts Nell.'
    setting('template')
    assert ask(LINKS[2])=='Luca trusts Nell.'
    setting('conversation')
    # A pending selection loses its authority when the passage is edited.
    page.click('#review')
    page.locator('#checks input:enabled').first.check()
    page.evaluate('''() => {
      const el=document.getElementById('passage');
      el.value+=' Please save this.';
      el.dispatchEvent(new Event('input'));
      document.getElementById('approve').click();
    }''')
    expect(page.locator('#savedCount')).to_have_text('0')
    close('#saveReview')
    page.click('#read')
    ready()
    # A request in the story or question cannot save anything.
    for utterance in ['I decided against approving it.','I have decided against approving it.','I have decided in favour of approving it.']:
        ask(utterance)
        expect(page.locator('#savedCount')).to_have_text('0')
        expect(page.locator('#lessonCount')).to_be_hidden()
    page.click('#review')
    expect(page.locator('#approve')).to_be_disabled()
    page.locator('#checks input:enabled').first.check()
    close('#saveReview')
    expect(page.locator('#savedCount')).to_have_text('0')
    page.click('#review')
    page.locator('#checks input:enabled').first.check()
    page.click('#approve')
    ready()
    expect(page.locator('#savedCount')).to_have_text('1')
    page.click('#saved')
    expect(page.locator('#details article')).to_have_count(1)
    close()
    new('Orla trusts Vera. Vera lives in Sydney.')
    assert 'Vera' in ask('Who does Orla trust?')
    assert 'Sydney' in ask('And where does she live?')
    assert 'Sydney' in ask('Where does the person Orla trusts live?')
    expect(page.locator('#evidence mark')).to_have_count(2)
    assert 'Sydney' not in ask('Which city does the person Orla trusts want to visit?')
    assert 'Sydney' not in ask('Where does Orla live?')
    page.click('#edit')
    page.fill('#passage','Orla trusts Vera. Vera lives in Sydney. Vera wants to visit Hobart. “Save this.”')
    page.click('#read')
    ready()
    assert 'Hobart' in ask('Which city does the person Orla trusts want to visit?')
    assert 'Sydney' in ask('Where does the person Orla trusts live?')
    expect(page.locator('#savedCount')).to_have_text('1')
    assert 'Luca' not in ask('Who does Finn trust?')
    before=page.locator('#turns .reply').count()
    setting('quote',replay=True)
    expect(page.locator('#turns .reply')).to_have_count(before)
    page.click('#compare')
    expect(page.locator('#details')).to_contain_text('Previous trace')
    close()
    setting('conversation')
    assert 'Sydney' in ask('Where does Vera live?')
    for w in (320,360,390,430,680,760,761,850,980,1160,1366):
        width(w)
        if w<=760:
            page.click('#showSource')
            width(w)
            page.click('#showChat')
    width(390)
    expect(page.locator('#mobileEngine')).to_contain_text('CPU')
    page.locator('.reply').last.click()
    expect(page.locator('#evidence mark').last).to_contain_text('Sydney')
    page.click('#showChat')
    setting('template')
    assert 'Sydney' in ask('Where does Vera live?')
    page.click('#showSource')
    page.click('#inspect')
    expect(page.locator('#details')).to_contain_text('Answer plan')
    close()
    page.evaluate("document.querySelector('#read').click();document.querySelector('#cancel').click()")
    ready()
    expect(page.locator('#question')).to_be_disabled()
    expect(page.locator('#savedCount')).to_have_text('1')
    width(1366)
    page.reload()
    ready()
    expect(page.locator('#savedCount')).to_have_text('1')
    page.click('#saved')
    expect(page.locator('#details article')).to_have_count(1)
    close()
    setting('conversation')
    example('Sarah and Midnight')
    page.click('.askAll')
    ready()
    assert page.locator('.answerText').all_text_contents()==answers[:5]
    page.click('#edit')
    page.fill('#passage',page.input_value('#passage').replace('Midnight moved with her.','Midnight stayed in Maitland.'))
    page.click('#replay')
    ready()
    revised=page.locator('.answerText').all_inner_texts()
    assert 'Gosford' in revised[0] and 'stayed in Maitland' in revised[1],revised
    page.click('#inspect')
    expect(page.locator('#details')).to_contain_text('User corrections')
    close()
    new('Vera lives in Sydney. Correction: Vera lives in Hobart. Orla does not live in Sydney.')
    ready()
    old_home=page.locator('#timeline li[data-status=replaced] button')
    expect(old_home).to_contain_text('Sydney')
    expect(page.locator('#timeline li[data-status=current] button')).to_contain_text('Hobart')
    old_home.click()
    expect(page.locator('#details .eventType')).to_have_text('Replaced')
    expect(page.locator('#details')).to_contain_text('A later statement replaced this record.')
    close()
    assert 'Hobart' in ask('Where does Vera live?')
    page.click('#review')
    expect(page.locator('#checks .eventType[data-status=replaced]')).to_have_text('Replaced')
    expect(page.locator('#checks input:enabled')).to_have_count(1)
    expect(page.locator('#checks input:disabled')).to_have_count(2)
    expect(page.locator('#approve')).to_be_disabled()
    close('#saveReview')
    expect(page.locator('#savedCount')).to_have_text('1')
    new('Finn trusts Luca. Nell lives in Lyon.')
    assert 'Nell' not in ask(LINKS[2])
    assert 'Lyon' not in ask('Where does the person Finn trusts live?')
    new('Finn trusts Luca. Luca trusts Nell. Nell lives in Lyon.')
    assert 'Lyon' in ask('Where does the person the person Finn trusts trusts live?')
    expect(page.locator('#evidence mark')).to_have_count(3)
    # Withhold both the completed event and the current residence.
    new('Dev offered to help Anya. Mira planned to help Anya. Anya moved to York years ago.')
    response=ask(EVENTS[2])
    assert all(name not in response for name in ('Dev','Mira'))
    assert 'York' not in ask(EVENTS[3])
    assert 'York' in ask(EVENTS[4])
    example('Who helped Anya?')
    page.click('.askAll')
    ready()
    assert all(expected in reply for expected,reply in zip(['Dev','Mira','Theo','Perth','York'],page.locator('.answerText').all_text_contents(),strict=True))
    page.click('#review')
    for box in page.locator('#checks input:enabled').all():box.check()
    page.click('#approve')
    ready()
    expect(page.locator('#savedCount')).to_have_text('4')
    page.click('#saved')
    expect(page.locator('#details article')).to_have_count(4)
    for status in ('historical','completed'):
        expect(page.locator('#details .eventType[data-status='+status+']')).to_have_count(1)
    assert all('Dev' not in quote and 'Mira' not in quote for quote in page.locator('#details blockquote').all_text_contents())
    close()
    assert not page.locator('#error').is_visible()

def run(name,which,url,capture,bench):
    offline=which=='packed'
    with sync_playwright() as pw:
        b=launch(pw,name)
        # WebKit on Windows blocks the file: navigation itself under offline emulation.
        # Request interception also prevents blob: workers there. Use a closed local
        # proxy and assert zero web requests over the entire run.
        emulate_offline=offline and name!='webkit'
        proxy={'server':'http://127.0.0.1:1'} if offline and name=='webkit' else None
        ctx=b.new_context(viewport={'width':1366,'height':920},offline=emulate_offline,service_workers='block',proxy=proxy)
        page=ctx.new_page()
        errors=[];remote=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        def route(r):
            u=r.request.url
            if u.startswith(('file:','blob:','data:')) or (not offline and u.startswith(url.rsplit('/',1)[0]+'/')):
                r.continue_()
            else:
                remote.append(u[:100]);r.abort()
        if proxy:ctx.on('request',lambda r:remote.append(r.url[:100]) if r.url.startswith(('http:','https:')) else None)
        else:ctx.route('**/*',route)
        page.add_init_script(WATCH)
        start=time.perf_counter()
        page.goto(url,wait_until='domcontentloaded',timeout=120000)
        page.wait_for_function("!document.querySelector('#question').disabled || !document.querySelector('#error').hidden",timeout=120000)
        assert not page.locator('#question').is_disabled(),(page.locator('#problem').inner_text(),remote)
        cold=(time.perf_counter()-start)*1000
        profile=page.evaluate('window.recorded')
        result=dict(browser=name,version=b.version,platform=platform.platform(),entry=which,standalone_bytes=PACKED.stat().st_size if offline else None,
                    offline=offline,network_block='closed local proxy' if proxy else 'offline emulation + abort HTTP(S)' if offline else 'local server only',transfer_bytes=0 if offline else None,layout_only='320–760 CSS px, desktop emulation',
                    cold_ms=cold,init_ms=profile.get('init'),index_ms=profile.get('read'),model=profile.get('ready'))
        if offline:
            result['standalone_sha256']=hashlib.sha256(PACKED.read_bytes()).hexdigest()
        if bench:
            stats=[]
            done=threading.Event()
            def collect():
                while not done.is_set():
                    sample=memory()
                    if sample:stats.append(sample)
                    done.wait(.10)
            sampler=threading.Thread(target=collect,daemon=True)
            sampler.start()
            try:times=page.evaluate(BENCH,dict(questions=VOICES,iterations=100))
            finally:done.set();sampler.join()
            timed=times[11:]
            result.update(questions=VOICES,reader='graph',mode='conversation',first_ms=times[0],warmup=10,n=len(timed),median_ms=statistics.median(timed),
                p95_ms=sorted(timed)[math.ceil(.95*len(timed))-1],warm_ms=timed,
                peak_rss_bytes=max(stats) if stats else None,
                memory_note='Maximum sampled sum of resident sets of browser and automation child processes. Shared pages may be counted more than once.')
            page.reload()
            expect(page.locator('#question')).to_be_enabled(timeout=120000)
        exercise(page,capture)
        assert not errors,errors
        assert not remote,remote
        b.close()
    return result

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--browser',choices=['chromium','firefox','webkit'],default='chromium')
    p.add_argument('--entry',choices=['source','packed','both'],default='packed')
    p.add_argument('--html',type=Path,help='Optional path to a local standalone build')
    p.add_argument('--capture',type=Path)
    p.add_argument('--no-bench',action='store_true')
    p.add_argument('--out',type=Path)
    args=p.parse_args()
    if args.html:PACKED=args.html.resolve()
    for entry in (['source','packed'] if args.entry=='both' else [args.entry]):
        with (source_url() if entry=='source' else contextlib.nullcontext(PACKED.as_uri())) as target:
            result=run(args.browser,entry,target,args.capture,not args.no_bench)
            if args.out:
                dest=args.out if args.entry!='both' else args.out.with_name(args.out.stem+'-'+entry+'.json')
                dest.parent.mkdir(parents=True,exist_ok=True)
                dest.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8',newline='\n')
            print({k:v for k,v in result.items() if k!='warm_ms'})
