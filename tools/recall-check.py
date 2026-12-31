"""Run python tools/recall-check.py [preview-or-live-base-URL] after building the site."""

from io import BytesIO
import json
from pathlib import Path
from sys import argv
from time import monotonic
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright


site = Path(__file__).resolve().parents[1] / 'site'
base = (argv[1] if len(argv) > 1 else 'http://127.0.0.1:4190').rstrip('/') + '/'
expected = {}


def expose(route):
    # The host has this handle for sizing the closed shadow tree. Leave the
    # guest archive, its storage namespace and the worker unmodified.
    response = route.fetch()
    script = response.text().replace('loading.hidden=true;',
                                     'window.testRoot=app.shadowRoot;loading.hidden=true;', 1)
    route.fulfill(response=response, body=script)


def download(page, selector, filename):
    with page.expect_download() as downloaded:
        page.locator(selector).click()
    data = Path(downloaded.value.path()).read_bytes()
    assert data == (site / 'downloads' / filename).read_bytes(), (page.url, filename)
    with ZipFile(BytesIO(data)) as archive:
        assert archive.namelist() and archive.testzip() is None, filename
        if filename.endswith('.softn'):
            manifest = json.loads(archive.read('manifest.json'))
            assert manifest['id'] == 'com.neuralautomata.recall' and manifest['version'].startswith('4.')
        else:
            assert archive.read('recall.softn') == (site / 'downloads/recall.softn').read_bytes()
            assert archive.read('experiments/discourse/lexicon.mjs')
            assert archive.read('experiments/conversation/lexicon.mjs')
            for folder in ('recall', 'phrasing', 'discourse', 'conversation'):
                for member in ('weights.mjs', 'measurements.csv', 'checkpoints.npz'):
                    assert archive.read('experiments/' + folder + '/' + member)


def exercise(page, backend, width):
    guest = backend == 'SoftN'
    errors = []
    page.set_default_timeout(15000)
    page.on('pageerror', lambda e: errors.append(str(e)[:300]))
    page.on('console', lambda msg: errors.append(msg.text[:300]) if msg.type == 'error' else None)
    page.on('response', lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
    if guest:
        page.route('**/player.js*', expose)
    elif backend == 'JavaScript':
        page.add_init_script('Object.defineProperty(window,"WebAssembly",{value:undefined})')

    def read():
        return page.evaluate(r"""() => {
            const root = window.testRoot || document;
            const el = id => root.querySelector('#'+id);
            const text = id => el(id)?.textContent.trim() || '';
            if (!root.querySelector('#trial[data-ready="yes"][aria-busy="false"]')) return null;
            const counter = /^Step\s+(\d+)$/.exec(text('counter'));
            if (!counter || !/^\d+$/.test(text('missing')) || !text('finding')) return null;
            const saved = el('saved');
            return {
                step: Number(counter[1]), missing: Number(text('missing')),
                maintenance: text('maintenance'), loss: el('loss').value, pattern: el('pattern').value,
                person: el('person').value, colour: el('colour').value,
                wording: el('wording').value, input: el('turn').value, question: text('question'),
                answer: text('answer'), finding: text('finding'), turns: Number(text('value1')),
                version: text('model-name'), typing: !!el('turn').getClientRects().length,
                tools: !!el('open-tools')?.getClientRects().length,
                saved: saved?.getClientRects().length ? text('saved') : ''
            };
        }""")

    def wait(reason, condition=lambda state: True):
        # Guest DOM patches can arrive after the click returns. Wait for
        # the specific effect rather than accepting the previous ready frame.
        deadline = monotonic() + 15
        while True:
            state = read()
            if state and condition(state):
                return state
            if errors or monotonic() >= deadline:
                raise AssertionError((backend, width, reason, state, errors[:4]))
            page.wait_for_timeout(50)

    def layout():
        problems = page.evaluate("""() => {
            const root = window.testRoot || document;
            const out = [];
            if (document.documentElement.scrollWidth > innerWidth + 1) out.push('page overflow');
            for (const id of ['trial','plot','teach','ask','visit','erase','damage','repair',
                              'sample','colour','person','think','turn','send',...(root.querySelector('#model-name').textContent==='Recall 4'?['topic','profile']:['wording']),'question','version',
                              'prediction','answer','focus-words']) {
                const e = root.querySelector('#'+id);
                if (!e) {out.push([id,'absent']); continue}
                const b = e.getBoundingClientRect();
                if (b.left < -1 || b.right > innerWidth + 1 || b.width <= 0 || b.height <= 0)
                    out.push([id,b.left,b.right,b.width,b.height]);
                if (id==='plot' && !(e.width>0 && e.height>0)) out.push('empty canvas');
                if (['question','prediction','answer'].includes(id)) {
                    const parent = e.parentElement.getBoundingClientRect();
                    if (b.left < parent.left-1 || b.right > parent.right+1)
                        out.push([id,'outside parent',b.left,b.right,parent.left,parent.right]);
                }
            }
            return out;
        }""")
        assert not problems and not errors, (backend, width, problems, errors[:4])

    def ready():
        if guest:
            page.wait_for_selector('#guest[data-running="recall"]')
            page.wait_for_function("()=>!!window.testRoot?.querySelector('#trial')")
        else:
            expect(page.locator('#processor')).to_contain_text(backend)
        state = wait('open Recall')
        layout()
        return state

    def choose(field, value):
        if guest:
            # Use the two events that Playwright select_option emits on the web page.
            page.evaluate("""([id, value]) => {
                const el=window.testRoot.querySelector('#'+id);
                el.value=value;
                if (el.value!==value) throw Error('No option '+value);
                for (const name of ['input','change'])
                    el.dispatchEvent(new Event(name,{bubbles:true}));
            }""", [field, value])
        else:
            page.select_option('#' + field, value)
        return wait('choose ' + value, lambda s: s[field] == value)

    def press(name):
        if guest:
            page.wait_for_function("""id => {
                const el=window.testRoot.querySelector('#'+id);
                return el && !el.disabled && el.getClientRects().length>0;
            }""", arg=name)
            point = page.evaluate("""async id => {
                const el=window.testRoot.querySelector('#'+id);
                el.scrollIntoView({behavior:'instant',block:'center'});
                await new Promise(requestAnimationFrame);
                const b=el.getBoundingClientRect();
                return [b.left+b.width/2,b.top+b.height/2];
            }""", name)
            if width < 500:
                page.touchscreen.tap(*point)
            else:
                page.mouse.click(*point)
        elif width < 500:
            page.tap('#' + name)
        else:
            page.click('#' + name)

    def teach(colour):
        before = choose('colour', colour)
        assert before['person'] == 'Mira'
        press('teach')
        return wait('teach ' + colour,
                    lambda s: s['step'] > before['step'] and 'Saved' in s['saved'])

    def visit():
        before = wait('before visit')
        press('visit')
        return wait('start new visit', lambda s: s['step'] != before['step']
                    or s['finding'] != before['finding'])

    def compare(phase, result, target=None):
        if target is not None:
            assert result['answer'] == target, (backend, width, phase, target, result)
        # Match the complete turn across all execution paths. A damaged
        # response can vary between model versions, even with the same mask.
        observed = tuple(result[key] for key in ('question', 'answer', 'step', 'turns', 'missing', 'maintenance'))
        reference = expected.setdefault(phase, observed)
        assert reference == observed, (backend, width, phase, observed, reference)
        return result

    def ask(phase, target=None):
        before = wait('before asking ' + phase)
        press('ask')
        result = wait(phase, lambda s: s['step'] > before['step'] and s['answer'] not in ('', '—'))
        if before['wording'] == 'plain':
            assert result['step'] == before['step'] + 6, (phase, before, result)
        assert result['turns'] == before['turns'] and result['missing'] == before['missing']
        return compare(phase, result, target)

    def send(phase, sentence, target=None, reject=False, facts=None):
        # Exercise the closed shadow guest through actual keyboard input.
        # Automatic value assignment would miss a disconnected input bridge.
        press('turn')
        page.keyboard.press('Control+A')
        page.keyboard.insert_text(sentence)
        before = wait('enter ' + sentence, lambda s: s['input'] == sentence)
        press('send')
        if reject:
            result = wait(phase, lambda s: s['finding'] != before['finding'])
            for key in ('step', 'turns', 'missing', 'maintenance'):
                assert result[key] == before[key], (phase, key, before, result)
            return compare(phase, result)
        result = wait(phase, lambda s: s['step'] > before['step'] and
                      (target is None or s['answer'] not in ('', '—')))
        added = int(target is None) if facts is None else facts
        assert result['turns'] == before['turns'] + added, (phase, before, result)
        if before['version'] == 'Recall 2':
            # The displayed turn should retain the user's original word order.
            clean = lambda text: text.lower().replace('’', "'").rstrip('.?')
            assert clean(sentence) == clean(result['question']), (phase, result)
        return compare(phase, result, target)

    def retry(phase, before):
        press('think')
        result = wait(phase, lambda s: s['step'] > before['step'] and s['answer'] not in ('', '—'))
        for key in ('missing', 'turns'):
            assert result[key] == before[key], (phase, key, before, result)
        return compare(phase, result)

    def reload(state):
        page.reload()
        restored = ready()
        assert restored['version'] == 'Recall 4' and restored['tools'], restored
        if state['version'] != restored['version']:
            restored = switch(int(state['version'].split()[-1]))
        assert restored['version'] == state['version'], (state, restored)
        assert restored['step'] == state['step'], (backend, 'step after reload', state, restored)
        assert restored['missing'] == state['missing'], (backend, 'missing after reload', state, restored)
        assert restored['turns'] == state['turns'], (backend, 'turns after reload', state, restored)
        return restored

    def switch(number):
        assert 1 <= number <= 4
        state = wait('before switching versions')
        current = int(state['version'].split()[-1])
        while current != number:
            current = 4 if current == 1 else current - 1
            press('version')
            state = wait('switch to Recall ' + str(current), lambda s:
                         s['version'] == 'Recall ' + str(current) and s['typing'] == (current != 1)
                         and s['tools'] == (current >= 3))
        return state

    def erase():
        press('erase')
        return wait('erase local memory', lambda s: s['step'] == s['missing'] == 0)

    def protection(version, cells):
        # Run on an empty board in both players. A joined message runs one
        # protection cycle, even with two writes and a trailing question.
        name = 'Recall ' + str(version)
        start = wait(name + ' empty board')
        assert start['version'] == name and start['maintenance'] == '0 quiet steps', start
        first = send(name + ' protected writes',
                     'Mira likes teal and Niko likes blue. What does Mira like?', 'teal', facts=2)
        assert first['maintenance'] == '4 quiet steps', first
        choose('loss', '100')
        choose('pattern', 'banks')
        press('damage')
        lost = wait(name + ' full bank loss', lambda s: s['missing'] == cells)
        assert lost['maintenance'] == first['maintenance'], lost

        def unavailable(action):
            phase = name + ' lost bank via ' + action
            before = choose('person', 'Mira')
            assert before['answer'] != 'Unavailable', before
            press(action)
            result = wait(phase, lambda s: s['answer'] == 'Unavailable'
                          and 'unavailable' in s['finding'].lower())
            for field in ('turns', 'missing', 'maintenance'):
                assert result[field] == before[field], (phase, field, before, result)
            compare(phase, result, 'Unavailable')

        unavailable('ask')
        layout()
        # Writing to a different person must leave the lost bank marked
        # unavailable. A temporary repair cannot recover a column with no donor.
        other = send(name + ' restart Niko', 'Niko likes gold.')
        assert 0 < other['missing'] < cells and other['maintenance'] == '8 quiet steps', other
        unavailable('think')
        restored = send(name + ' restart Mira', 'Mira likes orange.')
        assert 0 < restored['missing'] < other['missing'], (other, restored)
        assert restored['maintenance'] == '12 quiet steps', restored
        assert ask(name + ' recovered Mira', 'orange')['maintenance'] == restored['maintenance']
        choose('person', 'Niko')
        assert ask(name + ' preserved Niko', 'gold')['maintenance'] == restored['maintenance']
        choose('loss', '50')
        choose('pattern', 'scatter')
        cleared = erase()
        assert cleared['maintenance'] == '0 quiet steps', cleared

    page.goto(base + ('softn/#recall' if guest else 'experiments/recall/'))
    start = ready()
    assert start['version'] == 'Recall 4' and start['typing'] and start['tools'], start
    assert (start['person'], start['colour'], start['step'], start['missing']) == ('Mira', 'teal', 0, 0), start
    assert teach('teal')['step'] == 5
    assert ask('conversation controls', 'teal')['step'] == 11
    erase()

    # Changing a city must preserve the other attributes of the same person.
    send('first person', 'I live in Sydney and work as a chef. What do you remember about me?', '2 facts', facts=2)
    send('first person correction', 'Actually, I moved to Melbourne.')
    send('first person retained', 'What do I do for work?', 'chef')
    send('first person location', 'Where do I live?', 'Melbourne')
    erase()
    send('three attributes', 'Mira lives in Hobart and works as a nurse. She likes tea.', facts=3)
    send('city by pronoun', 'Where does she live?', 'Hobart')
    send('move by pronoun', 'She moved to Perth.')
    send('unchanged job', 'What does she do for work?', 'nurse')
    summary = send('summary after move', 'Tell me about Mira', '3 facts')
    for value in ('Perth', 'tea', 'nurse'):
        assert value in summary['finding'], summary
    assert 'Hobart' not in summary['finding'], summary
    layout()
    send('new preference', 'Actually, Mira likes teal.')
    send('preference by name', 'What does Mira like?', 'teal')
    send('second city', 'Niko lives in Darwin.')
    send('city after other writes', 'Where does Mira live?', 'Perth')
    send('same topic, new person', 'What about Niko?', 'Darwin')
    send('missing attribute', "What is Niko's job?", 'Unknown')
    send('no partial update', 'Mira moved to Oslo and Niko does not like tea.', reject=True)
    send('city after rejection', 'Where does Mira live?', 'Perth')
    send('new attribute', "Mira's favourite book is The Wind in the Willows.")
    long_answer = send('custom topic by pronoun', "What is her favourite book?", 'The Wind in the Willows')
    layout()
    if width < 500:
        page.set_viewport_size({'width': 320, 'height': 920})
        layout()
        page.set_viewport_size({'width': width, 'height': 920})
    reload(long_answer)
    send('conversation context after reload', 'Where does she live?', reject=True)
    send('restored city', 'Where does Mira live?', 'Perth')
    send('restored job', 'What does she do for work?', 'nurse')
    visit()
    send('conversation context after visit', 'Where does she live?', reject=True)
    fourth = send('restored preference', 'What does Mira like?', 'teal')

    start = switch(3)
    assert (start['person'], start['colour'], start['step'], start['missing']) == ('Mira', 'teal', 0, 0), start
    teach('teal')
    ask('default controls', 'teal')
    erase()

    # The explicit question points to the first person, rather than the
    # second person at the end of the preceding two-clause statement.
    send('joined facts and query', 'Zuri likes dragon fruit and Niko prefers sea glass. What does Zuri like?',
         'dragon fruit', facts=2)
    send('pronoun rewrite', 'She now likes mango sorbet.')
    latest = send('pronoun question', 'What do they like?', 'mango sorbet')
    reload(latest)
    send('lost focus on reload', 'What does she like?', reject=True)
    send('second name after reload', 'What does Niko like?', 'sea glass')
    send('first name after reload', 'What does Zuri like?', 'mango sorbet')
    visit()
    send('lost focus on visit', 'What do they like?', reject=True)
    send('explicit query after visit', 'What does Zuri like?', 'mango sorbet')
    send('joined facts', 'Zuri likes mango sorbet and Niko prefers sea glass.', facts=2)
    send('ambiguous reference', 'She likes honey.', reject=True)
    send('atomic rejection', 'Zuri likes tea and Niko does not like coffee.', reject=True)
    send('untouched first fact', 'What does Zuri like?', 'mango sorbet')
    send('unknown person', 'What does Juniper like?', reject=True)
    send('untouched second fact', 'What does Niko like?', 'sea glass')
    send('unicode name', 'Zoë Chen loves blackcurrant lemonade.')
    send('multiword answer', 'What does Zoë Chen like?', 'blackcurrant lemonade')
    layout()
    if width < 500:
        page.set_viewport_size({'width': 320, 'height': 920})
        layout()
        page.set_viewport_size({'width': width, 'height': 920})
    send('third version fact', 'Mira likes peach sorbet.')
    third = send('third version query', 'What does Mira like?', 'peach sorbet')
    assert switch(2)['turns'] == 0
    teach('teal')
    visit()
    reload(ask('after visit', 'teal'))
    for wording in ('plain', 'before', 'after', 'favourite', 'polite'):
        choose('wording', wording)
        ask('wording ' + wording, 'teal')
    choose('wording', 'plain')
    choose('person', 'Theo')
    choose('person', 'Mira')
    teach('orange')
    visit()
    reload(ask('overwrite after visit', 'orange'))
    ask('overwrite after reload', 'orange')
    erase()
    send('colour first', 'Teal is Mira’s favourite colour.')
    send('indirect question', 'Could you remind me which colour Mira likes best?', 'teal')
    send('shifted update', 'Mira now likes orange')
    reload(send('shifted query', 'What does Mira like now?', 'orange'))
    send('US spelling', "What's Mira's favorite color?", 'orange')
    send('negated preference', 'Mira does not like blue', reject=True)
    send('conflicting colours', 'Mira likes blue, teal.', reject=True)
    rejected = send('multiple names', 'Mira likes blue, Theo likes pink.', reject=True)
    reload(rejected)
    current = ask('after rejected turns', 'orange')
    # Old cell vectors are incompatible with the new embeddings. Persist a
    # different answer for the same person and verify isolation both ways.
    assert switch(1)['turns'] == 0
    teach('teal')
    ask('original plain', 'teal')
    choose('wording', 'after')
    assert ask('original shifted')['answer'] in ('likes', 'prefers', 'like', 'prefer')
    assert switch(4)['step'] == fourth['step']
    send('fourth version restored', 'Where does Mira live?', 'Perth')
    assert switch(3)['step'] == third['step']
    send('third version restored', 'What does Mira like?', 'peach sorbet')
    assert switch(2)['step'] == current['step']
    ask('updated after switch', 'orange')
    assert switch(1)['turns'] == 1
    ask('original restored', 'teal')
    erase()
    switch(3)
    send('pronoun after version switch', 'What do they like?', 'peach sorbet')
    switch(2)
    ask('updated after original erase', 'orange')
    press('damage')
    loss = wait('damage', lambda s: 0 < s['missing'] <= 80)
    reload(retry('ask with repair', loss))
    press('repair')
    wait('repair', lambda s: s['missing'] < loss['missing'])
    layout()
    erase()
    press('sample')
    wait('load sample', lambda s: s['step'] == 46 and s['answer'] == 'teal')
    choose('person','Jude')
    press('damage')
    wait('half sample missing', lambda s: s['missing'] == 40)
    damaged = ask('damaged Jude')
    retry('temporary repair for Jude', damaged)
    ask('unchanged Jude', damaged['answer'])
    press('repair')
    wait('repair example facts', lambda s: s['missing'] < 40)
    ask('repaired Jude')
    layout()
    reload(erase())
    switch(1)
    switch(3)
    send('third version after older erases', 'What does Mira like?', 'peach sorbet')
    press('damage')
    loss = wait('damage open memory', lambda s: s['missing'] == 40)
    reload(retry('repair open memory on a copy', loss))
    press('repair')
    wait('repair open memory', lambda s: s['missing'] < loss['missing'])
    layout()
    reload(erase())
    send('forgotten after erase', 'What does Zuri like?', reject=True)
    protection(3, 80)
    switch(4)
    send('conversation after older erases', "What is Mira's favourite book?", 'The Wind in the Willows')
    send('unchanged conversation preference', 'What does Mira like?', 'teal')
    press('damage')
    loss = wait('half of conversation cells missing', lambda s: s['missing'] == 160)
    reload(retry('temporary repair of conversation', loss))
    press('repair')
    wait('repair conversation cells', lambda s: s['missing'] < 160)
    layout()
    reload(erase())
    send('conversation cleared', 'Where does Mira live?', reject=True)
    protection(4, 320)
    if width > 500:
        if guest:
            download(page, '[data-app="recall"] a[download][href*="/recall.softn"]', 'recall.softn')
        elif backend == 'WebAssembly':
            download(page, '#benchmark a[download][href*="/recall.zip"]', 'recall.zip')
    assert not errors, (backend, width, errors[:4])


with sync_playwright() as api:
    browser = api.chromium.launch(channel='chrome', headless=True)
    try:
        for width in (1366, 390):
            for backend in ('WebAssembly', 'JavaScript', 'SoftN'):
                # A fresh ephemeral context keeps all memory writes and resets
                # confined to this one run, including on the production URL.
                context = browser.new_context(viewport={'width': width, 'height': 920},
                                              has_touch=True, reduced_motion='reduce')
                try:
                    exercise(context.new_page(), backend, width)
                    print('Recall', width, backend, 'passed', flush=True)
                finally:
                    context.close()
    finally:
        browser.close()
