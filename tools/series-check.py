"""Browser checks for the new series. Usage: python tools/series-check.py URL [minds life matter]."""

from io import BytesIO
from pathlib import Path
from sys import argv
from time import monotonic
from urllib.parse import parse_qs, urlsplit
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright


root = Path(__file__).resolve().parent.parent
site = root / 'site'
base = (argv[1] if len(argv) > 1 else 'http://127.0.0.1:4190').rstrip('/') + '/'
groups = {
    'minds': ['selective', 'transplant', 'distributed', 'sleep', 'adaptive'],
    'life': ['evolution', 'language', 'ecosystem', 'collective', 'civilisation'],
    'matter': ['compression', 'worlds', 'circuits', 'morph', 'repair'],
}
requested = argv[2:] or [g for g, ids in groups.items() if any(
    (site / 'experiments' / k / 'index.html').is_file() for k in ids)]
if not requested or not set(requested) <= groups.keys():
    raise SystemExit('Build at least one series and use group names minds, life or matter.')
errors = []
expected = {}


def expose(route):
    # Keep the actual archive and container runtime unchanged. The host already
    # uses this reference to fit the guest height, even with a closed shadow root.
    response = route.fetch()
    script = response.text().replace(
        'loading.hidden=true;', 'window.testRoot=app.shadowRoot;loading.hidden=true;', 1)
    route.fulfill(response=response, body=script)


def create(browser, width, backend):
    page = browser.new_page(viewport={'width': width, 'height': 920},
                            has_touch=True, reduced_motion='reduce')
    page.set_default_timeout(12000)
    page.on('console', lambda m: errors.append(m.text[:300]) if m.type == 'error' else None)
    page.on('pageerror', lambda e: errors.append(str(e)[:300]))
    page.on('response', lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
    # Exercise the fallback link without writing to the machine's clipboard.
    page.add_init_script('Object.defineProperty(navigator,"clipboard",{value:undefined})')
    if backend == 'SoftN':
        page.route('**/player.js*', expose)
    if backend == 'JavaScript':
        page.add_init_script('Object.defineProperty(window,"WebAssembly",{value:undefined})')
    return page


def layout(page):
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), page.url
    assert not errors, errors[:5]


def snapshot(page):
    return page.evaluate("""() => {
        const root = window.testRoot || document;
        const get = id => root.querySelector('#'+id);
        const text = id => get(id)?.textContent.trim();
        if (!get('trial') || get('trial').getAttribute('aria-busy')==='true' ||
            !text('finding') || !text('legend')) return null;
        return {
            metrics: [0,1,2].map(i=>text('value'+i)),
            step: text('counter'),
            controls: Object.fromEntries(Array.from(root.querySelectorAll('select[id^="set-"]'),
                field=>[field.id.slice(4),field.value])),
        };
    }""")


def check(page, key, phase, guest=False):
    # SoftN publishes guest draws asynchronously. Waiting for the new step alone
    # is insufficient when a preset changes a field but leaves the step unchanged.
    want = expected.get((key, phase))
    deadline = monotonic() + 12
    while True:
        got = snapshot(page)
        if got and (got == want or (want is None and not guest)):
            assert got['controls'] and len(got['metrics']) == 3 and all(got['metrics']), got
            expected[key, phase] = got
            return got
        if monotonic() >= deadline:
            raise AssertionError((page.url, key, phase, 'got', got, 'expected', want, errors[:3]))
        page.wait_for_timeout(50)


def download(page, selector, path):
    with page.expect_download() as result:
        page.locator(selector).click()
    data = Path(result.value.path()).read_bytes()
    assert data == path.read_bytes(), (page.url, path)
    return data


def kit(page, group):
    data = download(page, f'.experiment-text a[download][href$="/{group}.zip"]',
                    site / 'downloads' / (group + '.zip'))
    with ZipFile(BytesIO(data)) as archive:
        assert archive.testzip() is None
        for key in groups[group]:
            assert archive.read(key + '.softn') == (site / 'downloads' / (key + '.softn')).read_bytes()
            assert archive.read(f'experiments/{group}/{key}.csv') == (site / 'data' / (key + '.csv')).read_bytes()


def ready(page):
    page.wait_for_selector('#trial[data-ready="yes"][aria-busy="false"]')


def web(page, group, key, width, backend):
    page.goto(base + 'experiments/' + key + '/')
    ready(page)
    expect(page.locator('#processor')).to_contain_text(backend)
    start = check(page, key, 'start')
    layout(page)
    page.tap('#example')
    ready(page)
    example = check(page, key, 'example')
    assert start != example, (key, 'example did not change anything')
    layout(page)

    if backend == 'WebAssembly':
        page.tap('#share-run')
        link = page.locator('#share-url')
        expect(link).to_be_visible()
        url = link.input_value()
        parts = urlsplit(url)
        assert parts.netloc == urlsplit(page.url).netloc and parts.path == urlsplit(page.url).path
        fields = {**example['controls'], 'step': example['step'].split()[-1]}
        assert parse_qs(parts.query) == {name: [v] for name, v in fields.items()}, (key, url)
        page.goto(url)
        ready(page)
        check(page, key, 'example')
        if width > 500:
            data = download(page, '.experiment-text a[download][href$=".csv"]',
                            site / 'data' / (key + '.csv'))
            assert data == (root / 'experiments' / group / (key + '.csv')).read_bytes()
            if key == groups[group][0]:
                kit(page, group)

    page.tap('#t1')
    ready(page)
    expect(page.locator('#t1')).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('#counter')).to_have_text('Step 1')
    check(page, key, 'one')
    page.tap('#reset')
    ready(page)
    expect(page.locator('#counter')).to_have_text('Step 0')
    check(page, key, 'reset')
    page.tap('#step')
    ready(page)
    check(page, key, 'one')

    for name, current in example['controls'].items():
        field = page.locator('#set-' + name)
        options = field.locator('option').evaluate_all('all=>all.map(o=>o.value)')
        other = next(v for v in options if v != current)
        field.select_option(other)
        ready(page)
        expect(field).to_have_value(other)
        expect(page.locator('#counter')).to_have_text('Step 1')
    check(page, key, 'changed')
    if backend == 'WebAssembly' and width > 500:
        page.tap('#play')
        expect(page.locator('#counter')).not_to_have_text('Step 1')
        if page.locator('#play').text_content() == 'Pause':
            page.tap('#play')
        expect(page.locator('#play')).not_to_have_text('Pause')
    layout(page)


def press_guest(page, name, width):
    xy = page.evaluate("""id=>{
        const el = window.testRoot.querySelector('#'+id);
        el.scrollIntoView({behavior:'instant',block:'center'});
        const b = el.getBoundingClientRect();
        return [b.left+b.width/2,b.top+b.height/2];
    }""", name)
    if width < 500:
        page.touchscreen.tap(*xy)
    else:
        page.mouse.click(*xy)


def portable(page, key, width):
    page.goto(base + 'softn/#' + key)
    page.wait_for_selector(f'#guest[data-running="{key}"]')
    page.wait_for_function("!!window.testRoot?.querySelector('#trial')")
    check(page, key, 'start', guest=True)
    layout(page)
    for action, phase in [('example', 'example'), ('t1', 'one'), ('reset', 'reset'), ('step', 'one')]:
        press_guest(page, action, width)
        check(page, key, phase, guest=True)
    layout(page)
    if width > 500:
        data = download(page, f'[data-app="{key}"] a[download][href$=".softn"]',
                        site / 'downloads' / (key + '.softn'))
        with ZipFile(BytesIO(data)) as archive:
            assert archive.testzip() is None
    page.goto('about:blank')


with sync_playwright() as api:
    browser = api.chromium.launch(channel='chrome', headless=True)
    try:
        for width in [1366, 390]:
            for backend in ['WebAssembly', 'JavaScript', 'SoftN']:
                p = create(browser, width, backend)
                for group in requested:
                    for key in groups[group]:
                        if backend == 'SoftN':
                            portable(p, key, width)
                        else:
                            web(p, group, key, width, backend)
                        print(group, key, width, backend, 'passed', flush=True)
                p.close()
        assert not errors, errors[:5]
    finally:
        browser.close()
