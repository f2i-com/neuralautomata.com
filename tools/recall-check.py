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
                wording: el('wording').value, answer: text('answer'), finding: text('finding'),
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
                              'sample','colour','person','think']) {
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

    def ask(phase):
        before = wait('before asking ' + phase)
        press('ask')
        result = wait(phase, lambda s: s['step'] > before['step'] and s['answer'] not in ('', '—'))
        if phase.startswith('teal'):
            assert result['answer'] == 'teal', (phase, result)
        # Compare predictions across engines without prescribing the learned
        # model's behaviour after an overwrite or missing cells.
        observed = (result['answer'], result['step'])
        reference = expected.setdefault(phase, observed)
        assert reference == observed, (backend, width, phase, observed, reference)
        return result

    def reload(state):
        page.reload()
        restored = ready()
        assert restored['step'] == state['step'], (backend, 'step after reload', state, restored)
        assert restored['missing'] == state['missing'], (backend, 'missing after reload', state, restored)
        return restored

    def erase():
        press('erase')
        return wait('erase local memory', lambda s: s['step'] == s['missing'] == 0)

    page.goto(base + ('softn/#recall' if guest else 'experiments/recall/'))
    start = ready()
    assert (start['person'], start['colour'], start['step'], start['missing']) == ('Mira', 'teal', 0, 0), start
    teach('teal')
    visit()
    reload(ask('teal after visit'))
    ask('teal after reload')
    choose('wording','before')
    ask('teal prefixed')
    choose('wording','after')
    assert ask('trailing word')['answer'] in ('likes','prefers','like','prefer')
    choose('wording','plain')
    ask('teal restored wording')
    choose('person', 'Theo')
    choose('person', 'Mira')
    teach('orange')
    visit()
    reload(ask('orange after visit'))
    ask('orange after reload')
    press('damage')
    loss = wait('damage', lambda s: 0 < s['missing'] <= 80)
    press('think')
    retry = wait('ask with repair', lambda s: s['step'] > loss['step'] and 'First guess' in s['finding'])
    assert retry['missing'] == loss['missing']
    reload(retry)
    press('repair')
    wait('repair', lambda s: s['missing'] < loss['missing'])
    layout()
    erase()
    press('sample')
    sample = wait('load sample', lambda s: s['step'] == 46 and s['answer'] == 'teal')
    choose('person','Jude')
    press('damage')
    wait('half sample missing', lambda s: s['missing'] == 40)
    assert ask('damaged Jude')['answer'] == 'teal'
    press('think')
    after = wait('repair Jude', lambda s: 'First guess' in s['finding'])
    assert after['answer'] == 'blue' and after['missing'] == 40 and after['step'] == sample['step'] + 18, after
    assert ask('unchanged Jude')['answer'] == 'teal'
    press('repair')
    wait('repair example facts', lambda s: s['missing'] < 40)
    assert ask('repaired Jude')['answer'] == 'blue'
    layout()
    reload(erase())
    if width > 500:
        if guest:
            download(page, '[data-app="recall"] a[download][href*="/recall.softn"]', 'recall.softn')
        elif backend == 'WebAssembly':
            download(page, 'a[download][href*="/recall.zip"]', 'recall.zip')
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
