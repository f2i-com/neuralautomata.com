"""Run the complete shared player suite plus real-model conversation tests.

With npm run build and npm start -- 4198:
python -B tools/six-one-check.py --base http://127.0.0.1:4198 --output ../recall61-work/player/final
"""
import json
import re
import runpy
import subprocess
from pathlib import Path


def check_six_one_conversation(player, session, output):
    x, p = player, player.page
    rows = []

    def send(message, starter=None):
        if starter:
            x.click('[data-example='+starter+']')
            x.wait(lambda s: s['entry']==message)
        else:
            x.fill(message)
        p.keyboard.press('Enter')
        # No previous card is a valid completion for this input.
        x.wait(lambda s: not s['entry'] and not s['busy'])
        state = x.complete()
        row = state['results'][0]
        assert row['mode']=='D' and row['origin']=='Generated' and row['raw'].strip(), row
        assert row['checked'] is None and row['evidence'] is None, row
        assert message in row['input'][0] and row['input'][2]
        assert state['writes']==x.ready['writes'] and not state['pending'] and not state['facts']
        visible=p.evaluate("""() => {
          const root=chatRoot(), card=root.querySelector('[data-result]');
          return {focus:root.activeElement?.id, copies:card.querySelectorAll('.checked,.raw').length,
              text:card.innerText, count:root.querySelectorAll('.question').length};
        }""")
        assert visible['focus']=='entry' and visible['copies']==1, visible
        assert not re.search('unknown|unavailable|no reply', visible['text'], re.I), visible
        rows.append(dict(message=message, **row))
        x.check()
        return visible['count']

    assert send('hey', 'hello')==1
    assert re.search(r'\b(hey|hello|hi|howdy|g.day)\b',rows[0]['raw'],re.I), rows[0]
    assert send('I went for a walk today')==2
    assert rows[0]['raw'] in rows[1]['input'][0]
    assert send('along the river')==3
    assert rows[1]['raw'] in rows[2]['input'][0]
    if output:
        p.screenshot(path=output / (session + '-conversation.png'), full_page=True)
    x.click('#retry')
    x.wait(lambda s: s['active'])
    replay=x.complete()['results'][0]
    assert rows[-1]['input'][1:3]==replay['input'][1:3] and rows[-1]['raw']==replay['raw']
    assert p.evaluate("chatRoot().querySelectorAll('#feed .question').length")==3
    assert send('thanks heaps')==4
    x.reset()
    assert send("I've had a rough day",'listen')==1
    assert send('thanks for listening')==2
    x.reset()
    assert send('g’day mate')==1
    x.reset()
    assert send('How’s it going?', 'day')==1
    x.reset()
    assert send('Tell me a joke','joke')==1
    assert send('another one')==2
    x.reset()
    # Only the user's typed statement, never the response, can populate the review.
    x.fill('Leo lives in Perth.')
    x.click('#send')
    x.wait(lambda s: not s['entry'] and not s['busy'])
    assert x.complete()['writes']==x.ready['writes']
    x.click('#review')
    proposal=x.wait(lambda s: 'Perth' in s['pending'])
    assert 'Leo lives in Perth.' in proposal['pending'] and not proposal['facts']
    x.click('#pending button:last-child')
    x.wait(lambda s: not s['pending'])
    assert x.reset()['writes']==x.ready['writes']
    if session=='preview-1366':
        # Recompute every chat turn directly with the trained SIMD writer.
        # Its output IDs must match the real offline SoftN guest exactly.
        source="""
          import assert from 'node:assert/strict';
          import {native} from './experiments/recall-six/v61/eval/native.mjs';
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
        ids=[[[int(t) for t in field.split()] for field in r['input'][1:3]] for r in rows]
        subprocess.run(['node','--input-type=module','-e',source],input=json.dumps(ids),text=True,
                        cwd=Path(__file__).resolve().parents[1],check=True)
        print('Confirmed native parity for',len(ids),'conversational turns.',flush=True)
    return rows


if __name__=='__main__':
    runpy.run_path(str(Path(__file__).with_name('six-check.py')),
                   init_globals={'check_six_one_conversation':check_six_one_conversation},
                   run_name='__main__')
