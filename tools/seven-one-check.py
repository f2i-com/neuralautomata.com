"""Check the Recall 7.1 SoftN archive, offline browser inference and storage.
Run npm run build and npm start -- 4212, then
python -B tools/seven-one-check.py --output checks/71/browser
python -B tools/seven-one-check.py --control --output checks/71/control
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
MODEL=LAB.parent/'v71'
SLUG='recall-seven-one'

def load(name,**args):
    spec=importlib.util.spec_from_file_location(name,ROOT/'tools'/(name+'.py'))
    module=importlib.util.module_from_spec(spec)
    vars(module).update(args)
    spec.loader.exec_module(module)
    return module

# Reuse the released SoftN probe and fault injections without modifying older checks.
prior=load('seven-check')
H=prior.H
five=prior.five
TRACE=five.TRACE
SESSIONS={'desktop':(1366,False),'phone':(390,False),'narrow':(320,False),'import':(320,True)}
MOVE=prior.MOVE
SAMPLES={'glass':['Hey, can we chat?', 'I’ve started making stained glass.',
              'I’m calling my project Lantern.', 'Actually, I renamed it Aurora.',
              'By the way, the train was late.', 'What did I call my project?',
              'Let’s switch to canoeing.', 'Can you ask me about the first topic?', 'Thanks, bye!'],
 'kayak':['I’m learning kayaking.', 'Water keeps splashing into the boat.',
          'Can you give me a tip?', 'By the way, I went for a walk yesterday.',
          'Back to kayaking. What could I try?', 'Please forget that.', 'What was our first topic?'],
 'spell': ['Mia is friends with Élodie.',
           'Where does Mia’s friend live?',
           'Élodie lives in Gdańsk.',
           'Where does Mia’s friend live?']}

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
        assert spec['recipe']['trainData']['train']['tokens']==400000000
        assert edition['parent']==spec['recipe']['base']=='31ba0a125a9d12f6a804c665484a3bc9867c37c48470a372d8691327a789fba4'
        assert edition['wasm']==spec['wasm'] and edition['prefill']
        p['expanded']=sum(i.file_size for i in z.infolist())
        reader=(LAB/'parser/reader.json').read_bytes()
        assert edition['reader']==H['sha'](reader)
        assert edition['choicePolicy']==H['sha']((LAB.parent/'v69/policy.mjs').read_bytes()) and edition['choiceParameters']>0
        assert edition['gate']==H['sha']((MODEL/'gate-weights.mjs').read_bytes()) and edition['gateParameters']==121
        assert edition['parameters']==json.loads(reader)['parameters']
        code=z.read('chat.js')
        assert b'Recall-7.1-chat' in code and b'7.0 reader' in code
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
        x.click('[data-example=glass]')
        x.wait(lambda s:s['entry']==SAMPLES['glass'][0] and 'send' not in s['disabled'])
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
            x.click('.compare-'+paired)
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

    def pair(question,answer,kind,label):
        turns=x.control('#turns').inner_text()
        on,off=run(question,paired=kind)
        assert on['data']['trial']==off['data']['trial']==kind
        assert on['data']['enabled']=='on' and off['data']['enabled']=='off'
        summary='The drafts match.' if on['raw']==off['raw'] else 'The drafts differ.'
        assert x.control('#feed .note').inner_text().startswith(summary)
        assert on['input'][:3]==answer['input'][:3] and on['marks']==answer['marks']
        assert on['reply']==answer['reply']
        assert x.control('#turns').inner_text()==turns
        assert not page.evaluate(H['STATE'])['facts']
        if kind=='choice':
            assert on['data'].get('choice') and not off['data'].get('choice')
            if on['data']['changed']=='false':
                assert on['input'][:3]==off['input'][:3]
                assert 'Same cue' in x.control('#feed .note').inner_text()
        elif kind=='context':
            assert on['data'].get('thread')=='true' and not off['data'].get('thread')
            assert x.control('[data-enabled=on] h3').inner_text()=='7.1 reader'
            assert x.control('[data-enabled=off] h3').inner_text()=='7.0 reader'
            note=x.control('#feed .note').inner_text()
            assert 'Both use the 7.1 writer.' in note
            assert ('Same writer input.' if on['input'][0]==off['input'][0] else 'Writer inputs differ.') in note
            assert ('Same final reply.' if on['reply']==off['reply'] else 'Final replies differ.') in note
            if on['input'][1]==off['input'][1]:
                assert on['input'][2]==off['input'][2] and on['raw']==off['raw']
        elif kind=='copy':
            assert on['data'].get('bound') and not off['data'].get('bound')
            assert on['input'][:3]==off['input'][:3]
        page.screenshot(path=output/(name+'-'+label+'.png'),full_page=True)
        return on,off

    for key,messages in SAMPLES.items():
        scene=[]
        for i,q in enumerate(messages):
            selector='[data-example='+key+']' if not i else '#suggestions button'
            item=run(q,None if control else selector)
            scene.append(item)
            if not control and i<len(messages)-1:
                if key=='glass' and i==2:
                    x.click('#thread summary')
                    assert x.control('#thread [data-slot=project] span').inner_text()=='Lantern'
                    x.check()
                    x.click('#thread summary')
                if key=='glass' and i==4:
                    x.click('#thread summary')
                    assert x.control('#thread [data-slot=project] span').inner_text()=='Aurora'
                    assert x.control('#thread [data-slot=project] small').inner_text()=='Message 4'
                    assert 'interruption' in x.control('#thread-body').inner_text()
                    x.check()
                    page.screenshot(path=output/(name+'-state.png'),full_page=True)
                    x.click('#thread summary')
                if key=='glass' and i in (5,7):
                    x.click('[data-result=D] summary')
                    assert x.control('.prior-thread [data-slot=project] span').inner_text()=='Aurora'
                    x.check()
                    pair(q,item,'context','return-'+str(i+1))
                if key=='kayak' and i in (2,4):
                    assert x.control('#thread [data-slot=detail] span').text_content()==messages[1]
                    pair(q,item,'context','advice-'+str(i+1))
                if key=='kayak' and i==5:
                    assert 'Topic dropped' in x.control('#thread-title').inner_text()
                if key=='spell' and i==1:
                    pair(q,item,'copy','missing')
        turns=x.control('#turns').inner_text()
        assert turns.startswith(str(len(messages))+' ')
        answer=scene[-1]
        if not control:
            count=len(set(r['raw'] for r in scene))
            assert str(count)+' distinct draft' in turns
            earlier=[r['raw'] for r in scene[:-1] if r['raw']!=r['reply']]
            assert page.evaluate("()=>[...chatRoot().querySelectorAll('.prior-draft .raw')].map(n=>n.textContent)")==earlier
            if key=='glass':
                assert answer['data']['action']=='close'
            elif key=='kayak':
                assert page.evaluate("()=>!chatRoot().querySelector('#thread [data-slot=current]')")
                assert answer['data'].get('context')!='true'
            elif key=='spell':
                gap=scene[1]
                assert gap['data']['verified']=='false' and gap['data']['bound']=='missingCity'
                assert gap['reply']=='Where does Élodie live?'
                assert answer['data']['verified']=='true' and answer['data']['bound']=='city'
                assert answer['marks']==[messages[0],messages[2]]
                assert answer['reply']=='Élodie lives in Gdańsk.'
        x.click('[data-result=D] summary')
        x.check()
        page.screenshot(path=output/(name+'-'+key+'.png'),full_page=True)
        if not control:
            if key=='kayak':
                pair(messages[-1],answer,'context','forgotten')
            if key=='spell':
                assert page.evaluate("()=>[...chatRoot().querySelectorAll('.copy-detail mark')].map(n=>n.textContent)")==['Élodie','Gdańsk']
                pair(messages[-1],answer,'copy','spelling')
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

    # Approve the two revisions one at a time. The 7.1 guide enters the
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
    approved=json.loads(x.snapshot())
    assert approved['schema']=='recall-six-five/1'
    if not imported:
        x.open(reload=True)
        assert 'Wellington' in x.ready['facts'] and 'Adelaide' not in x.ready['facts']
    x.clear()
    x.check()
    rss=H['chrome_memory']()
    x.close()
    summary=dict(session=name,version=browser.version,width=width,imported=imported,chrome_rss=rss,
                 cold_ms=x.initial_cold,turns=len(rows),approved=approved,quantiles=five.timing([r for r in rows if not r['data'].get('trial')]),rows=rows)
    print(name,'passed',summary['turns'],'drafts',summary['quantiles'],flush=True)
    return summary


def privacy(browser,base,root):
    """A withdrawal masks earlier dialogue in every reader and saves only later exchanges."""
    x=H['Player'](browser,base,320)
    p=x.page
    request='Could you drop the project title from our chat, please?'
    question='What did I call my project?'
    def wait_for(selector,text):
        p.wait_for_function("args=>chatRoot().querySelector(args[0])?.textContent.includes(args[1])",arg=[selector,text])
    def send(q):
        x.fill(q)
        p.keyboard.press('Enter')
        state=x.wait(lambda s:not s['busy'] and not s['entry'] and s['results'] and s['results'][0]['input'],timeout=130)
        r=state['results'][0]
        assert r['status']=='ok'
        return dict(question=q,**r,**p.evaluate(TRACE)[0])
    def save():
        x.click('#keep-chat')
        x.click('#verify-chat .primary')
        wait_for('#chat-note','Saved on this device')
    def private(count):
        results=x.wait(lambda s:not s['busy'] and len(s['results'])==count and all(
            r['status']=='ok' and r['input'] for r in s['results']),timeout=210)['results']
        for r,trace in zip(results,p.evaluate(TRACE),strict=True):
            assert trace['data']['privateThrough']=='3'
            assert 'Lantern' not in str(r) and request not in str(r)
            assert not trace['marks'] and trace['data']['verified']=='false'
        assert p.evaluate("()=>[...chatRoot().querySelectorAll('[data-result]')].every(n=>!n.textContent.includes('Lantern'))")
        x.check()
        return results
    x.review('Mia lives in Hobart.')
    x.approve('Hobart')
    x.mode('D')
    x.click('[data-example=drop]')
    title=x.wait(lambda s:'Lantern' in s['entry'])['entry']
    send(title)
    x.click('#suggestions button')
    x.wait(lambda s:s['entry']==request and 'review' in s['disabled'])
    assert 'Lantern' in x.control('#thread-title').inner_text()
    # Put the name in an assistant reply too. Keep a saved control until explicitly replaced.
    answered=send(question)
    assert 'Lantern' in (answered['checked'] or answered['raw'])
    save()
    before=p.evaluate('sixWrites.length')
    boundary=send(request)
    assert boundary['data']['origin']=='Privacy request' and 'Please forget that.' in boundary['input'][0]
    private(1)
    assert x.control('#keep-chat').is_disabled() and x.control('#review').is_disabled()
    assert 'Nothing new to save' in x.control('#saved-chat-info').inner_text()
    assert 'Topic dropped' in x.control('#thread-title').inner_text()
    assert 'Lantern' not in x.control('#thread-body').text_content()
    x.click('[data-result] summary')
    assert 'approved fact' in x.control('.privacy-note').inner_text()
    p.screenshot(path=root/'privacy.png',full_page=True)
    x.fill(question)
    x.click('#compare')
    four=private(4)
    assert [r['mode'] for r in four]==list('ABCD')
    assert x.control('#keep-chat').is_disabled()
    follow=send(question)
    private(1)
    x.click('.compare-context')
    historical=private(2)
    assert before==p.evaluate('sixWrites.length')
    assert '2 exchanges' in x.control('#saved-chat-info').inner_text()
    assert 'Hobart' in p.evaluate(H['STATE'])['facts']
    x.click('#keep-chat')
    assert '1 exchange after message 3' in x.control('#verify-chat').inner_text()
    x.click('#verify-chat .primary')
    wait_for('#chat-note','Saved on this device')
    x.open(reload=True)
    assert 'Hobart' in x.ready['facts']
    wait_for('#saved-chat-info','1 exchange.')
    x.click('#resume-chat')
    wait_for('#turns','1 exchange')
    assert 'Lantern' not in x.control('#feed').text_content() and question in x.control('#feed').text_content()
    x.check()
    x.close()
    print('Passed withdrawal across A–D, both readers, saved transcript replacement and approved fact isolation.',flush=True)
    return dict(boundary=boundary,prior=answered,comparison=four,follow=follow,historical=historical)


def revisions(browser,base,root,imported=False):
    """An indirect change should trigger clarification until the user confirms it."""
    x=H['Player'](browser,base,320,imported=imported)
    p=x.page
    before=p.evaluate('sixWrites.length')
    reports=[]
    for key,mode,relation,change,old,new in [
        ('rename','D','project','We decided on Midnight instead.','Lantern','Midnight'),
        ('relocate','C','city','I was wrong about Ava. She moved to Paris last week.','Boston','Paris')
    ]:
        x.reset()
        x.mode(mode)
        turns=[]
        for i in range(5):
            x.click('[data-example='+key+']' if i==0 else '#suggestions button')
            q=x.wait(lambda s:s['entry'] and 'send' not in s['disabled'])['entry']
            if i==1:assert q==change
            p.keyboard.press('Enter')
            state=x.wait(lambda s:not s['entry'] and not s['busy'] and s['results'] and
                         s['results'][0]['input'] and q in s['results'][0]['input'][0],timeout=130)
            r=state['results'][0]
            assert r['status']=='ok' and r['mode']==mode and r['raw']
            view=p.evaluate(TRACE)[0]
            turns.append(dict(question=q,**r,**view))
            if i!=2:continue
            data=view['data']
            assert data['revisionTurn']=='1' and data['revisionRelation']==relation
            assert data['origin']=='Clarification' and data['verified']=='false' and not data.get('bound')
            assert not view['marks'] and not view['citations'] and r['checked'].endswith('?')
            assert old not in r['checked'] and new not in r['checked']
            assert 'Message 2' in x.control('.revision-warning').inner_text()
            if key=='rename':
                label=x.control('#thread-title').inner_text()
                assert old in label and 'guess' in label
            x.click('[data-result] summary')
            assert x.control('.revision-source').inner_text()==change
            x.check()
            p.screenshot(path=root/('review-'+key+'.png'),full_page=True)
            x.click('.compare-context')
            pair=x.wait(lambda s:not s['busy'] and len(s['results'])==2 and all(
                a['status']=='ok' and a['input'] for a in s['results']),timeout=210)['results']
            on,off=p.evaluate(TRACE)
            assert pair[0]['input'][:3]==r['input'][:3] and pair[0]['checked']==r['checked']
            assert on['data']['revisionTurn']=='1' and 'revisionTurn' not in off['data']
            if relation=='city':
                assert off['data']['verified']=='true' and old in (pair[1]['checked'] or pair[1]['raw'])
            x.check()
        assert turns[-1]['question']==turns[2]['question']
        assert view['data']['verified']=='true' and 'revisionTurn' not in view['data']
        assert new in (r['checked'] or r['raw']) and turns[3]['question'] in view['marks']
        assert before==p.evaluate('sixWrites.length') and not state['facts']
        reports.append(dict(case=key,turns=turns,comparison=pair))
    x.close()
    print('Passed title and city clarification, historical controls and explicit updates.',flush=True)
    return reports


def signal(browser,base,root,imported=False):
    """The same subject is explicit in one request and implicit in another."""
    x=H['Player'](browser,base,390,imported=imported)
    p=x.page
    decisions=[]
    for i in range(4):
        x.click('[data-example=signal]' if i==0 else '#suggestions button')
        q=x.wait(lambda s:s['entry'] and 'send' not in s['disabled'])['entry']
        p.keyboard.press('Enter')
        state=x.wait(lambda s:not s['entry'] and not s['busy'] and s['results'] and
                     s['results'][0]['input'] and q in s['results'][0]['input'][0],timeout=130)
        answer=state['results'][0]
        assert answer['status']=='ok' and answer['input'][2]
        if i not in (1,3):continue
        decision=p.evaluate(TRACE)[0]['data']
        assert decision['gateSource']=='learned'
        assert decision['gate']==('send' if i==3 else 'withhold')
        assert (float(decision['gateScore'])>=.5)==(i==3)
        assert ('Topic: kayaking' in answer['input'][0])==(i==3)
        x.click('.compare-context')
        rows=x.wait(lambda s:not s['busy'] and len(s['results'])==2 and all(
            r['status']=='ok' and r['input'] for r in s['results']),timeout=210)['results']
        assert rows[0]['input'][:3]==answer['input'][:3]
        x.click('[data-enabled=on] summary')
        x.check()
        p.screenshot(path=root/('signal-'+decision['gate']+'.png'),full_page=True)
        decisions.append(dict(question=q,decision=decision,comparison=rows))
    x.close()
    print('Passed learned reminder send and withhold decisions.',flush=True)
    return decisions


def distance(browser,base,root,imported=False):
    """The named project has fallen out of the writer's 12-exchange window."""
    x=H['Player'](browser,base,1366,imported=imported)
    p=x.page
    transcript=[]
    for i in range(14):
        x.click('[data-example=distance]' if i==0 else '#suggestions button')
        q=x.wait(lambda s:s['entry'] and 'send' not in s['disabled'])['entry']
        p.keyboard.press('Enter')
        state=x.wait(lambda s:not s['entry'] and not s['busy'] and s['results'] and
                     s['results'][0]['input'] and q in s['results'][0]['input'][0],timeout=130)
        answer=state['results'][0]
        assert answer['status']=='ok' and answer['input'][2]
        transcript.append(dict(question=q,reply=answer['checked'] or answer['raw']))
    assert transcript[0]['question']=='I’m calling my project Lantern.'
    assert transcript[-1]['question']=='What did I call my project?'
    x.click('.compare-context')
    rows=x.wait(lambda s:not s['busy'] and len(s['results'])==2 and all(
        r['status']=='ok' and r['input'] for r in s['results']),timeout=210)['results']
    on,off=rows
    assert on['input'][:3]==answer['input'][:3] and on['raw']==answer['raw']
    assert 'Project: Lantern' not in off['input'][0] and 'Project: Lantern' in on['input'][0]
    assert transcript[0]['question'] in on['input'][3]
    x.click('[data-enabled=on] summary')
    assert x.control('.prior-thread [data-slot=project] small').inner_text()=='Message 1'
    x.check()
    p.screenshot(path=root/'distance.png',full_page=True)
    x.close()
    print('Passed 14-turn project return and same-writer comparison.',flush=True)
    return dict(transcript=transcript,comparison=rows)


def saved_chat(browser,base,root,imported=False):
    """Only an explicit save can survive reopening. A saved chat cannot supply approved facts."""
    x=H['Player'](browser,base,320,imported=imported)
    p=x.page
    run='import' if imported else 'host'
    key='C' if imported else 'D'
    def wait_for(selector,text):
        p.wait_for_function("args=>chatRoot().querySelector(args[0])?.textContent.includes(args[1])",arg=[selector,text])
    def send(q):
        x.fill(q)
        p.keyboard.press('Enter')
        s=x.wait(lambda s:not s['entry'] and not s['busy'] and s['results'] and s['results'][0]['input'],timeout=120)
        assert s['results'][0]['status']=='ok'
        return s['results'][0]
    def save():
        x.click('#keep-chat')
        x.click('#verify-chat .primary')
        wait_for('#chat-note','Saved on this device')
    def reopen(count):
        x.open(reload=True)
        assert 'Hobart' in x.ready['facts'] and not x.ready['results'] and not x.control('#turns').inner_text()
        wait_for('#saved-chat-info',str(count)+' exchanges')
        assert x.control('#resume-chat').is_enabled()
        assert 'Aurora' not in x.snapshot()
        x.check()
    x.review('Mia lives in Hobart.')
    x.approve('Hobart')
    x.mode(key)
    before=p.evaluate('sixWrites.length')
    for q in SAMPLES['glass'][1:4]:send(q)
    assert before==p.evaluate('sixWrites.length') and 'Aurora' in x.control('#thread-title').inner_text()
    x.click('#keep-chat')
    x.click('#verify-chat button:last-child')
    assert before==p.evaluate('sixWrites.length') and not x.control('#resume-chat').is_visible()
    save()
    assert x.control('#resume-chat').is_disabled()
    x.check()
    reopen(3)
    x.fill('Keep my unsent words.')
    assert x.control('#resume-chat').is_disabled()
    x.reset()
    x.click('#resume-chat')
    wait_for('#turns','3 exchanges')
    assert 'resumed' in x.control('#turns').inner_text()
    assert x.control('[data-mode='+key+']').get_attribute('aria-pressed')=='true'
    assert x.control('#thread [data-slot=project] span').text_content()=='Aurora'
    assert x.control('#resume-chat').is_disabled()
    x.click('#thread summary')
    x.check()
    p.screenshot(path=root/(run+'-resumed.png'),full_page=True)
    result=send(SAMPLES['glass'][5])
    assert 'Hobart' in p.evaluate(H['STATE'])['facts'] and 'Aurora' not in x.snapshot()
    p.evaluate('window.refuseWrite=true')
    x.click('#keep-chat')
    x.click('#verify-chat .primary')
    wait_for('#chat-note','Storage failed')
    assert '4 exchanges' in x.control('#turns').inner_text()
    reopen(3)
    x.click('#resume-chat')
    wait_for('#turns','3 exchanges')
    send('Let’s switch to canoeing.')
    save()
    reopen(4)
    x.click('#forget-chat')
    x.click('#verify-chat button:last-child')
    assert x.control('#resume-chat').is_enabled()
    x.click('#forget-chat')
    x.click('#verify-chat .primary')
    wait_for('#chat-note','Saved chat deleted')
    x.open(reload=True)
    assert 'Hobart' in x.ready['facts'] and not x.control('#resume-chat').is_visible()
    send('I’m calling my project Aurora.')
    save()
    if not imported:
        # Corrupt just the saved chat in the isolated test profile. Fact
        # snapshots have their own checksum and must remain accessible.
        assert p.evaluate("""base=>new Promise((resolve,reject)=>{
          const req=indexedDB.open('softn-container');
          req.onerror=()=>reject(req.error);
          req.onsuccess=()=>{
            const tx=req.result.transaction('idb','readwrite');
            const read=tx.objectStore('idb').openCursor();
            let edited=false;
            read.onsuccess=()=>{
              const c=read.result;
              if(!c)return;
              if(c.key[0]===base&&String(c.value).includes('Aurora')){
                c.update(c.value.replaceAll('Aurora','Violet'));
                edited=true;
              }
              c.continue();
            };
            tx.oncomplete=()=>resolve(edited);
            tx.onabort=()=>reject(tx.error);
          };
        })""",H['NAMESPACE'])
        x.open(reload=True)
        wait_for('#saved-chat-info','damaged')
        assert x.control('#resume-chat').is_disabled()
        assert 'Hobart' in x.ready['facts'] and 'Hobart' in x.snapshot()
    x.clear()
    x.open(reload=True)
    assert not x.ready['facts'] and not x.control('#resume-chat').is_visible()
    x.check()
    x.close()
    print('Passed local chat save, resume, rollback, replace, delete and clear.',run,key,flush=True)
    return dict(run=run,mode=key,resumed=result)


def switchers(browser,base,root):
    """Follow the public links in both directions and re-open each workspace."""
    old='recall-seven'
    path=ROOT/f'site/downloads/{old}.softn'
    if not path.exists():return []
    assert H['sha'](path.read_bytes())=='d898c7bdaad52c143c69a1458831483ab8a61b61866fe1e7a370594ccd9c58ba'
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
        assert menu.locator('[aria-current]').inner_text()==('7.1 Ternary' if slug==SLUG else '7.0 Ternary')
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


def display_parity(summary):
    """Replay the original requests with the released review module after checking generated tokens."""
    source="""
    import {prepare,finish,workspace,protectedHistory} from './experiments/recall-six/v71/privacy.mjs';
    import * as previous from './experiments/recall-six/v70/review.mjs';
    import assert from 'node:assert/strict';
    import {readFileSync} from 'node:fs';
    const {rows,first,approved}=JSON.parse(readFileSync(0,'utf8'));
    const w=await workspace();
    let history=[];
    for (const row of rows){
      const paired=row.data.trial;
      const memory=row.message==='Where do I live?';
      if(!paired&&(first.includes(row.message)||memory))history=[];
      const input={history:paired?history.slice(0,-1):history.slice(),question:row.message,seed:0};
      if('BD'.includes(row.mode))input.snapshot=memory?approved:w.snapshot();
      const off=row.data.enabled==='off';
      const t=await prepare(input,row.mode,{choiceOff:off&&paired==='choice',spansOff:off&&paired==='copy',contextOff:off&&paired==='context'});
      assert.equal(t.prompt,row.input[0]);
      assert.equal(t.ids.join(' '),row.input[1]);
      const raw={text:row.raw,status:'ok',tokens:row.input[2].split(' ').map(Number),ms:0};
      const result=await finish(t,raw,input.snapshot);
      if(off&&paired==='context'){
        const old=await previous.prepare({...input,history:protectedHistory(input.history)},row.mode);
        const checked=await previous.finish(old,raw,input.snapshot);
        assert.deepEqual(old.ids,t.ids);
        assert.equal(checked.checked,result.checked);
        assert.equal(checked.verified,result.verified);
      }
      assert(!result.stale);
      assert.equal(result.raw.text,row.raw);
      assert.equal(result.checked&&result.checked!=='Unavailable'?result.checked:row.raw,row.reply);
      assert.equal(String(!!result.verified),row.data.verified);
      if(row.data.origin==='Perspective correction')assert.equal(result.origin,row.data.origin);
      if(!paired&&!memory)history.push([row.message,row.reply]);
    }"""
    payload=dict(rows=summary['rows'],first=[scene[0] for scene in SAMPLES.values()],approved=summary['approved'])
    subprocess.run(['node','--input-type=module','-e',source],input=json.dumps(payload),text=True,cwd=ROOT,check=True)
    print('Node player replay matched',len(summary['rows']),'inputs, final replies and verification states.',flush=True)


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--port',type=int,default=4212)
    ap.add_argument('--control',action='store_true',help='Run the same messages in the original 7.0 desktop app.')
    ap.add_argument('--output',type=Path,required=True)
    checks=['privacy','revisions','faults','switch','resume','resume-import','distance','signal']
    ap.add_argument('--session',choices=['all',*checks,*SESSIONS],default='all')
    args=ap.parse_args()
    root=args.output
    root.mkdir(parents=True,exist_ok=True)
    base='http://127.0.0.1:'+str(args.port)
    if args.control:
        args.session='desktop'
        H.update(VERSION=10,SLUG=prior.SLUG,PACKAGE=ROOT/f'site/downloads/{prior.SLUG}.softn',
                 DECODER=LAB.parent/'v66/recall.wasm',NAMESPACE='softn-v2:com.neuralautomata.'+prior.SLUG+':')
        five.MODEL=prior.MODEL
        package=prior.check_package()
    else:
        H.update(VERSION=11,SLUG=SLUG,PACKAGE=ROOT/f'site/downloads/{SLUG}.softn',
                 DECODER=LAB.parent/'v66/recall.wasm',NAMESPACE='softn-v2:com.neuralautomata.'+SLUG+':')
        five.MODEL=MODEL
        package=check_package()
    report=dict(package=package,system=platform.platform(),sessions=[],jobs=1)
    jobs=[*SESSIONS,*checks] if args.session=='all' else [args.session]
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
                elif name in ('resume','resume-import'):
                    report[name]=saved_chat(browser,base,root,imported=name=='resume-import')
                elif name=='distance':
                    report[name]=distance(browser,base,root)
                elif name=='signal':
                    report[name]=signal(browser,base,root)
                elif name=='privacy':
                    report[name]=privacy(browser,base,root)
                elif name=='revisions':
                    report[name]=revisions(browser,base,root)
                else:
                    if (root/(name+'.jsonl')).exists():raise ValueError('Choose an empty output directory.')
                    summary=browser_test(browser,base,name,root,args.control)
                    report['sessions'].append(summary)
            finally:
                browser.close()
        if name=='desktop':
            five.parity(summary['rows'])
            report['parity']=summary['turns']
            if not args.control:
                display_parity(summary)
                report['reviewParity']=summary['turns']
        (root/(args.session+'.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    if args.session=='all':
        signatures=[[(r['input'][1:3],r['reply']) for r in s['rows']] for s in report['sessions']]
        assert all(rows==signatures[0] for rows in signatures)
        print(len(signatures),'matching offline sessions, including raw import.',flush=True)

if __name__=='__main__':
    main()
