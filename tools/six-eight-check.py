"""Check the Recall 6.8 SoftN archive, offline browser inference and storage.
Run npm run build and npm start -- 4209, then
python -B tools/six-eight-check.py --output checks/68/browser
python -B tools/six-eight-check.py --control --output checks/68/control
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
MODEL=LAB.parent/'v68'
SLUG='recall-six-eight'

def load(name,**args):
    spec=importlib.util.spec_from_file_location(name,ROOT/'tools'/(name+'.py'))
    module=importlib.util.module_from_spec(spec)
    vars(module).update(args)
    spec.loader.exec_module(module)
    return module

# Reuse the released SoftN probe and fault injections without modifying older checks.
seven=load('six-seven-check')
H=seven.H
five=seven.five
TRACE=five.TRACE
SESSIONS={'desktop':(1366,False),'phone':(390,False),'narrow':(320,False),'import':(320,True)}
MOVE=seven.SAMPLES["move"]
SAMPLES={'bake': ['Hey! How’s it going?',
          'I’m trying a new bread recipe.',
          'I finally baked a loaf!',
          'It came out a little lopsided.',
          'Thanks. See you later!'],
 'hobby': ['I’ve been practising sailing lately.',
           'Yesterday I tried pottery.',
           'The train home was late. A few of us waited at the station and passed the time telling '
           'stories. We saw a beautiful double rainbow over the river just before the train arrived.',
           'What was the first hobby I mentioned?',
           'Ask me about the first hobby I mentioned.'],
 'names': ['Mira Stone is friends with Tomás. Mira Hart is friends with Nora.',
           'Where does Mira’s friend live?',
           'Where does Mira Stone’s friend live?',
           'Tomás lives in Zürich.',
           'Where does Mira Stone’s friend live?'],
 'tastes': ['I like jazz.',
            'Actually, I prefer folk music now.',
            'What did I like before?',
            'What do I like now?']}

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
        assert edition['writer']==p['packed']==spec['sha256']!=edition['parent']
        assert edition['arm']=='learned' and spec['recipe']['anneal'] is False
        assert spec['scales']['changed']>0
        assert edition['parent']==spec['recipe']['base']=='0835edce6fbb1dec743660e3883ba4dd47239b9cfdce5b1e4aa017e914f89dcd'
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

    if not control:
        # Leaving an edited example keeps the draft and never sends anything.
        x.click('[data-example=bake]')
        x.wait(lambda s:s['entry']==SAMPLES['bake'][0] and 'send' not in s['disabled'])
        x.fill('Hey there! How is it going?')
        x.click('#guide .exit')
        page.wait_for_function("()=>chatRoot().querySelector('#guide').hidden")
        x.wait(lambda s:s['entry']=='Hey there! How is it going?' and not s['results'])
        assert not x.control('#guide').is_visible()
        x.reset()

    def run(q,selector=None,compare=False,paired=False):
        writes=page.evaluate('sixWrites.length')
        page.evaluate("()=>{window.previousCard=chatRoot().querySelector('[data-result]')}")
        if paired:
            x.click('.compare-topic')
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
               q in s['results'][0]['input'][0] and (not s['entry'] or compare),timeout=130)
        state=x.wait(lambda s:not s['busy'] and len(s['results'])==2) if paired else x.complete(compare)
        assert state['writes']==writes
        if not compare and not paired:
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
        return group if compare or paired else group[0]

    def pair_lookup(question,answer,label):
        turns=x.control('#turns').inner_text()
        on,off=run(question,paired=True)
        assert on['data']['lookup']=='on' and off['data']['lookup']=='off'
        summary='The drafts match.' if on['raw']==off['raw'] else 'The drafts differ.'
        assert x.control('#feed .note').inner_text().startswith(summary)
        assert on['data']['topic']=='activity' and not off['data'].get('topic')
        assert on['input'][:3]==answer['input'][:3]
        assert on['marks']==answer['marks'] and on['reply']==answer['reply']
        assert x.control('#turns').inner_text()==turns
        assert not page.evaluate(H['STATE'])['facts']
        page.screenshot(path=output/(name+'-'+label+'.png'),full_page=True)
        return on,off

    for key,messages in SAMPLES.items():
        scene=[]
        for i,q in enumerate(messages):
            selector='[data-example='+key+']' if not i else '#suggestions button'
            item=run(q,None if control else selector)
            scene.append(item)
            if not control and key=='hobby' and i==3:
                # Before the first recall, the original hobby is outside recent text.
                on,off=pair_lookup(q,item,'first-lookup')
                assert 'sailing' in on['input'][0] and 'sailing' not in off['input'][0]
                assert messages[0] not in on['input'][0]
        turns=x.control('#turns').inner_text()
        assert turns.startswith(str(len(messages))+' ')
        answer=scene[-1]
        if not control:
            count=len(set(r['raw'] for r in scene))
            assert str(count)+' distinct draft' in turns
            earlier=[r['raw'] for r in scene[:-1] if r['raw']!=r['reply']]
            assert page.evaluate("()=>[...chatRoot().querySelectorAll('.prior-draft .raw')].map(n=>n.textContent)")==earlier
            if key=='bake':
                assert scene[0]['data']['action']=='acknowledge'
                assert answer['data']['action']=='close'
            elif key=='hobby':
                for r in scene[-2:]:
                    assert r['data']['topic']=='activity' and r['data']['sourceTurn']=='0'
                    assert r['data']['when']=='first' and r['marks']==[messages[0]]
                    assert 'sailing' in r['reply'].lower()
                assert answer['data']['ask']=='true' and answer['reply'].endswith('?')
            elif key=='names':
                assert all(n in scene[1]['reply'] for n in ['Mira Hart','Mira Stone'])
                gap=scene[2]
                assert gap['data']['verified']=='false' and gap['data']['subject']=='Tomás'
                assert gap['reply']=='Where does Tomás live?'
                assert answer['data']['verified']=='true' and answer['marks']==[messages[0].split('. ')[0]+'.',messages[3]]
                assert all(n in answer['reply'] for n in ['Tomás','Zürich'])
            elif key=='tastes':
                # The reviewed edition keeps this responsive draft instead of closing the chat.
                assert scene[1]['reply']==scene[1]['raw']=='What interests you about folk music?'
                for r,when,value,statement in zip(scene[-2:],['previous','current'],['jazz','folk music'],messages[:2],strict=True):
                    assert r['data']['when']==when and r['marks']==[statement] and value in r['reply'].lower()
        x.click('[data-result=D] summary')
        x.check()
        page.screenshot(path=output/(name+'-'+key+'.png'),full_page=True)
        if key=='hobby' and not control:
            # The checked answer is now visible in the preceding assistant message.
            on,off=pair_lookup(messages[-1],answer,'with-without')
            assert all('sailing' in row['input'][0] for row in [on,off])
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

    # Approve the two revisions one at a time. The 6.8 guide enters the
    # second draft only after the host has accepted revision one.
    if control:
        x.fill(MOVE[0])
    else:
        x.click('[data-example=move]')
    x.click('#review')
    x.wait(lambda s:'Adelaide' in s['pending'] and not s['facts'])
    x.approve('Adelaide')
    if control:
        x.fill(MOVE[1])
    x.wait(lambda s:s['entry']==MOVE[1] and not s['busy'])
    x.click('#review')
    x.wait(lambda s:'Correction' in s['pending'] and 'Wellington' in s['pending'] and 'Adelaide' in s['facts'])
    x.check()
    page.screenshot(path=output/(name+'-correction.png'),full_page=True)
    after=x.approve('Wellington')
    assert 'Adelaide' not in after['facts'] and 'r2' in after['facts']
    query=MOVE[2]
    if control:
        x.reset()
        x.fill(query)
    else:
        x.click('#guide button')
    x.wait(lambda s:s['entry']==query and not s['results'] and 'Wellington' in s['facts'])
    answers=run(query,compare=True)
    assert [r['mode'] for r in answers]==list('ABCD')
    assert all(r['data']['verified']==('true' if r['mode'] in 'BD' else 'false') for r in answers)
    assert all('Wellington' in r['reply'] for r in answers if r['mode'] in 'BD')
    assert all('Wellington' not in r['input'][0] for r in answers if r['mode'] in 'AC')
    assert all('Adelaide' not in r['input'][0] for r in answers)
    x.click('[data-result=D] summary')
    x.check()
    page.screenshot(path=output/(name+'-compare.png'),full_page=True)
    assert json.loads(x.snapshot())['schema']=='recall-six-five/1'
    if not imported:
        x.open(reload=True)
        assert 'Wellington' in x.ready['facts'] and 'Adelaide' not in x.ready['facts']
    x.clear()
    x.check()
    rss=H['chrome_memory']()
    x.close()
    summary=dict(session=name,version=browser.version,width=width,imported=imported,chrome_rss=rss,
                 cold_ms=x.initial_cold,turns=len(rows),quantiles=five.timing([r for r in rows if not r['data'].get('lookup')]),rows=rows)
    print(name,'passed',summary['turns'],'drafts',summary['quantiles'],flush=True)
    return summary


def switchers(browser,base,root):
    """Follow the public links in both directions and re-open each workspace."""
    old='recall-six-seven'
    path=ROOT/f'site/downloads/{old}.softn'
    if not path.exists():return []
    assert H['sha'](path.read_bytes())=='9017d7c04e5ea9470b579888e9a679fb0c41e5702e13f4c72bfed86ef9ccc2f8'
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
        assert menu.locator('a').count()==2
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
    ap.add_argument('--port',type=int,default=4209)
    ap.add_argument('--control',action='store_true',help='Run the same messages in the original 6.7 desktop app.')
    ap.add_argument('--output',type=Path,required=True)
    ap.add_argument('--session',choices=['all','switch','faults',*SESSIONS],default='all')
    args=ap.parse_args()
    root=args.output
    root.mkdir(parents=True,exist_ok=True)
    base='http://127.0.0.1:'+str(args.port)
    if args.control:
        args.session='desktop'
        H.update(VERSION=7,SLUG=seven.SLUG,PACKAGE=ROOT/f'site/downloads/{seven.SLUG}.softn',
                 DECODER=LAB.parent/'v66/recall.wasm',NAMESPACE='softn-v2:com.neuralautomata.'+seven.SLUG+':')
        five.MODEL=seven.MODEL
        package=seven.check_package()
    else:
        H.update(VERSION=8,SLUG=SLUG,PACKAGE=ROOT/f'site/downloads/{SLUG}.softn',
                 DECODER=LAB.parent/'v66/recall.wasm',NAMESPACE='softn-v2:com.neuralautomata.'+SLUG+':')
        five.MODEL=MODEL
        package=check_package()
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
