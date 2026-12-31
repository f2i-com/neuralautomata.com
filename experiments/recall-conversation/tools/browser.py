"""Exercise the offline app, both ZIPP backends and the actual SoftN player."""

import asyncio
from argparse import ArgumentParser
from contextlib import contextmanager
import socket
import subprocess
import sys
from time import monotonic, sleep

from playwright.async_api import async_playwright

from package import APP_ID, APP_NAME, ROOT, verify


BASE = 'http://127.0.0.1:4190'
SITE = ROOT.parents[1] if ROOT.parent.name=='experiments' else ROOT.parent / 'neuralautomata.com'
OFFLINE = (ROOT / 'index.html').as_uri()
FIVE = "What is Mira's friend's mentor's friend's mentor's job?"


@contextmanager
def preview():
    """Reuse the preview or run its loopback-only server for this test."""
    def running():
        try:
            with socket.create_connection(('127.0.0.1', 4190), timeout=0.3):
                return True
        except OSError:
            return False

    if not BASE.startswith("http://127.0.0.1:4190") or running():
        yield
        return
    server = subprocess.Popen(['node', 'tools/preview.mjs', '4190'], cwd=SITE,
                              creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    try:
        deadline = monotonic() + 10
        while not running():
            if server.poll() is not None or monotonic() > deadline:
                raise RuntimeError('Could not start the local Neural Automata preview')
            sleep(0.05)
        yield
    finally:
        server.terminate()
        server.wait(timeout=5)


async def expose(route):
    # Expose the closed guest root for read-only assertions in this test context.
    response = await route.fetch()
    source = await response.text()
    source = source.replace('loading.hidden=true;', '''
        window.testRoot = app.shadowRoot;
        window.testGuest = [app.appId, app.manifest.id, app.manifest.name, app.engineTier];
        loading.hidden=true;''', 1)
    await route.fulfill(response=response, body=source)


async def exercise(page, mode, width, errors, capacity):
    guest = mode=='SoftN'
    tag = (mode, width)
    observations = []

    async def snapshot():
        return await page.evaluate("""guest => {
            const root = guest ? window.testRoot : document.getElementById('conversation-host')?.shadowRoot || document;
            const app = root?.querySelector('#app');
            if (!app) return {loading:document.querySelector('#loading')?.textContent};
            const el = id => root.querySelector('#'+id);
            const visible = id => !!el(id)?.getClientRects().length;
            const text = id => visible(id) ? el(id).textContent.trim() : '';
            const selected = id => visible(id) ? el(id).getAttribute('aria-pressed') : null;
            const overflow = [];
            if (document.documentElement.scrollWidth > innerWidth+1) overflow.push('page');
            for (const id of ['app','answer','evidence','entry','send','two','meet','five','dispute',
                              'talk-open','talk-lab','talk-turns','talk-new','talk-careful','talk-free','talk-mode',
                              'talk-welcome','talk-log','sent0','said0','origin-label0','sent1','said1','sent2','said2',
                              'chat-pages','talk-hop','talk-hello','talk-input','talk-send','talk-evidence','talk-path',
                              'talk-count','read-input','read-check','read-change','read-items','read-pick0','read-pick1',
                              'read-pick2','read-pick3','read-save','open-store','read-ask','adapt-count','adapt-input',
                              'adapt-fields','adapt-fit','adapt-try','adapt-state','adapt-history','adapt-list','adapt-delete',
                              'story-open','story-lab','story-long','focus-panel','focus-list','story-text','story-review','story-save','story-ask',
                              'story-question','story-answer','story-change','story-new','story-forget','forget-yes',
                              'pick0','pick1','pick2','pick3','story-count','story-message','story-panel',
                              'story-why','story-candidates','story-map','story-comparison','story-draft','story-alone',
                              'story-source','lookup-missing','lookup-old','lookup-current','story-records',
                              'discover-open','write-open','classic-open','discover-lab','write-lab','visit-reset',
                              'forecast','visitor-partner','prediction-line','reveal','proof','outcome-flag',
                              'try-who','try-what','try-cue','try-result','discovered','notebook','notes-pages',
                              'subjects','passage','write-more','explain-words','word-explain','training-text',
                              'prefix','fit','training-notice','draft-area','draft','new-draft','distribution','use-short','quiz-total','quiz-case','quiz-prev','quiz-next',
                              'choice-a','choice-b','step-0','step-1','step-2','step-3','step-4','rows','pages','confirm','session',
                              'edit-form-0','edit-form-1','correct','samples','transcript','lab-answer','lab-input','cell-map','open-lab','lab-test','loss-report','lab-rows','lab-open']) {
                const e = el(id);
                if (!e?.getClientRects().length || (id==='rows' && text('blank')) ||
                    (['outcome-flag','story-message','story-source','story-records'].includes(id) && !text(id))) continue;
                const b = e.getBoundingClientRect();
                if (b.left < -1 || b.right > innerWidth+1 || b.width<=0 || b.height<=0 ||
                    (e.clientWidth && e.scrollWidth>e.clientWidth+1)) overflow.push(id);
            }
            const steps = [0,1,2,3,4].filter(i=>text('step-'+i))
                .map(i=>[text('who-'+i),text('field-'+i),text('value-'+i)]);
            return {ready:app.matches('[data-ready=yes][aria-busy=false]'), steps,
                    talk:visible('talk-lab'), talkIdle:el('talk-lab')?.getAttribute('aria-busy')!=='true',
                    talkCount:text('talk-count'), turns:parseInt(text('talk-turns'),10),
                    sent:text('sent0'), said:text('said0'), origin:text('origin-label0'),
                    talkInput:el('talk-input')?.value, talkPath:text('talk-path'), free:selected('talk-free'),
                    chatPage:text('chat-page'), chatState:text('talk-state'), adaptState:text('adapt-state'),
                    readText:el('read-input')?.value, readStatus:text('read-state'),
                    readPicks:['read-pick0','read-pick1','read-pick2','read-pick3'].map(selected),
                    readSave:visible('read-save') && !el('read-save').disabled,
                    phrases:text('adapt-count'), learned:text('adapt-list'),
                    story:visible('story-lab'), storyText:el('story-text')?.value,
                    storyQuestion:el('story-question')?.value, storyAnswer:text('story-answer'),
                    storyWhy:text('story-why'), storyOld:visible('lookup-old'),
                    picks:['pick0','pick1','pick2','pick3'].map(selected),
                    storyCount:text('story-count'), storyMessage:text('story-message'),
                    storyReview:text('review-page'), storyAlone:text('story-alone'), storyFocus:text('focus-list'),
                    canSave:visible('story-save') && !el('story-save').disabled,
                    discover:visible('discover-lab'), write:visible('write-lab'), open:visible('open-lab'),
                    partner:text('visitor-partner'), visit:text('visit-total'),
                    flag:text('outcome-flag'), tally:['v-yes','v-no','v-wait'].map(text),
                    cue:el('try-what')?.value, probe:text('try-result'),
                    passage:text('passage'), training:el('training-text')?.value,
                    notice:text('training-notice'), draft:text('draft'), score:text('quiz-total'), quiz:text('quiz-case'), number:text('quiz-number'),
                    input:el('entry')?.value, answer:text('answer'), prompt:text('question'),
                    sample:text('meet-text'), transcript:text('transcript'),
                    edit1:!!text('edit-form-1'), change1:el('change-1')?.value,
                    error1:text('error-1'), other:text('word-1'), total:text('total'),
                    evidence:text('evidence'), choice:text('choice-b'), first:text('choice-a'),
                    page:text('page'), firstPerson:text('person-0'), confirm:text('warning'),
                    empty:!!text('blank'), ratings:text('ratings'),
                    guest:window.testGuest, overflow, processor:document.querySelector('#processor')?.textContent,
                    active:text('lab-answer'), map:text('open-total'), writes:text('open-queue'), copies:text('open-copies'),
                    research:text('lab-note'), status:text('sleep-info'), loss:text('loss-explain'), saved:text('lab-save'),
                    control:text('wake-score'), treated:text('sleep-score'), option:text('match-a'), otherOption:text('match-b'),
                    query:el('lab-input')?.value, prompt2:text('lab-question'), path:text('lab-path'),
                    settled:el('open-lab')?.getAttribute('aria-busy')==='false'};
        }""", guest)

    async def wait(phase, matches=lambda s: True, timeout=25):
        # An event sent to a guest can leave the previous ready frame visible
        # for a moment. Check the specific result of each interaction.
        deadline = monotonic() + timeout
        while True:
            state = await snapshot()
            if errors or monotonic() > deadline:
                raise AssertionError((tag, phase, state, errors[:5]))
            if state.get('ready') and matches(state):
                assert not state['overflow'], (tag, phase, state)
                if guest:
                    assert state['guest'] == [APP_ID, APP_ID, APP_NAME, 'lite'], (tag, state)
                return state
            await page.wait_for_timeout(40)

    async def press(key):
        if guest:
            deadline = monotonic() + 15
            while not await page.evaluate("""id => {
                const el = window.testRoot.querySelector('#'+id);
                return el && !el.disabled && el.getClientRects().length;
            }""", key):
                if errors or monotonic() > deadline:
                    raise AssertionError((tag, key, await snapshot(), errors[:4]))
                await page.wait_for_timeout(40)
            point = await page.evaluate("""async id => {
                const el = window.testRoot.querySelector('#'+id);
                el.scrollIntoView({behavior:'instant', block:'center'});
                await new Promise(requestAnimationFrame);
                const b = el.getBoundingClientRect();
                return [b.left+b.width/2, b.top+b.height/2];
            }""", key)
            if width < 500:
                await page.touchscreen.tap(*point)
            else:
                await page.mouse.click(*point)
        elif width < 500:
            await page.tap('#' + key)
        else:
            await page.click('#' + key)

    async def send(text):
        await press('entry')
        await page.keyboard.press('Control+A')
        await page.keyboard.insert_text(text)
        before = await wait('enter ' + text, lambda s: s['input'] == text)
        await press('send')
        await wait('send ' + text, lambda s: any(s[k] != before[k] for k in ('input', 'answer', 'evidence')))

    async def result(phase, answer, *path):
        state = await wait(phase, lambda s: s['answer'] == answer and not s['choice'])
        if path:
            assert state['evidence'] and path[-1] == answer, (tag, phase, state)
            actual = [(who, value) for who, field, value in state['steps'] if field]
            assert actual == list(zip(path, path[1:])), (tag, phase, state, path)
        observations.append((phase, answer, state['steps']))

    async def chat_ready():
        state = await wait('Chat ready', lambda s: s['talk'] and s['talkIdle'] and s['talkCount'])
        assert not any(state[k] for k in ('story','discover','write','open')), (tag,state)
        return state

    async def chat():
        async def message(button, expected='', origin=None):
            before = await snapshot()
            await press(button)
            s = await wait('new reply from '+button, lambda s: s['talkIdle'] and s['said'] and s['origin']
                           and s['turns']==before['turns']+1)
            assert expected in s['said'] and (origin is None or s['origin']==origin), (tag,button,s)
            assert s['talkCount']=='4 / 64 facts', (tag,button,s)
            if button=='talk-hop':
                assert s['origin']=='2 memory reads' and all(v in s['talkPath'] for v in
                        ('Mira','friend','Leo','city',expected)), (tag,s)
            if button=='adapt-try':
                assert s['origin']=='Learned wording', (tag,s)
            observations.append((button,s['sent'],s['said'],s['origin'],s['talkPath']))
            return s

        start = await chat_ready()
        assert start['talkCount']=='0 / 64 facts' and start['readPicks']==['true']*4, (tag,start)
        assert start['readSave'] and start['turns']==0, (tag,start)
        await press('read-save')
        await wait('save passage', lambda s: s['talkIdle'] and s['talkCount']=='4 / 64 facts')
        await message('talk-hop','Hobart')
        await press('read-change')
        review = await wait('approve a change explicitly', lambda s: s['talkIdle'] and 'Darwin' in s['readText']
                            and s['readPicks'][0]=='false')
        assert review['talkCount']=='4 / 64 facts', (tag,review)
        await press('read-pick0')
        await wait('select a correction', lambda s: s['readPicks'][0]=='true' and s['readSave'])
        await press('read-save')
        await wait('replace the city', lambda s: s['talkIdle'] and not s['readSave'])
        await message('talk-hop','Darwin')
        await press('adapt-fit')
        await wait('teach a phrase', lambda s: s['talkIdle'] and s['phrases']=='1 / 20 phrases')
        adapted = await message('adapt-try','Darwin')
        assert 'Leo' in adapted['sent'] and 'home base' in adapted['sent'], (tag,adapted)
        await press('talk-careful')
        await wait('everyday selected',lambda s:s['free']=='false')
        await message('talk-hello',origin='Everyday')
        await press('talk-free')
        await wait('free reply selected',lambda s:s['free']=='true')
        await press('talk-input')
        await page.keyboard.insert_text('How are you?')
        await wait('enter a message',lambda s:s['talkInput']=='How are you?')
        free = await message('talk-send',origin='Free reply')
        assert free['sent']=='How are you?' and 'generated tokens' in free['talkPath'], (tag,free)
        assert 'stopped before finishing' not in free['said'], (tag,free)
        await press('chat-back')
        await wait('review earlier messages',lambda s:s['chatPage']=='2 / 2' and 'Darwin' in s['said'])
        await press('chat-next')
        await wait('latest message',lambda s:s['chatPage']=='1 / 2' and s['said']==free['said'])
        await press('talk-new')
        await wait('new chat keeps approved data',lambda s:s['talkIdle'] and s['turns']==0
                   and s['phrases']=='1 / 20 phrases' and s['talkCount']=='4 / 64 facts')
        await page.reload()
        restored = await chat_ready()
        assert restored['turns']==0 and restored['phrases']=='1 / 20 phrases', (tag,restored)
        await message('talk-hop','Darwin')
        await message('adapt-try','Darwin')
        await press('adapt-delete')
        await wait('forget the phrase',lambda s:s['talkIdle'] and s['phrases']=='0 / 20 phrases')
        await press('story-open')
        await wait('shared Story facts',lambda s:s['story'] and s['storyCount']=='4 / 64 facts')
        await press('story-forget')
        await press('forget-yes')
        await wait('clear shared facts',lambda s:s['storyCount']=='0 / 64 facts')
        await page.reload()

    async def story_ready():
        current=await snapshot()
        if not current.get('story'):
            await chat_ready()
            await press('story-open')
        state = await wait('Story ready', lambda s: s['story'] and s['storyQuestion']=='Where does Mira live?')
        assert not any(state[k] for k in ('discover','write','open')), (tag,state)
        return state

    async def story():
        start = await story_ready()
        expected = 'Mira lives in Perth. She plays the cello. Leo is a baker. He lives in Hobart.'
        assert ' '.join(start['storyText'].split())==expected and start['storyCount']=='0 / 64 facts', (tag,start)

        async def approve(phase):
            await press('story-save')
            state = await wait(phase, lambda s: 'Saved' in s['storyMessage'] and s['storyCount']=='4 / 64 facts')
            observations.append((phase,state['storyCount']))

        async def ask(phase,city):
            await press('story-ask')
            state = await wait(phase, lambda s: city in s['storyAnswer'])
            assert state['storyCount']=='4 / 64 facts' and state['storyQuestion']=='Where does Mira live?', (tag,state)
            observations.append((phase,state['storyAnswer']))

        await press('pick0')
        await wait('deselect the city', lambda s: s['picks']==['false','true','true','true'])
        await press('story-review')
        pending = await wait('review four facts', lambda s: s['picks']==['true']*4 and s['canSave'])
        assert pending['storyCount']==start['storyCount'], (tag,pending)
        await approve('store reviewed facts')
        await ask('first city from story','Perth')
        await press('story-change')
        conflict = await wait('review correction', lambda s: 'Darwin' in s['storyText'] and s['picks'][0]=='false')
        assert conflict['storyCount']=='4 / 64 facts', (tag,conflict)
        await press('pick0')
        await wait('approve correction', lambda s: s['picks'][0]=='true' and s['canSave'])
        await approve('replace one fact')
        await ask('corrected city from story','Darwin')
        for button, reason in [('lookup-old','out of date'), ('lookup-missing','no record')]:
            await press(button)
            held = await wait('reject '+button, lambda s: 'Please confirm' in s['storyAnswer']
                              and reason in s['storyWhy'])
            assert held['storyCount']=='4 / 64 facts', (tag,held)
            observations.append((button,held['storyAnswer'],held['storyWhy']))
            await press('lookup-current')
            restored = await wait('recover from '+button, lambda s: 'Darwin' in s['storyAnswer'])
            assert restored['storyCount']=='4 / 64 facts', (tag,restored)
            observations.append((button,'current',restored['storyAnswer']))
        await press('story-new')
        await wait('short-term context cleared', lambda s: 'Darwin' not in s['storyAnswer'] and not s['storyOld'])
        await ask('city in a new conversation','Darwin')
        assert not (await snapshot())['storyOld'], tag
        await page.reload()
        restored = await story_ready()
        assert restored['storyCount']=='4 / 64 facts', (tag,restored)
        await ask('city restored after reload','Darwin')
        await press('story-forget')
        await press('forget-yes')
        await wait('cleared story', lambda s: s['storyCount']=='0 / 64 facts')
        await press('story-long')
        for i in range(1,4):
            page_state=await wait('long story page',lambda s:s['storyReview']==str(i)+' / 3')
            assert page_state['canSave']==(i==3),(tag,page_state)
            if i<3: await press('review-next')
        await press('story-save')
        await wait('long story saved',lambda s:s['storyCount']=='14 / 64 facts')
        await press('story-ask')
        long=await wait('retrieve distant clue',lambda s:'Perth' in s['storyAnswer'] and 'Saved' in s['storyFocus'])
        assert 'Perth' not in long['storyAlone'],(tag,long)
        observations.append(('long story',long['storyAlone'],long['storyAnswer']))
        await press('story-forget')
        await press('forget-yes')
        await wait('cleared story',lambda s:s['storyCount']=='0 / 64 facts')

    async def initial_scene():
        await story_ready()
        await press('discover-open')
        state = await wait('Discover ready', lambda s: s['discover'] and s['partner']=='Leo'
                           and s['visit'].startswith('12 '))
        assert not state['story'] and not state['write'] and not state['open'], (tag, state)
        return state

    async def open_memory():
        await press('lab-open')
        await wait('Open memory selected', lambda s: s['open'] and s['settled']
                   and not s['discover'] and not s['write'])

    async def reload_memory():
        await page.reload()
        await initial_scene()
        await open_memory()
        await wait('open restored', lambda s: s['active']=='Memory restored')

    async def discover():
        start = await initial_scene()
        for visit, outcome in enumerate(('Confirmed','Refuted','Waited','Confirmed'), 13):
            await press('reveal')
            state = await wait('visit '+str(visit), lambda s: s['flag']==outcome
                               and s['visit'].startswith(str(visit)+' ') and (visit!=15 or s['partner']=='Kai'))
            observations.append(('visit '+str(visit),state['flag'],state['partner']))
        assert state['tally']==['2','1','1'], (tag,state)
        await press('visit-reset')
        await wait('restart visits', lambda s: s['partner']=='Leo' and s['visit']==start['visit']
                   and s['tally']==start['tally'])
        await press('try-what')
        await page.keyboard.press('Control+A')
        await page.keyboard.insert_text('roller')
        await wait('edit object', lambda s: s['cue']=='roller')
        await press('try-cue')
        state = await wait('probe a different clue', lambda s: 'Finn' in s['probe'])
        assert state['visit']==start['visit'] and state['tally']==start['tally'], (tag,state)
        observations.append(('roller',state['probe'],state['tally']))

    async def writer():
        await press('write-open')
        before = await wait('write from memory', lambda s: s['write'] and 'Mira' in s['passage']
                            and s['training'] and not s['discover'] and not s['open'])
        observations.append(('write from memory',before['passage']))
        await press('write-more')
        after = await wait('rephrase', lambda s: 'Mira' in s['passage'] and s['passage']!=before['passage'])
        observations.append(('rephrase',after['passage']))
        await press('fit')
        fitted = await wait('train on example text', lambda s: s['draft'] and '16 passes' in s['notice'],
                            timeout=90)
        assert fitted['training']==before['training'], (tag,fitted)
        observations.append(('first draft',fitted['draft']))
        await press('new-draft')
        again = await wait('sample again', lambda s: s['draft'] and s['draft']!=fitted['draft'])
        assert again['passage']==after['passage'], (tag,again)
        observations.append(('new draft',again['draft']))
        await press('use-short')
        await wait('change training set',lambda s:'usually asks' in s['training'] and not s['draft'])
        await press('fit')
        result=await wait('check last words',lambda s:'of 8 endings' in s['score'] and s['draft'],timeout=90)
        observations.append(('training set',result['score'],result['quiz']))
        await press('quiz-next')
        test=await wait('second ending',lambda s:s['number']=='2 / 8')
        observations.append(('second ending',test['quiz']))

    await page.goto(OFFLINE if mode=='file' else BASE+('/softn/#recall-conversation' if guest else '/experiments/recall-conversation/'))
    await chat()
    await story()
    await discover()
    await writer()
    await open_memory()
    async def check_open(value):
        s=await wait(value,lambda s:s['settled'] and s['active']==value)
        observations.append((s['prompt2'], s['active'], s['path']))
        return s
    async def type_open(text,expected):
        await press('lab-input')
        await page.keyboard.press('Control+A')
        await page.keyboard.insert_text(text)
        await wait('type',lambda s:s['query']==text)
        await press('lab-send')
        return await check_open(expected)
    # The Story persistence check reloaded the app. Ask the example again
    # on the independently restored Open memory board.
    await wait('initial open reload', lambda s: s['active']=='Memory restored')
    await press('example-assoc')
    s=await check_open('cello')
    if mode in ('JavaScript','WebAssembly'):
        assert mode in s['processor'],s
    assert 'mentor' in s['path'] and 'instrument' in s['path'] and s['map']=='12'
    await press('lab-test')
    await wait('paired trial',lambda s:s['control']=='9 / 12' and s['treated']=='11 / 12')
    await press('lab-repair')
    await wait('repair',lambda s:s['loss'].startswith('Repaired'))
    await press('lose100')
    await wait('total erasure',lambda s:s['control']=='0 / 12' and s['treated']=='0 / 12')
    await press('lab-return')
    await wait('original',lambda s:s['map']=='12' and not s['loss'])
    await press('example-chain')
    await check_open('baker')
    await press('example-field')
    await check_open('Remembered')
    await press('example-field')
    await check_open('Lyra')
    await press('example-both')
    s=await check_open('Which field?')
    assert sorted([s['option'],s['otherOption']])==['instrument','sport'],s
    await press('match-a' if s['option']=='sport' else 'match-b')
    await check_open('tennis')
    await type_open('Mira’s constellation is Orion.','Try rephrasing')
    await type_open('Actually, Mira’s constellation is Orion.','Updated')
    await type_open('What is Mira’s constellation?','Orion')
    await press('lab-sleep')
    await wait('consolidation',lambda s:s['copies']=='56' and s['writes']=='0')
    await reload_memory()
    await check_open('Memory restored')
    await type_open('What is Mira’s constellation?','Orion')
    if capacity:
        await press('lab-auto')
        await type_open('Iva’s tree is pine.','Remembered')
        await wait('idle',lambda s:s['copies']=='60' and s['writes']=='0')
        await press('lab-auto')
    await press('classic-open')
    await result('initial two steps', 'Perth', 'Mira', 'Leo', 'Perth')
    await press('meet')
    await result('introduce a person', 'Leo', 'Mira', 'Leo')
    await wait('follow-up offered', lambda s: s['sample'] == 'What does he do?')
    await press('meet')
    await result('pronoun', 'chef', 'Leo', 'chef')
    await wait('repeat offered', lambda s: s['sample'] == 'What about Eva?')
    await press('meet')
    await result('repeat previous question for another person', 'pilot', 'Eva', 'pilot')
    await press('history')
    await wait('history', lambda s: 'Perth' in s['transcript'] and 'Leo' in s['transcript'])
    await press('history')
    await wait('hidden history', lambda s: not s['transcript'])
    await send(FIVE)
    await result('five steps', 'pilot', 'Mira', 'Leo', 'Nia', 'Finn', 'Eva', 'pilot')
    await press('correct')
    await result('sample correction', 'Confirmed')
    await press('five')
    await result('corrected five steps', 'baker', 'Mira', 'Leo', 'Nia', 'Finn', 'Eva', 'baker')
    await press('two')
    await result('back to city', 'Perth', 'Mira', 'Leo', 'Perth')
    await press('dispute')
    await wait('clarification', lambda s: 'Hobart' in s['choice'] and 'Perth' in s['first']
               and s['answer'] == 'Needs a check')
    await press('choice-b')
    await result('resolved', 'Hobart', 'Mira', 'Leo', 'Hobart')

    await reload_memory()
    await press('classic-open')
    await wait('restore', lambda s: s['answer']=='Memory restored')
    await press('five')
    await result('unaffected job after reload', 'baker', 'Mira', 'Leo', 'Nia', 'Finn', 'Eva', 'baker')
    await press('two')
    await result('saved clarification', 'Hobart', 'Mira', 'Leo', 'Hobart')
    await press('edit-1')
    await wait('edit open', lambda s: s['edit1'] and s['change1'] == 'Hobart')
    await press('change-1')
    await page.keyboard.press('Control+A')
    await page.keyboard.press('Backspace')
    await wait('empty editor', lambda s: s['change1'] == '')
    await press('apply-1')
    await wait('no empty values allowed', lambda s: s['error1'] and s['other'] == 'Hobart')
    await press('close-1')
    await wait('cancel edit', lambda s: not s['edit1'] and s['other']=='Hobart')
    await press('edit-1')
    await wait('edit again', lambda s: s['edit1'] and s['change1']=='Hobart')
    await press('change-1')
    await page.keyboard.press('Control+A')
    await page.keyboard.insert_text('Darwin')
    await wait('typing in editor', lambda s: s['change1'] == 'Darwin')
    await press('apply-1')
    await result('correction', 'Confirmed')
    await press('two')
    await result('corrected city', 'Darwin', 'Mira', 'Leo', 'Darwin')
    await send('Ivy lives in Milan.')
    await result('teach a new person', 'Remembered')
    await send('Where does Ivy live?')
    await result('new person', 'Milan', 'Ivy', 'Milan')
    await send("Who is Ivy's mentor?")
    await result('missing mentor', 'Unknown', 'Ivy', 'Unknown')
    await send('Zoe says Leo lives in Perth.')
    await result('late report', 'Kept earlier answer')
    await press('two')
    await result('unaffected city', 'Darwin', 'Mira', 'Leo', 'Darwin')
    await send('Where was Leo born?')
    await result('unsupported question', 'Try rephrasing')
    await wait('no stale steps', lambda s: not s['evidence'] and not s['steps'])

    # The ninth and tenth facts belong on the inspector’s second page.
    await send("Ivy's mentor is Mira.")
    await result('new mentor', 'Remembered')
    await wait('first page', lambda s: s['page'] == '1 / 2' and s['total']=='10 facts')
    await press('next')
    await wait('second page', lambda s: s['page'] == '2 / 2' and s['firstPerson'] == 'Ivy')
    await press('row-1')
    await result('inspect mentor', 'Mira', 'Ivy', 'Mira')
    await press('prev')
    await wait('back to first page', lambda s: s['page'] == '1 / 2')

    # All tests run in fresh browser storage. Check cancellation, persistence
    # of an intentionally empty board and restoration of the example.
    await press('clear')
    await wait('confirm clear', lambda s: s['confirm'])
    await press('cancel')
    await wait('cancel clear', lambda s: not s['confirm'] and s['page'] == '1 / 2')
    await press('clear')
    await wait('confirm again', lambda s: s['confirm'])
    await press('proceed')
    await result('clear', 'Empty memory')
    await reload_memory()
    await press('classic-open')
    await wait('still empty', lambda s: s['empty'] and not s['firstPerson'] and not s['ratings'])
    await press('example')
    await wait('restore example', lambda s: s['confirm'])
    await press('proceed')
    await result('restored example', 'Perth', 'Mira', 'Leo', 'Perth')
    if capacity:
        await press('clear')
        await wait('confirm capacity reset', lambda s: s['confirm'])
        await press('proceed')
        await result('capacity reset', 'Empty memory')
        people = 'Mira Leo Nia Finn Eva Ivy Lina Ada'.split()
        for i, name in enumerate(people):
            for line in [name+" lives in Perth.", name+" likes tea.", name+" works as a pilot.",
                         name+"'s friend is "+people[(i+1)%8]+".",
                         name+"'s mentor is "+people[(i+2)%8]+"."]:
                await send(line)
                await result(line, 'Remembered')
        await wait('40 facts', lambda s: s['total']=='40 facts')
        await send(FIVE)
        await result('five reads with all slots occupied', 'pilot', 'Mira', 'Leo', 'Finn', 'Eva', 'Lina', 'pilot')
        await reload_memory()
        await press('classic-open')
        await wait('restore all slots', lambda s: s['total']=='40 facts')
        await send('Where does Mira live?')
        await result('read after restoring all slots', 'Perth', 'Mira', 'Perth')
    return observations


async def session(browser, mode, width, capacity):
    guest=mode=="SoftN"
    context = await browser.new_context(viewport={'width': width, 'height': 920},
                                        has_touch=width < 500, reduced_motion='reduce',
                                        offline=mode=="file", service_workers='block')
    errors = []
    try:
        if guest:
            await context.route(BASE + '/player.js*', expose)
        if mode=='JavaScript':
            await context.add_init_script('Object.defineProperty(window,"WebAssembly",{value:undefined})')
        page = await context.new_page()
        page.set_default_timeout(20000)
        page.on('pageerror', lambda e: errors.append(str(e)[:360]))
        page.on('console', lambda m: errors.append(m.text[:360]) if m.type == 'error' else None)
        page.on('response', lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
        observations = await exercise(page, mode, width, errors, capacity)
        assert not errors,errors
        print(mode, width, 'passed', len(observations), 'answers', flush=True)
        return observations
    except Exception as exc:
        print('Failed', mode, width, errors[:4], str(exc)[:750], flush=True)
        raise
    finally:
        await context.close()


async def main(widths, capacity, modes):
    if 'file' in modes: verify()
    async with async_playwright() as api:
        browser = await api.chromium.launch(channel='chrome', headless=True)
        try:
            runs = await asyncio.gather(*(session(browser, mode, width, capacity)
                                          for width in widths for mode in modes),
                                        return_exceptions=True)
            for run in runs:
                if isinstance(run, BaseException):
                    raise run
                for actual, expected in zip(run, runs[0], strict=True):
                    assert actual == expected, (actual, expected)
            print('Answers and evidence matched in', *modes, 'at', *widths)
        finally:
            await browser.close()


if __name__ == '__main__':
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, 'reconfigure'):
            stream.reconfigure(errors='backslashreplace')
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--capacity', action='store_true', help='Also fill all 40 slots and reload')
    parser.add_argument('--widths', type=int, nargs='+', default=[1366,390])
    parser.add_argument('--modes', nargs='+', default=['WebAssembly','JavaScript','SoftN'])
    parser.add_argument('--base',default=BASE)
    args = parser.parse_args()
    BASE=args.base.rstrip('/')
    with preview():
        asyncio.run(main(args.widths, args.capacity, args.modes))
