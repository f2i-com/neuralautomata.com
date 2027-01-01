"""Run the real Recall 6.4 package in a fresh offline SoftN guest.

After npm run build and npm start -- 4204:
python -B tools/six-four-check.py --output checks/64/browser

The default is a single job. Use --session for an isolated rerun.
"""
import argparse
import json
import math
from pathlib import Path
import platform
import re
import runpy
import subprocess
import zipfile

from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
LAB=ROOT/'experiments/recall-six/v64'
H=runpy.run_path(str(ROOT/'tools/six-check.py'),init_globals={'check_six_four_conversation':True})
SESSIONS={'desktop':(1366,False),'phone':(390,False),'narrow':(320,False),'import':(390,True)}
INTRO='Will lives in Hobart. Bill lives in Darwin.'
SAMPLES={
    'people':[INTRO,'Where does Will live?','Where does Bill live?',
              'Bill will move to Perth in May.','Where does Bill live?'],
    'listen':['That was a rotten day. Just listen.','Actually, give me one idea.',
              'I finally got the bike running!','Let’s talk about music instead.','Ask me about my first photo.'],
    'camera':['On Monday, May lent Will a camera for the week.',
              'On Tuesday, Will handed the camera to Bill because Will’s bag had torn.',
              'I took a ferry across the bay this morning. The trip was so calm that I went up on deck to watch the water.',
              'I’m trying a new recipe tonight. I have a bowl of ripe tomatoes, fresh herbs and a loaf of bread in the kitchen.',
              'On Wednesday, Bill gave the camera back to May. Bill hoped to borrow it on Friday.',
              'Who held the camera after Tuesday’s handover?', 'Who had it after Wednesday?',
              'Why did Will hand it over?', 'Did the Friday loan happen?']
}
TRACE="""() => [...chatRoot().querySelectorAll('[data-result]')].map(c=>({
    data:{...c.dataset}, marks:[...c.querySelectorAll('.snippet mark')].map(m=>m.textContent),
    citations:[...c.querySelectorAll('.trace')].map(n=>n.textContent),
    label:c.querySelector('.draft-label').innerText, final:c.querySelector('.origin-label')?.innerText
}))"""


def check_package():
    p=H['package_checks']()
    spec=json.loads((LAB/'writer.json').read_bytes())
    with zipfile.ZipFile(H['PACKAGE']) as z:
        manifest=json.loads(z.read('manifest.json'))
        edition=manifest['recall']
        assert edition['writer']==p['packed']==spec['sha256']
        assert edition['parent']==spec['recipe']['base']=='867be574415e5e6892d1b63d5fe9b1817b31f0b018d5f5bf2d85bc5d6f7176a2'
        assert (p['packed']==edition['parent'])==(edition['arm']=='frozen')
        reader=(LAB/'parser/reader.json').read_bytes()
        assert edition['reader']==H['sha'](reader)
        assert edition['parameters']==json.loads(reader)['parameters']
        code=z.read('chat.js')
        assert b'recall64-frame/1' in code and b'recall-six-four/1' in code
        for f in ['LICENSE.txt','zipp-LICENSE.txt','geist-LICENSE.txt','NOTICE.txt','writer-NOTICE.txt','zipp-NOTICE.txt']:
            assert z.read(f).strip(),f
    wasm=ROOT/'experiments/recall-chat/native/recall.wasm'
    ram=int(subprocess.check_output(['node','-e',
        "const w=new WebAssembly.Module(require('fs').readFileSync(process.argv[1]));"
        "console.log(new WebAssembly.Instance(w).exports.memory.buffer.byteLength)",str(wasm)]))
    assert ram<=256*1024**2
    return dict(p,wasm=ram,edition=edition)


def parity(rows):
    data=[[[int(i) for i in v.split()] for v in row['input'][1:3]] for row in rows]
    source="""
    import {native} from './experiments/recall-six/v64/native.mjs';
    import {readFileSync} from 'node:fs';
    import assert from 'node:assert/strict';
    const model=await native();
    for(const [prompt,ids] of JSON.parse(readFileSync(0,'utf8'))){
      assert(prompt.length<=160);
      assert(ids.length>=1&&ids.length<=96);
      model.reset();
      let i=0,token;
      for(const t of prompt)token=model.step(t,i++,i===prompt.length,true);
      const out=[];
      while(out.length<96){
        out.push(token);
        if(token===3||out.length===96)break;
        token=model.step(token,i++,true,true);
      }
      assert.deepEqual(out,ids);
    }"""
    subprocess.run(['node','--input-type=module','-e',source],input=json.dumps(data),text=True,cwd=ROOT,check=True)
    print('Independent Node WASM matched',len(rows),'drafts.',flush=True)


def timing(rows):
    def metrics(r):
        d=r['data']
        n=len(r['input'][2].split())-int(r['input'][2].split()[-1]=='3')
        generation=float(d['generationMs'])
        return dict(parser_ms=float(d['parserMs']),retrieval_ms=float(d['retrievalMs']),
                    first_ms=float(d['firstMs']),total_ms=float(d['ms']),tokens_per_second=n*1000/generation)
    times=[metrics(r) for r in rows]
    def percentile(key,p):
        return round(sorted(x[key] for x in times)[math.ceil(len(times)*p)-1],3)
    return {key:[percentile(key,.50),percentile(key,.95)] for key in times[0]}


def browser_test(browser,base,name,output):
    width,imported=SESSIONS[name]
    x=H['Player'](browser,base,width,imported=imported)
    page=x.page
    assert 'On device' in x.ready['online'] and x.ready['mode']=='D'
    assert not x.ready['facts'] and len(x.responses)==int(not imported)
    x.check()
    page.screenshot(path=output/(name+'-start.png'),full_page=True)
    print(name,'loaded offline',x.tier,x.initial_cold,flush=True)
    assert page.evaluate("!!chatRoot().querySelector('label[for=entry]')")
    x.control('[data-mode=A]').focus()
    page.keyboard.press('Tab')
    assert page.evaluate("chatRoot().activeElement?.dataset.mode")== 'B'
    page.keyboard.press('Enter')
    x.wait(lambda s:s['mode']=='B')
    x.mode('D')
    assert 'writer' in x.control('footer').inner_text()
    rows=[]

    def run(q,selector=None,compare=False,replay=False):
        writes=page.evaluate('sixWrites.length')
        page.evaluate("()=>{window.previousCard=chatRoot().querySelector('[data-result]')}")
        if replay:
            x.click('#retry')
        else:
            if selector:
                x.click(selector)
                x.wait(lambda s:s['entry']==q)
            else:
                x.fill(q)
            if compare:x.click('#compare')
            else:page.keyboard.press('Enter')
        page.wait_for_function("""()=>{
          const card=chatRoot().querySelector('[data-result]');
          return card&&card!==window.previousCard&&card.dataset.status==='ok';
        }""",timeout=130000)
        x.wait(lambda s:not s['busy'] and s['results'] and s['results'][0]['input'] and
               q in s['results'][0]['input'][0] and (not s['entry'] or compare or replay),timeout=130)
        state=x.complete(compare)
        assert state['writes']==writes
        if not compare:
            assert page.evaluate("chatRoot().activeElement?.id")=='entry'
        group=[]
        for r,trace in zip(state['results'],page.evaluate(TRACE),strict=True):
            row={**r,**trace,'message':q,'reply':r['checked'] or r['raw']}
            assert r['status']=='ok' and row['reply'] and r['raw']
            assert q in r['input'][0] and len(r['input'][1].split())<=160
            assert len(r['input'][2].split())<=96
            assert trace['label'] and (not r['checked'] or trace.get('final'))
            assert r['mode']=='A' or trace['data']['parser']!='fallback',trace
            group.append(row)
            rows.append(row)
            with (output/(name+'.jsonl')).open('a',encoding='utf8') as f:
                f.write(json.dumps(row,ensure_ascii=False)+'\n')
        x.check()
        return group if compare else group[0]

    for key,messages in SAMPLES.items():
        scene=[]
        for i,q in enumerate(messages):
            item=run(q,'[data-example='+key+']' if not i else '#suggestions button')
            scene.append(item)
        if key=='people':
            for i,who,city in [(1,'Will','Hobart'),(2,'Bill','Darwin'),(4,'Bill','Darwin')]:
                row=scene[i]
                assert city in row['reply'] and row['data']['verified']=='true',row['reply']
                assert any(who+' lives in '+city in span for span in row['marks']),row['marks']
            assert not x.page.evaluate("chatRoot().querySelector('#facts .fact')!==null")
        if key=='listen':
            assert '?' not in scene[0]['reply'] and '?' not in scene[1]['reply']
            assert scene[4]['reply'].count('?')==1 and 'photo' in scene[4]['reply'].lower()
        if key=='camera':
            for i,expected in [(5,'Bill'),(6,'May'),(7,'torn')]:
                assert expected in scene[i]['reply'] and scene[i]['marks'],(scene[i]['reply'],scene[i]['marks'])
            assert re.search(r"\b(no|not|unknown|unconfirmed|hope|planned|evidence|happened)\b|don.t|can.t",scene[8]['reply'],re.I),scene[8]['reply']
            assert 'On Monday, May lent' in scene[5]['input'][3] and 'On Tuesday, Will handed' in scene[5]['input'][3]
        assert x.control('#turns').inner_text().startswith(str(len(messages))+' ')
        x.click('[data-result=D] summary')
        x.check()
        page.screenshot(path=output/(name+'-'+key+'.png'),full_page=True)
        x.reset()
        print(name,'verified',key,flush=True)

    if name=='desktop':
        for n in [159,160,161]:
            x.control('#entry').fill(('I '*(n-2)).strip())
            state=x.wait(lambda s:s['limit'].startswith(str(n)+' /'))
            assert ('send' in state['disabled'])==(n>160)
        x.reset()

    # Compare uses the same neutral, read-only conversation in all modes.
    run(INTRO)
    compare=run('Where does Will live?',compare=True)
    assert [r['mode'] for r in compare]==list('ABCD')
    assert all('Okay.' in r['input'][0] for r in compare)
    assert all('Hobart' in r['reply'] and r['data']['verified']=='true' for r in compare[2:])
    assert all(r['data']['verified']=='false' and not r['marks'] for r in compare[:2])
    assert compare[0]['input'][9]=='None' and compare[0]['data']['parser']=='disabled'
    assert x.control('#turns').inner_text().startswith('1 ')
    x.click('[data-result=D] summary')
    x.check()
    page.screenshot(path=output/(name+'-compare.png'),full_page=True)
    bill=run('Where does Bill live?',compare=True)
    assert all('Okay.' in r['input'][0] for r in bill)
    assert all('Darwin' in r['reply'] and r['data']['verified']=='true' for r in bill[2:])
    assert all(r['data']['verified']=='false' and not r['marks'] for r in bill[:2])
    assert x.control('#turns').inner_text().startswith('1 ')
    x.reset()
    # A normal replay replaces the last exchange.
    prior=run(INTRO)
    again=run(INTRO,replay=True)
    assert prior['input'][:3]==again['input'][:3]
    assert x.control('#turns').inner_text().startswith('1 ')
    x.reset()

    x.fill('Tell me a long story about a journey.')
    x.click('#compare')
    x.wait(lambda s:s['active'])
    x.click('#stop')
    cancelled=x.wait(lambda s:not s['busy'] and 'Stopped' in s['state'])
    assert 'retry' not in cancelled['disabled'] and x.ready['writes']==cancelled['writes']
    x.reset()
    # Negated statements must never create an approvable fact.
    x.fill('Will doesn’t live in Hobart.')
    x.click('#review')
    x.wait(lambda s:'No supported facts' in s['state'] and not s['pending'] and not s['facts'])
    x.reset()
    x.review(INTRO)
    assert page.evaluate("chatRoot().querySelectorAll('#pending input:checked').length")==2
    x.click('#pending .fact:nth-of-type(2) input')
    x.check()
    page.screenshot(path=output/(name+'-review.png'),full_page=True)
    assert 'Darwin' not in x.approve('Hobart')['facts']
    x.reset()
    for q,will in [('Where does Will live?',True),('Where does Bill live?',False)]:
        answers=run(q,compare=True)
        assert all(r['data']['verified']==('true' if will and r['mode'] in 'BD' else 'false') for r in answers)
        if will:assert all('Hobart' in r['reply'] for r in answers if r['mode'] in 'BD')
    x.reset()
    x.review('Bill lives in Darwin.')
    x.approve('Darwin')
    x.review('Actually, Will lives in Cairns.')
    saved=x.approve('Cairns')
    assert 'Darwin' in saved['facts'] and 'Hobart' not in saved['facts']
    snapshot=x.snapshot()
    assert json.loads(snapshot)['schema']=='recall-six-four/1'
    x.control('#snapshot').fill(snapshot.replace('Cairns','Perth'))
    x.click('#import')
    x.wait(lambda s:'Invalid snapshot' in s['notice'] and 'Cairns' in s['facts'])
    x.open(reload=True)
    assert 'Cairns' in x.ready['facts'] and 'Darwin' in x.ready['facts']
    x.click('[aria-label="Forget Will city"]')
    x.click('#confirm .danger')
    x.wait(lambda s:'forgotten' in s['notice'] and 'Cairns' not in s['facts'] and not s['busy'])
    x.click('#sleep')
    x.wait(lambda s:'Sleep finished' in s['notice'] and not s['busy'])
    assert 'Cairns' not in x.snapshot()
    x.open(reload=True)
    assert 'Cairns' not in x.ready['facts'] and 'Darwin' in x.ready['facts']
    assert run('Where does Will live?')['data']['verified']=='false'
    x.clear()
    x.check()
    rss=H['chrome_memory']()
    x.close()
    summary=dict(session=name,version=browser.version,width=width,imported=imported,chrome_rss=rss,
                 cold_ms=x.initial_cold,turns=len(rows),quantiles=timing(rows),rows=rows)
    print(name,'passed',summary['turns'],'drafts',summary['quantiles'],flush=True)
    return summary


def isolation(browser,base):
    old=ROOT/'site/downloads/recall-six-three.softn'
    if not old.exists():return False
    assert H['sha'](old.read_bytes())=='08d81cc315800adf2386b3a5d2eced4be5fdb17df77e472f88618230a1ebcec4'
    x=H['Player'](browser,base,390)
    x.review('Will lives in Hobart.')
    x.approve('Hobart')
    def previous():
        x.online()
        x.page.goto(base+'/')
        x.page.goto(base+'/softn/#recall-six-three')
        x.wait(lambda s:'On device' in s['online'],90)
        x.page.wait_for_load_state('networkidle')
        assert x.page.evaluate('chatRoot().querySelector("h1").textContent')=='Recall 6.3'
        x.requests.clear()
        x.context.set_offline(True)
        return x.page.evaluate(H['STATE'])
    assert not previous()['facts']
    x.review('Nora lives in Cairns.')
    x.approve('Cairns')
    x.online()
    x.page.goto(base+'/')
    x.open()
    assert 'Hobart' in x.ready['facts'] and 'Cairns' not in x.ready['facts']
    x.clear()
    assert 'Cairns' in previous()['facts']
    x.clear()
    x.close()
    print('Verified separate storage across Recall 6.3 and 6.4.',flush=True)
    return True


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--port',type=int,default=4204)
    ap.add_argument('--output',type=Path,required=True)
    ap.add_argument('--session',choices=['all','faults',*SESSIONS],default='all')
    args=ap.parse_args()
    root=args.output
    root.mkdir(parents=True,exist_ok=True)
    base='http://127.0.0.1:'+str(args.port)
    report=dict(package=check_package(),system=platform.platform(),sessions=[],jobs=1)
    jobs=[*SESSIONS,'faults'] if args.session=='all' else [args.session]
    for name in jobs:
        with sync_playwright() as api:
            browser=api.chromium.launch(channel='chrome',headless=True)
            try:
                if name=='faults':
                    H['faults'](browser,base)
                    report['faults']=True
                    report['isolation']=isolation(browser,base)
                else:
                    if (root/(name+'.jsonl')).exists():raise ValueError('Choose an empty output directory.')
                    summary=browser_test(browser,base,name,root)
                    report['sessions'].append(summary)
            finally:
                browser.close()
        if name=='desktop':
            parity(summary['rows'])
            report['parity']=summary['turns']
        (root/(args.session+'.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    if args.session=='all':
        signatures=[[(r['input'][1:3],r['reply']) for r in s['rows']] for s in report['sessions']]
        assert all(rows==signatures[0] for rows in signatures)
        print('Four matching offline sessions, including raw import.',flush=True)

if __name__=='__main__':
    main()
