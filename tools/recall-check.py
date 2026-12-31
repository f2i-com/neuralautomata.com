"""Run python tools/recall-check.py [preview-or-live-base-URL] after building the site."""

from io import BytesIO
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
            assert 'manifest.json' in archive.namelist(), filename
        else:
            assert archive.read('recall.softn') == (site / 'downloads/recall.softn').read_bytes()
            for folder in ('recall', 'phrasing'):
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
                person: el('person').value, colour: el('colour').value,
                wording: el('wording').value, input: el('turn').value, question: text('question'),
                answer: text('answer'), finding: text('finding'), turns: Number(text('value1')),
                version: text('model-name'), typing: !!el('turn').getClientRects().length,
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
                              'sample','colour','person','think','turn','send','wording','question','version']) {
                const e = root.querySelector('#'+id);
                if (!e) {out.push([id,'absent']); continue}
                const b = e.getBoundingClientRect();
                if (b.left < -1 || b.right > innerWidth + 1 || b.width <= 0 || b.height <= 0)
                    out.push([id,b.left,b.right,b.width,b.height]);
                if (id==='plot' && !(e.width>0 && e.height>0)) out.push('empty canvas');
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
        observed = tuple(result[key] for key in ('question', 'answer', 'step', 'turns', 'missing'))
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

    def send(phase, sentence, target=None, reject=False):
        # Exercise the closed shadow guest through actual keyboard input.
        # Automatic value assignment would miss a disconnected input bridge.
        press('turn')
        page.keyboard.press('Control+A')
        page.keyboard.insert_text(sentence)
        before = wait('enter ' + sentence, lambda s: s['input'] == sentence)
        press('send')
        if reject:
            result = wait(phase, lambda s: s['finding'] != before['finding'])
            for key in ('step', 'turns', 'missing'):
                assert result[key] == before[key], (phase, key, before, result)
            return compare(phase, result)
        result = wait(phase, lambda s: s['step'] > before['step'] and
                      (target is None or s['answer'] not in ('', '—')))
        assert result['turns'] == before['turns'] + int(target is None), (phase, before, result)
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
        assert restored['step'] == state['step'], (backend, 'step after reload', state, restored)
        assert restored['missing'] == state['missing'], (backend, 'missing after reload', state, restored)
        assert restored['turns'] == state['turns'], (backend, 'turns after reload', state, restored)
        return restored

    def switch(number):
        press('version')
        return wait('switch to Recall ' + str(number), lambda s:
                    s['version'] == 'Recall ' + str(number) and s['typing'] == (number == 2))

    def erase():
        press('erase')
        return wait('erase local memory', lambda s: s['step'] == s['missing'] == 0)

    page.goto(base + ('softn/#recall' if guest else 'experiments/recall/'))
    start = ready()
    assert (start['person'], start['colour'], start['step'], start['missing']) == ('Mira', 'teal', 0, 0), start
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
    assert switch(2)['step'] == current['step']
    ask('updated after switch', 'orange')
    assert switch(1)['turns'] == 1
    ask('original restored', 'teal')
    erase()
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
