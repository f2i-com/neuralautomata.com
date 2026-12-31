"""Run python tools/recall-labs-check.py [base URL] [lab names] against a built site."""

import asyncio
from io import BytesIO
import json
from pathlib import Path
from sys import argv
from time import monotonic
from zipfile import ZipFile

from playwright.async_api import async_playwright, expect


site = Path(__file__).resolve().parents[1] / 'site'
base = (argv[1] if len(argv) > 1 else 'http://127.0.0.1:4190').rstrip('/') + '/'
labs = ('sleep', 'contradiction', 'forgetting', 'association', 'dreaming')
requested = argv[2:] or labs
if not set(requested) <= set(labs):
    raise SystemExit('Select labs from ' + ', '.join(labs))


async def expose(route):
    # The host already uses this reference to fit the closed shadow tree.
    # Keep the guest package, worker and storage API unchanged.
    response = await route.fetch()
    script = (await response.text()).replace(
        'loading.hidden=true;', 'window.testRoot=app.shadowRoot;loading.hidden=true;', 1)
    await route.fulfill(response=response, body=script)


async def download(page, selector, path=None):
    async with page.expect_download() as started:
        await page.locator(selector).first.click()
    data = (await (await started.value).path()).read_bytes()
    if path:
        assert data == path.read_bytes(), (page.url, selector, path)
    return data


async def check(page, lab, backend, width, errors):
    guest = backend == 'SoftN'
    key = 'recall-' + lab
    tag = (backend, width, key)
    await page.goto(base + ('softn/#' + key if guest else 'experiments/' + key + '/'))
    if guest:
        await page.wait_for_selector(f'#guest[data-running="{key}"]')
        await page.wait_for_function("!!window.testRoot?.querySelector('#trial')")
    else:
        await expect(page.locator('#processor')).to_contain_text(backend, timeout=15000)

    async def snapshot():
        return await page.evaluate("""() => {
            const root = window.testRoot || document;
            const text = id => root.querySelector('#'+id)?.textContent.trim();
            if (!root.querySelector('#trial[data-ready=yes][aria-busy=false]')) return null;
            return Object.fromEntries(['counter','finding','value0','value1','value2','play']
                .map(id=>[id,text(id)]));
        }""")

    async def ready(**want):
        # A guest can briefly report the previous frame while a click travels
        # to the worker. Wait for specific results, then inspect the layout.
        deadline = monotonic() + 15
        while True:
            state = await snapshot()
            if errors or monotonic() >= deadline:
                raise AssertionError((tag, want, state, errors[:4]))
            if state and state.get('finding') and all(state[k] == v for k, v in want.items()):
                return state
            await page.wait_for_timeout(40)

    async def press(name):
        if guest:
            await page.wait_for_function("""id => {
                const el = window.testRoot.querySelector('#'+id);
                return el && !el.disabled && el.getClientRects().length;
            }""", arg=name)
            xy = await page.evaluate("""async id => {
                const el = window.testRoot.querySelector('#'+id);
                el.scrollIntoView({behavior:'instant',block:'center'});
                await new Promise(requestAnimationFrame);
                const r = el.getBoundingClientRect();
                return [r.left+r.width/2, r.top+r.height/2];
            }""", name)
            if width < 500:
                await page.touchscreen.tap(*xy)
            else:
                await page.mouse.click(*xy)
        elif width < 500:
            await page.tap('#' + name)
        else:
            await page.click('#' + name)

    async def layout():
        problems = await page.evaluate("""() => {
            const root = window.testRoot || document, out = [];
            if (document.documentElement.scrollWidth > innerWidth + 1) out.push('page overflow');
            for (const id of ['trial','plot','example','step','play','reset','counter',
                              'finding','value0','value1','value2']) {
                const el = root.querySelector('#'+id);
                if (!el) {out.push([id,'absent']); continue}
                const b = el.getBoundingClientRect();
                if (b.left < -1 || b.right > innerWidth+1 || b.width<=0 || b.height<=0)
                    out.push([id,b.left,b.right,b.height]);
                if (id==='plot' && !(el.width>0 && el.height>0)) out.push('empty canvas');
            }
            return out;
        }""")
        assert not problems and not errors, (tag, problems, errors[:4])

    start = await ready(counter='Step 0')
    await layout()
    if not guest:
        await press('keep')
        await expect(page.locator('#frames')).to_be_visible()
    if lab == 'association':
        assert start['value1'] == '2', (tag, start)
    await press('example')
    if lab == 'sleep':
        example = await ready(value0='lemons', value1='plums', value2='plums')
    elif lab == 'contradiction':
        example = await ready(value1='Disputed', value2='Defer')
        await press('correct')
        await ready(value1='apple pie')
        await press('replay')
        await ready(value0='mint tea', value1='apple pie')
        await press('erase')
        await ready(value1='Unavailable')
    elif lab == 'forgetting':
        example = await ready(counter='Step 16')
        await press('rehearse')
        await ready(value2='1')
    elif lab == 'association':
        example = await ready(value1='1')
        await press('add')
        await ready(value1='2')
    else:
        example = await ready(value0='4 / 4', value1='3 / 4', value2='1')
    await layout()
    if not guest:
        await expect(page.locator('#frames figure:first-child span')).to_have_text('Step 0')
        await press('discard')
        await expect(page.locator('#frames')).to_be_hidden()

    if guest:
        await press('report')
        await page.wait_for_function("""() => {
            const box = window.testRoot.querySelector('#output');
            return box?.getClientRects().length && box.value.startsWith('{');
        }""")
        data = await page.evaluate("window.testRoot.querySelector('#output').value")
    else:
        data = await download(page, '#report')
        if lab == 'contradiction':
            await page.fill('#param-source', 'Private Example')
        await press('share')
        await expect(page.locator('#output')).to_be_visible()
        url = await page.input_value('#output')
        assert '/experiments/' + key + '/' in url and 'Private' not in url, (tag, url)
    report = json.loads(data)
    assert report['schema'] == 1 and report['lab'] == key and report['model'] == 'recall-4-71', tag
    assert isinstance(report['settings'], dict) and report['result'], tag
    await layout()

    def metrics(state):
        return {k: state[k] for k in ('counter', 'value0', 'value1', 'value2')}

    await press('reset')
    await ready(**metrics(start))
    if lab == 'sleep':
        await press('step')
        await ready(counter='Step 1')
    if lab == 'dreaming':
        # Stop replay while the worker has a pending timer. A stale tick
        # must not overwrite the newly reset board.
        await press('play')
        await ready(play='Pause')
        await press('play')
        await page.wait_for_function("""() => (window.testRoot || document)
            .querySelector('#play').textContent.trim() !== 'Pause'""")
        await press('play')
        await ready(play='Pause')
        await press('reset')
        await ready(**metrics(start))
        await page.wait_for_timeout(850)
        await ready(**metrics(start))

    if width > 500 and backend == 'WebAssembly':
        await download(page, f'a[download][href*="/{key}.csv"]', site / 'data' / (key + '.csv'))
        if lab == requested[0]:
            kit = await download(page, 'a[download][href*="/recall-labs.zip"]',
                                 site / 'downloads/recall-labs.zip')
            with ZipFile(BytesIO(kit)) as z:
                assert not z.testzip()
                for name in labs:
                    app = 'recall-' + name + '.softn'
                    assert z.read(app) == (site / 'downloads' / app).read_bytes(), app
                    assert z.read('experiments/recall-labs/' + name + '.mjs')
    if width > 500 and guest:
        app = await download(page, f'[data-app="{key}"] a[download][href*="/{key}.softn"]',
                             site / 'downloads' / (key + '.softn'))
        with ZipFile(BytesIO(app)) as z:
            assert not z.testzip() and json.loads(z.read('manifest.json'))['id'].endswith('.' + key)
    assert not errors, (tag, errors[:4])
    return metrics(start), metrics(example)


async def session(browser, backend, width):
    context = await browser.new_context(viewport={'width': width, 'height': 920},
                                        has_touch=width < 500, reduced_motion='reduce')
    checks = {}
    try:
        if backend == 'SoftN':
            await context.route('**/player.js*', expose)
        elif backend == 'JavaScript':
            await context.add_init_script('Object.defineProperty(window,"WebAssembly",{value:undefined})')
        # Exercise the manual share link without modifying the clipboard.
        await context.add_init_script('Object.defineProperty(navigator,"clipboard",{value:undefined})')
        for lab in requested:
            page = await context.new_page()
            page.set_default_timeout(15000)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)[:240]))
            page.on('console', lambda m: errors.append(m.text[:240]) if m.type == 'error' else None)
            page.on('response', lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
            try:
                checks[lab] = await check(page, lab, backend, width, errors)
                print(backend, width, lab, 'passed', flush=True)
            except Exception as exc:
                print('Failed', backend, width, lab, errors[:4], str(exc)[:320], flush=True)
                raise
            finally:
                await page.close()
        return checks
    finally:
        await context.close()


async def main():
    async with async_playwright() as api:
        browser = await api.chromium.launch(channel='chrome', headless=True)
        try:
            runs = await asyncio.gather(*(session(browser, backend, width)
                                          for width in (1366, 390)
                                          for backend in ('WebAssembly', 'JavaScript', 'SoftN')),
                                        return_exceptions=True)
            for run in runs:
                if isinstance(run, BaseException):
                    raise run
                assert run == runs[0], (run, runs[0])
            print('Initial and example readings matched across all six browser contexts.')
        finally:
            await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
