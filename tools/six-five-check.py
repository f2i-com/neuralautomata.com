"""Run the real Recall 6.5 package in a fresh offline SoftN guest.

After npm run build and npm start -- 4205:
python -B tools/six-five-check.py --output checks/65/browser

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
LAB=ROOT/'experiments/recall-six/v65'

SESSIONS={'desktop':(1366,False),'phone':(390,False),'narrow':(320,False),'import':(390,True)}
INTRO='Will lives in Hobart. Bill lives in Darwin.'
SAMPLES={
    'accents':['Noël lives in Hobart. Zoë lives in Darwin.','Where does Noël live?','And Zoë?'],
    'garden':['It’s been a rough day in the garden. Just listen.','Actually, give me one idea for gardening.','Ask me about my first photo.'],
    'friend':['Mira is friends with Leo. Leo lives in Perth.','Actually, Leo lives in Hobart.','Where does Mira’s friend live?'],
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
    spec=json.loads((MODEL/'writer.json').read_bytes())
    path=H['PACKAGE']
    large=H['FIVE']=='large'
    limit=(128 if large else 64)*1024**2
    digest=H['sha'](path.read_bytes())
    assert path.stat().st_size<=limit
    assert path.name+'?v='+digest[:16] in (ROOT/'site/softn/index.html').read_text(encoding='utf8')
    with zipfile.ZipFile(path) as z:
        manifest=json.loads(z.read('manifest.json'))
        assert manifest['engine']==2 and manifest['id']=='com.neuralautomata.'+H['SLUG']
        assert len(z.namelist())==len(set(z.namelist()))
        assert set(z.namelist())=={'permission.json','manifest.json',*sum(manifest['files'].values(),[])}
        assert sum(i.file_size for i in z.infolist())<=limit
        assert json.loads(z.read('permission.json'))=={'permissions':{}}
        edition=manifest['recall']
        bins=['part-a.bin','part-b.bin'] if large else ['recall.bin']
        assert {n for n in z.namelist() if n.endswith(('.bin','.wasm'))}=={*bins,'recall.wasm'}
        assert not any(re.search(r'train|eval|\.jsonl|reference',n) for n in z.namelist())
        assert edition['parts']==[[name,z.getinfo(name).file_size] for name in bins]
        assert z.read('recall.wasm')==H['DECODER'].read_bytes()
        assert H['sha'](z.read('recall.wasm'))==edition['wasm']
        assert edition['writerParameters']==spec['parameters']
        assert (spec['parameters']==49750400)==(H['FIVE']=='compact')
        p=dict(sha256=digest,bytes=path.stat().st_size,packed=H['sha'](b''.join(z.read(n) for n in bins)))
        assert edition['writer']==p['packed']==spec['sha256']
        assert edition['parent']==spec['recipe']['base']=='867be574415e5e6892d1b63d5fe9b1817b31f0b018d5f5bf2d85bc5d6f7176a2'
        assert (p['packed']==edition['parent'])==(edition['arm']=='frozen')
        reader=(LAB/'parser/reader.json').read_bytes()
        assert edition['reader']==H['sha'](reader)
        assert edition['parameters']==json.loads(reader)['parameters']
        code=z.read('chat.js')
        assert b'recall64-frame/1' in code and b'recall-six-five/1' in code
        for f in ['LICENSE.txt','zipp-LICENSE.txt','geist-LICENSE.txt','NOTICE.txt','writer-NOTICE.txt','zipp-NOTICE.txt']:
            assert z.read(f).strip(),f
    wasm=H['DECODER']
    ram=int(subprocess.check_output(['node','-e',
        "const w=new WebAssembly.Module(require('fs').readFileSync(process.argv[1]));"
        "console.log(new WebAssembly.Instance(w).exports.memory.buffer.byteLength)",str(wasm)]))
    assert ram<=256*1024**2
    return dict(p,wasm=ram,edition=edition)


def parity(rows):
    data=[[[int(i) for i in v.split()] for v in row['input'][1:3]] for row in rows]
    source="""
    import {native} from './experiments/recall-six/v65/native.mjs';
    import {readFileSync} from 'node:fs';
    import assert from 'node:assert/strict';
    const model=await native();
    for(const [prompt,ids] of JSON.parse(readFileSync(0,'utf8'))){
      assert(prompt.length<=160);
      assert(ids.length>=1&&ids.length<=96);
      model.reset();
      let i=0,token;
      if(model.prefill){token=model.prefill(prompt,true,true);i=prompt.length}
      else for(const t of prompt)token=model.step(t,i++,i===prompt.length,true);
      const out=[];
      while(out.length<96){
        out.push(token);
        if(token===3||out.length===96)break;
        token=model.step(token,i++,true,true);
      }
      assert.deepEqual(out,ids);
    }"""
    source=source.replace('v65/native.mjs',MODEL.relative_to(LAB.parent).as_posix()+'/native.mjs')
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


def browser_test(browser,base,name,output,guided=False):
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
    for q in ['Which city is home to me','Which city is home to me?','Noël doesn’t live in Hobart.']:
        x.fill(q)
        x.click('#review')
        x.wait(lambda s:'No supported facts' in s['state'] and not s['pending'] and not s['facts'])
        x.reset()
    print(name,'passed question and negation review guards',flush=True)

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
        if guided and key not in ('accents','garden','friend'):continue
        scene=[]
        for i,q in enumerate(messages):
            item=run(q,'[data-example='+key+']' if not i else '#suggestions button')
            scene.append(item)
        if key=='accents':
            for i,who,city in [(1,'Noël','Hobart'),(2,'Zoë','Darwin')]:
                assert city in scene[i]['reply'] and scene[i]['data']['verified']=='true'
                assert any(who+' lives in '+city in span for span in scene[i]['marks']),scene[i]
        if key=='garden':
            assert '?' not in scene[0]['reply']
            assert '?' not in scene[1]['reply'] and re.search('plant|soil|garden|seed|pot|herb',scene[1]['reply'],re.I),scene[1]['reply']
            assert scene[2]['reply'].count('?')==1 and 'photo' in scene[2]['reply'].lower()
        if key=='friend':
            assert scene[2]['data']['verified']=='true' and 'Hobart' in scene[2]['reply'],scene[2]
            assert len(scene[2]['marks'])>=2,scene[2]['marks']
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

    if guided:
        assert not x.ready['facts']
        x.review('Noël lives in Hobart.')
        x.approve('Hobart')
        snapshot=x.snapshot()
        assert json.loads(snapshot)['schema']=='recall-six-five/1'
        x.clear()
        x.check()
        rss=H['chrome_memory']()
        x.close()
        return dict(session=name,version=browser.version,width=width,imported=imported,chrome_rss=rss,
                    cold_ms=x.initial_cold,turns=len(rows),quantiles=timing(rows),rows=rows)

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
    assert json.loads(snapshot)['schema']=='recall-six-five/1'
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
    old=ROOT/'site/downloads/recall-six-four.softn'
    if not old.exists():return False
    assert H['sha'](old.read_bytes())=='c4c9831b8b5fa77cc5dea47167ef6edcd824324b7ee14bf7478b1047bd386b28'
    x=H['Player'](browser,base,390)
    x.review('Will lives in Hobart.')
    x.approve('Hobart')
    def previous():
        x.online()
        x.page.goto(base+'/')
        x.page.goto(base+'/softn/#recall-six-four')
        x.wait(lambda s:'On device' in s['online'],90)
        x.page.wait_for_load_state('networkidle')
        assert x.page.evaluate('chatRoot().querySelector("h1").textContent')=='Recall 6.4'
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
    print('Verified separate storage across Recall 6.4 and 6.5.',flush=True)
    return True


def switchers(browser,base,root):
    """Exercise separate memories and real links across the three apps."""
    editions=['compact','large','ternary']
    slugs=['recall-six-five','recall-six-five-large','recall-six-five-ternary']
    titles=['Recall 6.5','Recall 6.5 Q4','Recall 6.5 Ternary']
    cities=['Perth','Adelaide','Darwin']
    x=H['Player'](browser,base,320)
    p=x.page
    menu=p.locator('.writer-choices')
    traces=[]
    for i in [0,1,2,0,1,2]:
        if traces:
            x.online()
            menu.locator('a').nth(i).click()
            p.wait_for_selector('#guest[data-running="'+slugs[i]+'"]',timeout=90000)
            x.wait(lambda s:'On device' in s['online'],90)
            p.wait_for_load_state('networkidle')
            x.requests.clear()
            x.context.set_offline(True)
        assert p.url.endswith('#'+slugs[i])
        assert p.evaluate('chatRoot().querySelector("h1").textContent')==titles[i]
        assert menu.locator('a').count()==3
        assert menu.locator('[aria-current]').get_attribute('href')=='#'+slugs[i]
        assert not p.evaluate(H['LAYOUT']) and not x.errors,x.errors
        facts=p.evaluate(H['STATE'])['facts']
        if len(traces)<3:
            assert not facts
            p.screenshot(path=root/(editions[i]+'-320.png'),full_page=True)
            x.review('Alex lives in '+cities[i]+'.')
            x.approve(cities[i])
        else:
            assert cities[i] in facts
            assert not any(city in facts for city in cities if city!=cities[i])
            x.clear()
        assert not x.requests and not x.errors
        traces.append({'app':slugs[i],'factsOnLoad':facts})
    x.close()
    return traces


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--port',type=int,default=4205)
    ap.add_argument('--output',type=Path,required=True)
    ap.add_argument('--session',choices=['all','guided','switch','faults',*SESSIONS],default='all')
    ap.add_argument('--edition',choices=['compact','large','ternary'],default='compact')
    args=ap.parse_args()
    global H,MODEL
    H=runpy.run_path(str(ROOT/'tools/six-check.py'),init_globals={'check_six_five_edition':args.edition})
    MODEL=LAB if args.edition=='compact' else LAB/args.edition
    root=args.output
    root.mkdir(parents=True,exist_ok=True)
    base='http://127.0.0.1:'+str(args.port)
    report=dict(package=check_package(),system=platform.platform(),sessions=[],jobs=1)
    if args.session=='guided':
        SESSIONS['import']=(390 if args.edition=='large' else 320,True)
        jobs=['desktop','import','faults']
    else:
        jobs=[*SESSIONS,'faults'] if args.session=='all' else [args.session]
    for name in jobs:
        with sync_playwright() as api:
            browser=api.chromium.launch(channel='chrome',headless=True)
            try:
                if name=='switch':
                    assert args.edition=='compact'
                    report['switch']=switchers(browser,base,root)
                    print('Passed version switcher and per-edition memory isolation.',flush=True)
                elif name=='faults':
                    H['faults'](browser,base)
                    report['faults']=True
                    report['isolation']=isolation(browser,base)
                else:
                    if (root/(name+'.jsonl')).exists():raise ValueError('Choose an empty output directory.')
                    summary=browser_test(browser,base,name,root,guided=args.session=='guided')
                    report['sessions'].append(summary)
            finally:
                browser.close()
        if name=='desktop':
            parity(summary['rows'])
            report['parity']=summary['turns']
        (root/(args.session+'.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    if args.session in ('all','guided'):
        signatures=[[(r['input'][1:3],r['reply']) for r in s['rows']] for s in report['sessions']]
        assert all(rows==signatures[0] for rows in signatures)
        print(len(signatures),'matching offline sessions, including raw import.',flush=True)

if __name__=='__main__':
    main()
