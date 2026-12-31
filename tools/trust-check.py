"""Run python tools/trust-check.py [preview-or-live-base-URL] after building."""

import asyncio
from pathlib import Path
from runpy import run_path
from time import monotonic

from playwright.async_api import async_playwright, expect


# Run the existing clarification suite first in each isolated browser context.
# It ends with an erase and reload, which must also clear source history.
clarification = run_path(str(Path(__file__).with_name('clarification-check.py')))


async def check(page, backend, width, errors):
    guest = backend == 'SoftN'
    tag = (backend, width)
    readings = await clarification['check'](page, backend, width, errors)

    async def press(name):
        # Exercise actual pointer/touch events through the SoftN host.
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
        deadline = monotonic() + 15
        while True:
            state = await page.evaluate("""() => {
                const root = window.testRoot || document;
                if (!root.querySelector('#trial[data-ready=yes][aria-busy=false]')) return null;
                const el = id => root.querySelector('#'+id);
                const text = id => el(id).getClientRects().length ? el(id).textContent.trim() : '';
                const overflow = [];
                if (document.documentElement.scrollWidth>innerWidth+1) overflow.push('page');
                for (const id of ['trial','turn','reply','question','answer','finding','trust-status',
                                  'clarify-title','choice-a','choice-b','forget-trust','review']) {
                    const e = el(id);
                    if (!e.getClientRects().length) continue;
                    const r = e.getBoundingClientRect();
                    if (r.left < -1 || r.right > innerWidth+1 || r.width<=0 || r.height<=0 ||
                        (e.clientWidth && e.scrollWidth>e.clientWidth+1)) overflow.push(id);
                }
                return {answer:text('answer'), finding:text('finding'), question:text('question'),
                    turns:Number(text('value1')), reply:text('reply'), input:el('turn').value,
                    title:text('clarify-title'), a:text('choice-a'), b:text('choice-b'),
                    trust:text('trust-status'), forget:text('forget-trust'), overflow};
            }""")
            if errors or monotonic() >= deadline:
                raise AssertionError((tag, reason, state, errors[:4]))
            if state and state['finding'] and matches(state):
                return state
            await page.wait_for_timeout(40)

    async def action(key, turns, answer='—', *, typed=None, person=None, reply=(), rated=None,
                     pair=('mint tea', 'apple pie')):
        if typed:
            await press('turn')
            await page.keyboard.press('Control+A')
            await page.keyboard.insert_text(typed)
            await wait('typing ' + typed, lambda s: s['input'] == typed)
        if key == 'reload':
            await page.reload()
            if guest:
                await page.wait_for_selector('#guest[data-running="recall"]')
                await page.wait_for_function("!!window.testRoot?.querySelector('#trial')")
            else:
                await expect(page.locator('#processor')).to_contain_text(backend)
        elif key != 'start':
            await press(key)

        def matches(s):
            if s['turns'] != turns or (answer is not None and s['answer'] != answer):
                return False
            if typed and (s['input'] or s['question'] != typed):
                return False
            if not all(word in s['reply'] for word in reply):
                return False
            if rated is not None and any((name in s['trust']) != rated for name in ('Sam', 'Zoe')):
                return False
            if person:
                return (person in s['question'] and pair[0] in s['a'] and pair[1] in s['b']
                        and bool(s['title']) and ('Tentative' in s['title']) == (answer != 'Disputed'))
            return not (s['a'] or s['b'] or s['title'])

        state = await wait((typed or key, person, turns, answer, rated), matches)
        assert not state['overflow'], (tag, key, state)
        readings.append(tuple(state[k] for k in ('turns', 'answer', 'question', 'title', 'a', 'b', 'trust')))
        return state

    async def ask(person, turns, answer, rated):
        return await action('send', turns, answer, typed=f'What does {person} like?', rated=rated)

    async def train():
        for index, person in enumerate(('Ivy', 'Lena', 'Nora')):
            await action('disagree', index * 3 + 2, 'Disputed', person=person)
            await action('choice-b', index * 3 + 3, reply=('Confirmed', 'apple pie'))

    # A reload should preserve what was learned from the three choices.
    await action('start', 0, rated=False)
    await train()
    trained = await action('reload', 9, rated=True)
    tentative = await action('disagree', 11, 'apple pie', person='Jude', rated=True)
    assert tentative['trust'] == trained['trust'], (tag, trained, tentative)
    corrected = await action('send', 12, typed='Zoe is right', reply=('Confirmed', 'mint tea'), rated=True)
    assert corrected['trust'] != trained['trust'], (tag, trained, corrected)
    await ask('Jude', 12, 'mint tea', True)
    late = await action('send', 13, typed='Zoe says Jude likes juice.', reply=('kept the confirmed',), rated=True)
    restored = await action('reload', 13, rated=True)
    assert corrected['trust'] == late['trust'] == restored['trust'], (tag, corrected, late, restored)
    assert restored['forget'], (tag, restored)
    await ask('Jude', 13, 'mint tea', True)

    # Removing source history leaves the confirmed answers and their
    # protection intact. A fresh disagreement should ask again.
    await action('forget-trust', 13, None, rated=False)
    await ask('Jude', 13, 'mint tea', False)
    await action('reload', 13, rated=False)
    await ask('Ivy', 13, 'apple pie', False)
    await ask('Jude', 13, 'mint tea', False)
    await action('disagree', 15, 'Disputed', person='Luca')
    await action('choice-b', 16, reply=('Confirmed', 'apple pie'), rated=True)
    await action('erase', 0, rated=False)
    await action('reload', 0, rated=False)
    # Try a different topic and reverse both the report order and values.
    # A policy always picking the second button or apple pie would fail here.
    await train()
    await action('send', 11, 'Disputed', person='Ivy', pair=('Sydney', 'Perth'),
                 typed='Sam says Ivy lives in Sydney. Zoe says Ivy lives in Perth.')
    await action('later', 11, 'Unresolved')
    await action('send', 13, 'pears', person='Jude', pair=('pears', 'grapes'), rated=True,
                 typed='Sam says Jude likes pears. Zoe says Jude likes grapes. What does Jude like?')
    await action('choice-b', 14, reply=('Confirmed', 'grapes'))
    await ask('Jude', 14, 'grapes', True)
    await action('erase', 0, rated=False)
    return readings


async def session(browser, backend, width):
    context = await browser.new_context(viewport={'width': width, 'height': 920},
                                        has_touch=width < 500, reduced_motion='reduce')
    errors = []
    try:
        if backend == 'SoftN':
            await context.route('**/player.js*', clarification['expose'])
        elif backend == 'JavaScript':
            await context.add_init_script('Object.defineProperty(window,"WebAssembly",{value:undefined})')
        page = await context.new_page()
        page.set_default_timeout(15000)
        page.on('pageerror', lambda e: errors.append(str(e)[:240]))
        page.on('console', lambda m: errors.append(m.text[:240]) if m.type == 'error' else None)
        page.on('response', lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
        result = await check(page, backend, width, errors)
        print(backend, width, 'clarification and trust passed', flush=True)
        return result
    except Exception as exc:
        print('Failed', backend, width, errors[:4], str(exc)[:700], flush=True)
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
            print('Tentative answers, overrides and saved history matched in all six contexts.')
        finally:
            await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
