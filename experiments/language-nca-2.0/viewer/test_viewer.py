"""Offline acceptance, desktop worker timing and responsive layout tests for Language NCA 2.0."""
import argparse, contextlib, functools, http.server, json, math, os, platform, statistics, threading, time
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

HERE=Path(__file__).resolve().parent
PACKED=HERE/'Language NCA 2.0.html'
STORY=['Where does Sarah live now?', 'What about her cat?', 'Why did Sarah move?',
       'How old is Midnight?', 'Where did Sarah live before?']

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
      const r=await call('ask',{question:questions[i%questions.length],reader:'graph',mode:'template',ticks:4});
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
        expect(page.locator('#status')).to_have_text('Ready',timeout=120000)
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
    ready()
    expect(page.locator('#savedCount')).to_have_text('0')
    replies=[]
    for i,q in enumerate(STORY):
        replies.append(ask(q))
        if i==1:
            expect(page.locator('#evidence mark')).to_have_count(3)
            if capture:page.screenshot(path=str(capture),full_page=True)
    for text,part in zip(replies,['Gosford','Midnight moved to Gosford','closer to her parents','how old Midnight','Maitland'],strict=True):
        assert part in text,(part,text)
    page.locator('.reply').first.click()
    expect(page.locator('#evidence mark')).to_contain_text('moved from Maitland to Gosford')
    page.click('#inspect')
    expect(page.locator('#details')).to_contain_text('Answer plan')
    close()
    page.click('#edit')
    page.fill('#passage',page.input_value('#passage').replace('Gosford','Hobart'))
    assert page.locator('#question').is_disabled()
    page.click('#replay')
    ready()
    after=page.locator('.answerText').all_text_contents()
    assert 'Hobart' in after[0] and 'Hobart' in after[1] and after[2:]==replies[2:],after
    page.click('#compare')
    expect(page.locator('#details')).to_contain_text('Sarah lives in Gosford')
    expect(page.locator('#details')).to_contain_text('Sarah lives in Hobart')
    close()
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
    page.click('#clear')
    ready()
    assert page.input_value('#passage')==''
    page.fill('#passage','Orla trusts Vera. Vera lives in Sydney.')
    page.click('#read')
    ready()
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
    for w in (320,360,390,430,680,760,761,850,980,1160,1366):
        width(w)
        if w<=760:
            page.click('#showSource')
            width(w)
            page.click('#showChat')
    width(390)
    page.locator('.reply').last.click()
    expect(page.locator('#evidence mark').last).to_contain_text('Sydney')
    page.click('#showChat')
    page.click('#settings')
    page.select_option('#reader','grid')
    page.select_option('#ticks','2')
    page.locator('#config .exit').last.click()
    ask('Where does Vera live?')
    page.click('#showSource')
    page.click('#inspect')
    expect(page.locator('#details')).to_contain_text('Grid')
    close()
    # Cancel a fresh operation synchronously before any worker messages arrive.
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
    # Firefox can restore the previous reader selection after reloading.
    page.click('#settings')
    page.select_option('#reader','graph')
    page.select_option('#mode','template')
    page.locator('#config .exit').last.click()
    # Removing the only supporting sentence must revoke the cat's inferred move.
    assert 'Gosford' in ask(STORY[0])
    assert 'Gosford' in ask(STORY[1])
    assert 'Midnight' in ask('How old is she?')
    expect(page.locator('#turns .candidate')).to_have_count(2)
    page.locator('#turns .candidate').filter(has_text='Midnight').click()
    expect(page.locator('.answerText').last).to_contain_text('how old Midnight')
    page.click('#edit')
    page.fill('#passage',page.input_value('#passage').replace('Midnight moved with her.',''))
    page.click('#replay')
    ready()
    revised=page.locator('.answerText').all_inner_texts()
    assert 'Gosford' in revised[0] and 'Gosford' not in revised[1],revised
    page.locator('.reply').nth(1).click()
    expect(page.locator('#evidence mark')).to_have_count(0)
    page.click('#inspect')
    expect(page.locator('#details')).to_contain_text('User corrections')
    close()
    # The review must exclude corrected facts and negated statements.
    page.click('#edit')
    page.fill('#passage','Vera lives in Sydney. Correction: Vera lives in Hobart. Orla does not live in Sydney.')
    page.click('#read')
    ready()
    assert 'Hobart' in ask('Where does Vera live?')
    page.click('#review')
    expect(page.locator('#checks input:enabled')).to_have_count(1)
    expect(page.locator('#checks input:disabled')).to_have_count(2)
    expect(page.locator('#approve')).to_be_disabled()
    close('#saveReview')
    expect(page.locator('#savedCount')).to_have_text('1')
    # Preserve the raw decoder output in the inspector while displaying only what the evidence supports.
    page.click('#settings')
    page.select_option('#reader','graph')
    page.select_option('#mode','decoder')
    page.locator('#config .exit').last.click()
    page.click('#edit')
    page.fill('#passage','Sarah works at a bakery in Newcastle. She owns a black cat named Midnight. Last Tuesday, Sarah moved from Maitland to Gosford because she wanted to be closer to her parents. Midnight stayed in Maitland.')
    page.click('#read')
    ready()
    assert 'Gosford' in ask(STORY[0])
    assert ask(STORY[1])=='Midnight stayed in Maitland.'
    page.click('#inspect')
    expect(page.locator('#details')).to_contain_text('location_only')
    expect(page.locator('#details')).to_contain_text('Midnight lives in Maitland.')
    close()
    page.click('#edit')
    page.fill('#passage','Opal trusts Ethel. Ethel lives in Canberra. Ethel plans to visit Calgary.')
    page.click('#read')
    ready()
    assert 'verify the meaning' in ask('Which city does Ethel want to visit?')
    page.click('#inspect')
    expect(page.locator('#details')).to_contain_text('uncertain_relation')
    close()
    for reader,reply in [('plain','quote'),('passage','decoder'),('hybrid','template')]:
        page.click('#settings')
        page.select_option('#reader',reader)
        page.select_option('#mode',reply)
        page.locator('#config .exit').last.click()
        assert ask('Where does Ethel live?').strip()
    expect(page.locator('#savedCount')).to_have_text('1')

def run(name,which,url,capture,bench,weights=None):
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
            if weights and u==url.rsplit('/',1)[0]+'/model.bin':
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
            import hashlib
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
            result.update(first_ms=times[0],warmup=10,n=len(timed),median_ms=statistics.median(timed),
                p95_ms=sorted(timed)[math.ceil(.95*len(timed))-1],warm_ms=timed,
                peak_rss_bytes=max(stats) if stats else None,
                memory_note='Maximum sampled sum of resident sets of browser and automation child processes. Shared pages may be counted more than once.')
            if not weights:
                page.reload()
                expect(page.locator('#question')).to_be_enabled(timeout=120000)
        if not weights:exercise(page,capture)
        else:
            import hashlib
            result.update(weights=weights.name,weight_bytes=weights.stat().st_size,sha256=hashlib.sha256(weights.read_bytes()).hexdigest())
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
    p.add_argument('--sizes',nargs='+',help='Time source worker with each named size from runs/main/<size>-11/int8.bin')
    args=p.parse_args()
    if args.html:PACKED=args.html.resolve()
    if args.sizes:
        if args.no_bench:p.error('Size comparisons require timing')
        out=args.out or HERE.parent/'runs'/'sizes-browser.json'
        rows={}
        for size in args.sizes:
            weights=HERE.parent/'runs'/'main'/(size+'-11')/'int8.bin'
            with source_url() as url:rows[size]=run(args.browser,'source',url,None,True,weights)
            result=rows[size]
            print(size,{k:v for k,v in result.items() if k!='warm_ms'},flush=True)
            assert (size.upper() in result['model']['model'] and result['model']['precision']=='INT8'),result['model']
            out.write_text(json.dumps(rows,indent=2)+'\n',encoding='utf8')
        raise SystemExit(0)
    for entry in (['source','packed'] if args.entry=='both' else [args.entry]):
        with (source_url() if entry=='source' else contextlib.nullcontext(PACKED.as_uri())) as target:
            result=run(args.browser,entry,target,args.capture,not args.no_bench)
            dest=args.out or HERE.parent/'runs'/('browser-'+args.browser+('-source' if entry=='source' else '')+'.json')
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')
            print({k:v for k,v in result.items() if k!='warm_ms'})
