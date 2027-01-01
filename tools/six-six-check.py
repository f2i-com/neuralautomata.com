"""Check the Recall 6.6 SoftN archive, offline browser inference and storage.
Run npm run build and npm start -- 4206, then
python -B tools/six-six-check.py --output checks/66/browser
python -B tools/six-six-check.py --control --output checks/66/control
"""
import argparse
import importlib.util
import json
from pathlib import Path
import platform
import re
import subprocess
import zipfile

from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
LAB=ROOT/'experiments/recall-six/v65'
MODEL=LAB.parent/'v66'
SLUG='recall-six-six'

def load(name,**args):
    spec=importlib.util.spec_from_file_location(name,ROOT/'tools'/(name+'.py'))
    module=importlib.util.module_from_spec(spec)
    vars(module).update(args)
    spec.loader.exec_module(module)
    return module

# Reuse the browser probe and storage fault injections. No edit to 6.5 is needed.
H=vars(load('six-check',check_six_five_edition='ternary'))
H.update(VERSION=6,SLUG=SLUG,PACKAGE=ROOT/f'site/downloads/{SLUG}.softn',
         DECODER=MODEL/'recall.wasm',NAMESPACE='softn-v2:com.neuralautomata.'+SLUG+':')
five=load('six-five-check',H=H,MODEL=MODEL)
TRACE=five.TRACE
SESSIONS={'desktop':(1366,False),'phone':(390,False),'narrow':(320,False),'import':(320,True)}
SAMPLES={
    'goodbye':['Hey! How are you?','I finally made pasta from scratch!','Thanks for chatting. See you later!'],
    'home':['I live in Cairns.','Where do I live?'],
    'friend':five.SAMPLES['friend']
}

def check_package():
    spec=json.loads((MODEL/'writer.json').read_bytes())
    path=H['PACKAGE']
    limit=64*1024**2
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
        bins=['recall.bin']
        assert {n for n in z.namelist() if n.endswith(('.bin','.wasm'))}=={*bins,'recall.wasm'}
        assert not any(re.search(r'train|eval|\.jsonl|reference',n) for n in z.namelist())
        assert edition['parts']==[[name,z.getinfo(name).file_size] for name in bins]
        assert z.read('recall.wasm')==H['DECODER'].read_bytes()
        assert H['sha'](z.read('recall.wasm'))==edition['wasm']
        assert edition['writerParameters']==spec['parameters']
        assert edition['arm']==spec['selection']['arm'] and edition['steps']==spec['selection']['step']
        assert spec['parameters']==249073920 and edition['format']=='trit-128'
        assert edition['parts']==[['recall.bin',62546944]]
        p=dict(sha256=digest,bytes=path.stat().st_size,packed=H['sha'](b''.join(z.read(n) for n in bins)))
        assert edition['writer']==p['packed']==spec['sha256']
        assert edition['parent']==spec['recipe']['base']=='f13826c406ac662b47ce9be4aa4d98908aba33d788b62d2b758ad769800c840b'
        assert edition['wasm']==spec['wasm'] and edition['prefill']
        p['expanded']=sum(i.file_size for i in z.infolist())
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
    assert ram==edition['ram']<=256*1024**2
    return dict(p,wasm=ram,edition=edition)


def browser_test(browser,base,name,output,control=False):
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
        scene=[]
        for i,q in enumerate(messages):
            selector='[data-example='+key+']' if not i else '#suggestions button'
            item=run(q,None if control else selector)
            scene.append(item)
            if not control and (key,i) in [('home',0),('friend',1)]:
                # Regression from the initial 6.6 player. The raw model said
                # goodbye while acknowledging facts. Keep that failure visible.
                assert item['data']['action']=='acknowledge'
                assert item['raw']=='Thanks for chatting. Bye!',item
                assert item['checked'] and item['checked']!=item['raw'],item
                assert not re.search(r'\b(?:bye|goodbye|farewell|see you|take care)\b',item['reply'],re.I)
                assert item['label']=='Writer draft' and item['final'].startswith('Final reply')
                for field in ['.raw.edited','.checked','.repair']:
                    assert x.control('[data-result=D] '+field).is_visible(),field
                page.screenshot(path=output/(name+'-'+key+'-repair.png'),full_page=True)
        if key=='goodbye':
            assert scene[-1]['data']['action']=='close',scene[-1]
        if key=='home':
            assert scene[-1]['data']['verified']=='true' and 'Cairns' in scene[-1]['reply']
            assert scene[-1]['marks'] and not page.evaluate(H['STATE'])['facts']
        if key=='friend':
            assert scene[2]['data']['verified']=='true' and 'Hobart' in scene[2]['reply'],scene[2]
            assert len(scene[2]['marks'])>=2,scene[2]['marks']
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

    x.fill('Tell me a long story about a journey.')
    x.click('#compare')
    x.wait(lambda s:s['active'])
    x.click('#stop')
    cancelled=x.wait(lambda s:not s['busy'] and 'Stopped' in s['state'])
    assert 'retry' not in cancelled['disabled'] and x.ready['writes']==cancelled['writes']
    x.reset()

    if control:
        x.fill(SAMPLES['home'][0])
    else:
        x.click('[data-example=home]')
    x.click('#review')
    x.wait(lambda s:'Cairns' in s['pending'] and not s['facts'])
    x.approve('Cairns')
    query=SAMPLES['home'][1]
    if control:
        x.reset()
        x.fill(query)
    else:
        x.click('#guide button')
    x.wait(lambda s:s['entry']==query and not s['results'] and 'Cairns' in s['facts'])
    answers=run(query,compare=True)
    assert [r['mode'] for r in answers]==list('ABCD')
    assert all(r['data']['verified']==('true' if r['mode'] in 'BD' else 'false') for r in answers)
    assert all('Cairns' in r['reply'] for r in answers if r['mode'] in 'BD')
    assert all('Cairns' not in r['input'][0] for r in answers if r['mode'] in 'AC')
    x.click('[data-result=D] summary')
    x.check()
    page.screenshot(path=output/(name+'-compare.png'),full_page=True)
    assert json.loads(x.snapshot())['schema']=='recall-six-five/1'
    x.clear()
    x.check()
    rss=H['chrome_memory']()
    x.close()
    summary=dict(session=name,version=browser.version,width=width,imported=imported,chrome_rss=rss,
                 cold_ms=x.initial_cold,turns=len(rows),quantiles=five.timing(rows),rows=rows)
    print(name,'passed',summary['turns'],'drafts',summary['quantiles'],flush=True)
    return summary


def switchers(browser,base,root):
    """Follow the public links in both directions and re-open each workspace."""
    old='recall-six-five-ternary'
    path=ROOT/f'site/downloads/{old}.softn'
    if not path.exists():return []
    assert H['sha'](path.read_bytes())=='a6dc02fe244950bd222fcb3a8f24eb41edf15f5fbb54bfafb4fb5988c3294731'
    x=H['Player'](browser,base,320)
    p=x.page
    menu=p.locator('.writer-choices')
    traces=[]
    for slug in [SLUG,old,SLUG,old]:
        if traces:
            x.online()
            selector='.writer-choices' if slug==old else '.ternary-back'
            link=p.locator(selector+' a[href$="#'+slug+'"]')
            assert link.count()==1
            link.click()
            p.wait_for_selector('#guest[data-running="'+slug+'"]',timeout=90000)
            x.wait(lambda s:'On device' in s['online'],90)
            p.wait_for_load_state('networkidle')
            x.requests.clear()
            x.context.set_offline(True)
        assert p.url.endswith('#'+slug)
        assert menu.locator('a').count()==(3 if slug==old else 2)
        assert menu.locator('[aria-current]').get_attribute('href')=='#'+slug
        assert not p.evaluate(H['LAYOUT']) and not x.errors,x.errors
        facts=p.evaluate(H['STATE'])['facts']
        city,other=('Darwin','Perth') if slug==old else ('Perth','Darwin')
        if len(traces)<2:
            assert not facts
            x.review('Alex lives in '+city+'.')
            x.approve(city)
        else:
            assert city in facts and other not in facts
            x.clear()
        assert not x.requests and not x.errors
        traces.append({'app':slug,'factsOnLoad':facts})
    x.close()
    return traces


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--port',type=int,default=4206)
    ap.add_argument('--control',action='store_true',help='Run the same messages in the original 6.5 Ternary desktop app.')
    ap.add_argument('--output',type=Path,required=True)
    ap.add_argument('--session',choices=['all','switch','faults',*SESSIONS],default='all')
    args=ap.parse_args()
    root=args.output
    root.mkdir(parents=True,exist_ok=True)
    base='http://127.0.0.1:'+str(args.port)
    if args.control:
        args.session='desktop'
        H.update(vars(load('six-check',check_six_five_edition='ternary')))
        five.MODEL=LAB/'ternary'
    package=five.check_package() if args.control else check_package()
    report=dict(package=package,system=platform.platform(),sessions=[],jobs=1)
    jobs=[*SESSIONS,'faults','switch'] if args.session=='all' else [args.session]
    for name in jobs:
        with sync_playwright() as api:
            browser=api.chromium.launch(channel='chrome',headless=True)
            try:
                if name=='switch':
                    report['switch']=switchers(browser,base,root)
                    print('Passed version switcher and per-edition memory isolation.',flush=True)
                elif name=='faults':
                    H['faults'](browser,base)
                    report['faults']=True
                else:
                    if (root/(name+'.jsonl')).exists():raise ValueError('Choose an empty output directory.')
                    summary=browser_test(browser,base,name,root,args.control)
                    report['sessions'].append(summary)
            finally:
                browser.close()
        if name=='desktop':
            five.parity(summary['rows'])
            report['parity']=summary['turns']
        (root/(args.session+'.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    if args.session=='all':
        signatures=[[(r['input'][1:3],r['reply']) for r in s['rows']] for s in report['sessions']]
        assert all(rows==signatures[0] for rows in signatures)
        print(len(signatures),'matching offline sessions, including raw import.',flush=True)

if __name__=='__main__':
    main()
