"""Run python tools/clarification-check.py [preview-or-live-base-URL] after a build."""

import asyncio
from sys import argv
from time import monotonic

from playwright.async_api import async_playwright, expect


base = (argv[1] if len(argv) > 1 else 'http://127.0.0.1:4190').rstrip('/') + '/'


async def expose(route):
    # The host uses this reference for measuring the closed shadow tree.
    # Leave SoftN's package, event bridge, worker and storage untouched.
    response = await route.fetch()
    script = (await response.text()).replace(
        'loading.hidden=true;', 'window.testRoot=app.shadowRoot;loading.hidden=true;', 1)
    await route.fulfill(response=response, body=script)


async def check(page, backend, width, errors):
    guest = backend == 'SoftN'
    tag = (backend, width)
    readings = []

    async def loaded():
        if guest:
            await page.wait_for_selector('#guest[data-running="recall"]')
            await page.wait_for_function("!!window.testRoot?.querySelector('#trial')")
        else:
            await expect(page.locator('#processor')).to_contain_text(backend)

    async def press(name):
        if guest:
            await page.wait_for_function("""id => {
                const el = window.testRoot.querySelector('#'+id);
                return el && !el.disabled && el.getClientRects().length;
            }""", arg=name)
            point = await page.evaluate("""async id => {
                const el = window.testRoot.querySelector('#'+id);
                el.scrollIntoView({behavior:'instant',block:'center'});
                await new Promise(requestAnimationFrame);
                const b = el.getBoundingClientRect();
                return [b.left+b.width/2, b.top+b.height/2];
            }""", name)
            if width < 500:
                await page.touchscreen.tap(*point)
            else:
                await page.mouse.click(*point)
        elif width < 500:
            await page.tap('#' + name)
        else:
            await page.click('#' + name)

    async def wait(reason, matches):
        # SoftN may keep displaying the last ready frame until its worker
        # responds. Wait for the outcome of this particular action.
        deadline = monotonic() + 15
        while True:
            state = await page.evaluate("""() => {
                const root = window.testRoot || document;
                if (!root.querySelector('#trial[data-ready=yes][aria-busy=false]')) return null;
                const el = id => root.querySelector('#'+id);
                const text = id => el(id).textContent.trim();
                const shown = id => !!el(id).getClientRects().length;
                return {answer:text('answer'), finding:text('finding'), question:text('question'),
                    turns:Number(text('value1')), reply:shown('reply') ? text('reply') : '',
                    input:el('turn').value, review:shown('review'), version:text('model-name'),
                    choices:['choice-a','choice-b','later'].filter(shown).map(text)};
            }""")
            if errors or monotonic() >= deadline:
                raise AssertionError((tag, reason, state, errors[:4]))
            if state and state['finding'] and matches(state):
                return state
            await page.wait_for_timeout(40)

    async def layout():
        problems = await page.evaluate("""() => {
            const root = window.testRoot || document, out = [];
            if (document.documentElement.scrollWidth > innerWidth+1) out.push('page overflow');
            for (const id of ['trial','turn','send','question','answer','reply','finding',
                              'disagree','profile','choice-a','choice-b','later','review']) {
                const el = root.querySelector('#'+id);
                if (!el) {out.push([id,'missing']);continue}
                if (!el.getClientRects().length &&
                    ['reply','choice-a','choice-b','later','review','disagree'].includes(id)) continue;
                const b = el.getBoundingClientRect();
                if (b.width<=0 || b.height<=0 || b.left < -1 || b.right > innerWidth+1 ||
                    (el.clientWidth && el.scrollWidth>el.clientWidth+1))
                    out.push([id,b.left,b.right,b.height,el.scrollWidth,el.clientWidth]);
            }
            return out;
        }""")
        assert not problems and not errors, (tag, problems, errors[:4])

    async def action(name, turns, answer='—', *words, pair=None, review=False, typed=None):
        if typed:
            await press('turn')
            await page.keyboard.press('Control+A')
            await page.keyboard.insert_text(typed)
            await wait('typing ' + typed, lambda s: s['input'] == typed)
        if name == 'reload':
            await page.reload()
            await loaded()
        elif name != 'start':
            await press(name)

        def matches(s):
            if s['turns'] != turns or s['answer'] != answer or s['version'] != 'Recall 4':
                return False
            if typed and (s['input'] or s['question'] != typed):
                return False
            if not all(word in s['reply'] for word in words):
                return False
            if pair:
                return len(s['choices']) == 3 and all(
                    word in label for word, label in zip(pair, s['choices']))
            return not s['choices'] and s['review'] == review

        result = await wait((typed or name, turns, answer, words, pair, review), matches)
        readings.append(tuple(result[k] for k in ('turns', 'answer', 'question', 'reply', 'choices')))
        await layout()
        return result

    async def send(text, *args, **kwargs):
        return await action('send', *args, typed=text, **kwargs)

    await page.goto(base + ('softn/#recall' if guest else 'experiments/recall/'))
    await loaded()
    await action('start', 0)
    preference = ('mint tea', 'apple pie')
    city = ('Hobart', 'Perth')
    await action('disagree', 2, 'Disputed', 'Zoe', 'Sam', 'Ivy', '?', pair=preference)
    await action('later', 2, 'Unresolved', review=True)
    await send('Ivy works as a nurse.', 3, '—', 'nurse', review=True)
    await action('profile', 3, 'Disputed', 'nurse', 'Ivy', pair=preference)
    await send('Zoe says Ivy lives in Hobart but Sam says Ivy lives in Perth.',
               5, 'Disputed', 'Zoe', 'Sam', pair=city)
    await action('later', 5, 'Unresolved', review=True)
    await action('reload', 5, review=True)
    await action('review', 5, 'Disputed', 'Zoe', 'Sam', pair=preference)
    await action('choice-a', 6, '—', 'Confirmed', 'mint tea', review=True)
    await action('review', 6, 'Disputed', 'Zoe', 'Sam', pair=city)
    await action('choice-b', 7, '—', 'Confirmed', 'Perth')
    await action('reload', 7)
    await send('Zoe says Ivy lives in Hobart.', 8, '—', 'kept the confirmed')
    summary = await action('profile', 8, '3 facts', 'Perth', 'mint tea', 'nurse')
    assert not any(word in summary['reply'] for word in ('Hobart', 'apple pie')), (tag, summary)

    await send('Sam says Niko likes red. Zoe says Niko likes blue.',
               10, 'Disputed', 'Niko', pair=('red', 'blue'))
    await send('the second one', 11, '—', 'Confirmed', 'blue')
    await send('What does Niko like?', 11, 'blue')
    await send('Actually, Niko likes gold.', 12, '—', 'Confirmed', 'gold')
    await action('reload', 12)
    await send('Sam says Niko likes red.', 13, '—', 'kept the confirmed')
    await send('What does Niko like?', 13, 'gold')
    await send('What does Ivy like?', 13, 'mint tea')
    # Erase with an open question to catch stale review buttons on reload.
    await send('Sam says Ivy works as a chef.', 14, 'Disputed', pair=('nurse', 'chef'))
    await action('erase', 0)
    await action('reload', 0)
    return readings


async def session(browser, backend, width):
    # All writes (including Clear memory on production) use a fresh sandbox.
    context = await browser.new_context(viewport={'width': width, 'height': 920},
                                        has_touch=width < 500, reduced_motion='reduce')
    errors = []
    try:
        if backend == 'SoftN':
            await context.route('**/player.js*', expose)
        elif backend == 'JavaScript':
            await context.add_init_script('Object.defineProperty(window,"WebAssembly",{value:undefined})')
        page = await context.new_page()
        page.set_default_timeout(15000)
        page.on('pageerror', lambda e: errors.append(str(e)[:240]))
        page.on('console', lambda m: errors.append(m.text[:240]) if m.type == 'error' else None)
        page.on('response', lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
        result = await check(page, backend, width, errors)
        print(backend, width, 'passed', flush=True)
        return result
    except Exception as exc:
        print('Failed', backend, width, errors[:4], str(exc)[:500], flush=True)
        raise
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
                for phase, (actual, expected) in enumerate(zip(run, runs[0], strict=True)):
                    assert actual == expected, (phase, actual, expected)
            print('Clarifications, saved corrections and cleared memory matched in all six contexts.')
        finally:
            await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
