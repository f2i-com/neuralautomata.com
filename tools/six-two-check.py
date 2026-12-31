"""Recall 6.2 profile, conversation and offline checks using the real SoftN guest.

After npm run build and npm start -- 4198, from the site root use
python -B tools/six-two-check.py --base http://127.0.0.1:4198 --output ../recall62-work/player/final
"""
import json
import re
import runpy
import subprocess
from pathlib import Path


def check_six_two_conversation(player, session, output, *, thread_check=None):
    x, p = player, player.page
    rows = []

    def turn(message, selector=None, value=None, evidence=True):
        baseline=x.page.evaluate('sixWrites.length')
        if selector:
            x.click(selector)
            x.wait(lambda s:s['entry']==message)
        else:
            x.fill(message)
        p.keyboard.press('Enter')
        x.wait(lambda s:not s['entry'] and not s['busy'])
        state=x.complete()
        row=state['results'][0]
        rows.append(dict(message=message,**row))
        assert state['writes']==baseline and not state['pending']
        assert row['mode']=='D' and row['status']=='ok' and row['input'][2]
        regular=p.evaluate("""() => {
            const root=chatRoot(), card=root.querySelector('[data-result]');
            return {focus:root.activeElement?.id,
                copies:card.querySelectorAll(':scope > .checked,:scope > .raw').length};
        }""")
        assert regular['focus']=='entry' and regular['copies']==1, regular
        if value:
            assert row['checked'] and value.lower() in row['checked'].lower(),row
            assert row['path'] and value.lower() in row['path'].lower(),row
        elif not evidence:
            assert row['origin']=='Generated' and row['raw'].strip() and row['checked'] is None,row
        x.check()
        return row

    hello=turn('hey','[data-example=hello]',evidence=False)
    assert re.search(r'\b(hey|hi|hello|howdy|g.day)\b',hello['raw'],re.I),hello
    walk=turn('I went for a walk today',evidence=False)
    assert hello['raw'] in walk['input'][0]
    river=turn('along the river',evidence=False)
    assert walk['raw'] in river['input'][0]
    x.reset()
    if thread_check:
        thread_check(x, turn, session, output)
    else:
        turn('I’ve been taking photos on my walks.','[data-example=topics]')
        turn('Can we talk about music instead?', '#suggestions button')
    x.reset()
    profile='My name is Mia. I live in Perth. I like painting.'
    turn(profile,'[data-example=profile]')
    assert not x.page.evaluate('chatRoot().querySelector("#facts .fact")!==null')
    turn('What’s my name?','#suggestions button:first-child','Mia')
    x.reset()
    x.click('[data-example=profile]')
    x.wait(lambda s:s['entry']==profile)
    x.click('#review')
    pending=x.wait(lambda s:'painting' in s['pending'])
    assert 'Mia' in pending['pending'] and 'Perth' in pending['pending']
    assert not pending['facts'] and pending['writes']==x.ready['writes']
    assert p.evaluate("chatRoot().querySelectorAll('#pending input:checked').length")==3
    # The approval action must appear after all three choices, with no
    # selected item hidden below a sticky footer.
    assert p.evaluate("""() => {
        const panel=chatRoot().querySelector('#pending');
        return panel.querySelector('.approval').getBoundingClientRect().top >=
            panel.querySelector('.fact:last-of-type input, .fact:nth-last-child(2) input').getBoundingClientRect().bottom
            && panel.scrollHeight <= panel.clientHeight + 2;
    }""")
    x.check()
    if output:
        p.screenshot(path=output / (session+'-review.png'),full_page=True)
    saved=x.approve('painting')
    assert 'Mia' in saved['facts'] and 'Perth' in saved['facts']
    assert saved['writes']>pending['writes']
    turn('Where do I live?', '#suggestions button:nth-child(2)','Perth')
    x.reset()
    turn('What do I like?', value='painting')
    turn('What’s my name?', value='Mia')
    x.reset()
    turn('Nora lives in Cairns. Owen lives in Darwin.','[data-example=people]')
    turn('Where does Nora live?', '#suggestions button','Cairns')
    turn('What about Owen?', '#suggestions button','Darwin')
    turn('And me?',value='Perth')
    if output:
        p.screenshot(path=output / (session+'-conversation.png'),full_page=True)
    changed=x.review('Actually, I live in Hobart.')
    assert 'Perth' in changed['pending'] and 'Hobart' in changed['pending']
    assert 'Perth' not in x.approve('Hobart')['facts']
    x.open(reload=True)
    assert all(v in x.ready['facts'] for v in ('Hobart','Mia','painting'))
    answer=turn('Where do I live?',value='Hobart')
    assert 'Perth' not in answer['input'][0]
    x.clear()
    x.open(reload=True)
    assert not x.ready['facts']
    count=len(rows)
    if not thread_check and session=='preview-1366':
        # The homepage teaches this three-message example.
        turn('I live in Perth. Nora lives in Cairns.')
        turn('Where does Nora live?',value='Cairns')
        turn('What about me?',value='Perth')
        x.reset()
    if session=='preview-1366':
        # Recompute every draft using the public writer and WASM. This includes
        # all steps in the profile, reset and correction path above.
        source="""
          import assert from 'node:assert/strict';
          import {native} from './experiments/recall-six/WRITER/native.mjs';
          import {readFileSync} from 'node:fs';
          const writer=await native();
          for(const [prompt,expected] of JSON.parse(readFileSync(0,'utf8'))){
            writer.reset();
            const actual=[];
            let i=0,token;
            for(const t of prompt)token=writer.step(t,i++,i===prompt.length,true);
            while(actual.length<96){
              actual.push(token);
              if(token===3||actual.length===96)break;
              token=writer.step(token,i++,true,true);
            }
            assert.deepEqual(actual,expected);
          }
        """
        source=source.replace('WRITER','v63' if thread_check else 'v62')
        ids=[[[int(t) for t in field.split()] for field in r['input'][1:3]] for r in rows]
        subprocess.run(['node','--input-type=module','-e',source],input=json.dumps(ids),text=True,
                       cwd=Path(__file__).resolve().parents[1],check=True)
        print('Confirmed native parity for',len(ids),'chat and profile turns.',flush=True)
    print('Passed',session,'topic shift, profile, approval, correction and multiple people.',flush=True)
    return rows[:count]


if __name__=='__main__':
    runpy.run_path(str(Path(__file__).with_name('six-check.py')),
                   init_globals={'check_six_two_conversation':check_six_two_conversation},
                   run_name='__main__')
