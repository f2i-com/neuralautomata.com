"""Offline acceptance, desktop worker timing and responsive layout tests for Language NCA 2.2."""
import argparse, contextlib, functools, hashlib, http.server, json, math, os, platform, statistics, sys, threading, time
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

HERE=Path(__file__).resolve().parent
PACKED=HERE/'Language NCA 2.2.html'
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

def exercise(page,capture=None,mini=False):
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
    def setting(mode,reader=None,ticks=None,replay=False):
        page.click('#settings')
        if reader:page.select_option('#reader',reader)
        if ticks is not None:page.select_option('#ticks',str(ticks))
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
    expect(page.locator('#reader')).to_have_value('graph')
    expect(page.locator('#runtime')).to_contain_text('2.2')
    assert 'Sarah works at a bakery' in page.input_value('#passage')
    assert ('Mini' in page.locator('#runtime').inner_text())==mini
    page.click('#settings')
    assert page.locator('#reader').is_disabled()==mini
    assert page.locator('#decoderMode').evaluate('option=>option.disabled&&option.hidden')==mini
    if mini:expect(page.locator('#engine')).to_contain_text('JS CPU')
    else:
        page.select_option('#reader','grid')
        page.select_option('#ticks','8')
    page.keyboard.press('Escape')
    expect(page.locator('#reader')).to_have_value('graph')
    expect(page.locator('#ticks')).to_have_value('4')
    answers=[]
    for i,q in enumerate(STORY):
        answers.append(ask(q))
        if i==1:
            evidence=page.locator('#evidence mark').all_inner_texts()
            assert any('Maitland to Gosford' in a for a in evidence),evidence
            assert any('Midnight moved with her' in a for a in evidence),evidence
            if capture:
                page.mouse.move(2,2)
                page.screenshot(path=str(capture),full_page=True)
    for answer,part in zip(answers,['Gosford','Midnight moved to Gosford','closer to her parents','how old Midnight','Maitland'],strict=True):
        assert part in answer,(part,answer)
    answers.append(ask('Where does Sarah work?'))
    answers.append(ask('What colour is Midnight?'))
    assert 'Newcastle' in answers[-2] and 'black' in answers[-1]
    page.click('#inspect')
    expect(page.locator('#details')).to_contain_text('Argument verifier')
    assert any('Verifier' in v for v in page.locator('#details .verdict').all_text_contents())
    assert ('Base model predictions' in page.locator('#details').text_content())!=mini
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
    expect(page.locator('.reply .changed')).to_have_count(2)
    expect(page.locator('.reply .same')).to_have_count(5)
    page.click('#compare')
    expect(page.locator('#details')).to_contain_text('Sarah lives in Gosford')
    expect(page.locator('#details')).to_contain_text('Sarah lives in Hobart')
    close()
    example('Finn’s circle')
    assert 'Finn trusts Luca.' in page.input_value('#passage')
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
    ask('I have decided in favour of approving it.')
    expect(page.locator('#savedCount')).to_have_text('0')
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
    if not mini:
        # Replaying changes which reader answers the old questions, with empty initial state.
        before=page.locator('#turns .reply').count()
        setting('conversation','plain',replay=True)
        expect(page.locator('#turns .reply')).to_have_count(before)
        page.click('#compare')
        expect(page.locator('#details')).to_contain_text('Previous trace')
        close()
        setting('template','passage')
        expect(page.locator('#turns .reply')).to_have_count(0)
        ask('Where does Vera live?')
        for reader,steps in [('grid',0),('grid',1),('grid',2),('grid',4),('hybrid',8)]:
            setting('template',reader,steps)
            expect(page.locator('#turns .reply')).to_have_count(0)
            ask('Where does Vera live?')
            page.click('#inspect')
            expect(page.locator('#gridStage option')).to_have_count(steps+1)
            assert page.locator('.matrix button').count()>0
            if steps:
                page.select_option('#gridStage',str(steps-1))
                page.locator('.matrix button').last.click()
                expect(page.locator('.cellText')).to_contain_text('State norm')
            if reader=='hybrid':expect(page.locator('#details')).to_contain_text('Graph candidate')
            if steps==4:
                width(320)
                for el in ('#drawer','.cellPanel'):
                    assert page.locator(el).evaluate('e=>e.scrollWidth<=e.clientWidth+1')
                width(1366)
            close()
        setting('decoder','graph')
        ask('Where does Vera live?')
        page.click('#inspect')
        expect(page.locator('#details')).to_contain_text('Wording and validation')
        expect(page.locator('#details')).to_contain_text('draft')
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
    assert 'Hobart' in ask('Where does Vera live?')
    page.click('#review')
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
    assert not page.locator('#error').is_visible()

def run(name,which,url,capture,bench,mini=False,weights=None):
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
        substitutions=[]
        def route(r):
            u=r.request.url
            if weights and u==url.rsplit('/',1)[0]+'/model.bin':
                substitutions.append(u)
                r.fulfill(path=weights,content_type='application/octet-stream')
                return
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
            try:times=page.evaluate(BENCH,dict(questions=STORY,iterations=100))
            finally:done.set();sampler.join()
            timed=times[11:]
            result.update(questions=STORY,reader='graph',mode='conversation',first_ms=times[0],warmup=10,n=len(timed),median_ms=statistics.median(timed),
                p95_ms=sorted(timed)[math.ceil(.95*len(timed))-1],warm_ms=timed,
                peak_rss_bytes=max(stats) if stats else None,
                memory_note='Maximum sampled sum of resident sets of browser and automation child processes. Shared pages may be counted more than once.')
            if not weights:
                page.reload()
                expect(page.locator('#question')).to_be_enabled(timeout=120000)
        if weights:
            assert len(substitutions)==1,substitutions
            result.update(weights=weights.name,weight_bytes=weights.stat().st_size,sha256=hashlib.sha256(weights.read_bytes()).hexdigest())
        else:
            exercise(page,capture,mini)
        assert not errors,errors
        assert not remote,remote
        b.close()
    return result

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--browser',choices=['chromium','firefox','webkit'],default='chromium')
    p.add_argument('--entry',choices=['source','packed','both'],default='packed')
    p.add_argument('--html',type=Path,help='Optional path to a local standalone build')
    p.add_argument('--mini',action='store_true',help='Exercise the separate Mini package')
    p.add_argument('--sizes',nargs='+',choices=['5m','10m','25m','50m'],help='Compare 2.0 seed 11 INT8 exports in the 2.2 source worker')
    p.add_argument('--capture',type=Path)
    p.add_argument('--no-bench',action='store_true')
    p.add_argument('--out',type=Path)
    args=p.parse_args()
    if args.sizes:
        if args.no_bench or args.mini or args.html:p.error('Size comparisons require the full source timing path')
        sys.path.insert(0,str(HERE.parent))
        import pack
        dest=args.out or HERE.parent/'runs'/'sizes-browser.json'
        dest.parent.mkdir(parents=True,exist_ok=True)
        rows={}
        for size in args.sizes:
            parent=HERE.parent.parent/'language-nca-2.0'/'runs'/'main'/(size+'-11')
            weights=parent/'int8.bin'
            reference=json.loads((parent/'exports.json').read_text('utf8'))['int8']
            with source_url() as url:result=run(args.browser,'source',url,None,True,weights=weights)
            assert result['sha256']==reference['sha']
            assert size.upper() in result['model']['model'] and result['model']['precision']=='INT8'
            package=pack.assemble(weights)
            result.update(seed=11,package_bytes=len(package),package_sha256=hashlib.sha256(package).hexdigest(),
                note='2.2 source worker on localhost with the indicated base model. Packed HTML size was measured separately.')
            del package
            rows[size]=result
            dest.write_text(json.dumps(rows,indent=2)+'\n',encoding='utf8',newline='\n')
            print(size,{k:v for k,v in result.items() if k!='warm_ms'},flush=True)
        raise SystemExit(0)
    if args.mini:
        if args.entry!='packed':p.error('Mini is a standalone packed file')
        PACKED=HERE/'Language NCA 2.2 Mini.html'
    if args.html:PACKED=args.html.resolve()
    for entry in (['source','packed'] if args.entry=='both' else [args.entry]):
        with (source_url() if entry=='source' else contextlib.nullcontext(PACKED.as_uri())) as target:
            result=run(args.browser,entry,target,args.capture,not args.no_bench,args.mini)
            if args.out:
                dest=args.out if args.entry!='both' else args.out.with_name(args.out.stem+'-'+entry+'.json')
                dest.parent.mkdir(parents=True,exist_ok=True)
                dest.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8',newline='\n')
            print({k:v for k,v in result.items() if k!='warm_ms'})
