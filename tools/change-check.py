"""Run python tools/change-check.py [preview-or-live-base-URL] after a build."""

import asyncio
from sys import argv
from time import monotonic

from playwright.async_api import async_playwright, expect


base = (argv[1] if len(argv) > 1 else 'http://127.0.0.1:4190').rstrip('/') + '/'


async def expose(route):
    # Use the player's reference to its closed shadow tree for observations.
    # The app, worker, storage, and input events all use the normal paths.
    response = await route.fetch()
    body = (await response.text()).replace(
        'loading.hidden=true;', 'window.testRoot=app.shadowRoot;loading.hidden=true;', 1)
    await route.fulfill(response=response, body=body)


async def check(page, backend, width, errors):
    guest = backend == 'SoftN'
    tag = (backend, width)
    readings = []
    pace = 'Early checks'

    async def press(key):
        if guest:
            await page.wait_for_function("""id => {
                const e = window.testRoot.querySelector('#'+id);
                return e && !e.disabled && e.getClientRects().length;
            }""", arg=key)
            point = await page.evaluate("""async id => {
                const e = window.testRoot.querySelector('#'+id);
                e.scrollIntoView({behavior:'instant',block:'center'});
                await new Promise(requestAnimationFrame);
                const b = e.getBoundingClientRect();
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

    async def snapshot():
        return await page.evaluate("""() => {
            const root = window.testRoot || document;
            if (!root.querySelector('#trial[data-ready=yes][aria-busy=false]')) return null;
            const ids = ['answer','question','reply','finding','value1','choice-a','choice-b',
                'clarify-title','disagree','new-group','later','review','forget-trust',
                'trust-status','trust-name-0','trust-name-1','trust-score-0','trust-score-1',
                'change-status','check-pace'];
            const overflow = [], result = {overflow};
            if (document.documentElement.scrollWidth > innerWidth+1) overflow.push('page');
            for (const id of ids) {
                const e = root.querySelector('#'+id);
                if (!e) throw new Error('Missing #'+id);
                const visible = e.getClientRects().length;
                result[id] = visible ? e.textContent.trim() : '';
                if (!visible) continue;
                const b = e.getBoundingClientRect();
                if (b.left < -1 || b.right > innerWidth+1 || b.width<=0 || b.height<=0 ||
                    (e.clientWidth && e.scrollWidth>e.clientWidth+1)) overflow.push(id);
            }
            return result;
        }""")

    async def action(key, turns, answer='—', *, person=None, change=None, leader=None, confirm=False):
        if key in ('start', 'reload'):
            if key == 'start':
                await page.goto(base + ('softn/#recall' if guest else 'experiments/recall/'))
            else:
                await page.reload()
            if guest:
                await page.wait_for_selector('#guest[data-running="recall"]')
                await page.wait_for_function("!!window.testRoot?.querySelector('#trial')")
            else:
                await expect(page.locator('#processor')).to_contain_text(backend)
        else:
            await press(key)

        def matches(s):
            if not s['finding'] or pace not in s['check-pace'] or s['value1'] != str(turns):
                return False
            if s['answer'] != answer or (change and change not in s['change-status']):
                return False
            if key == 'forget-trust' and s['question'] != 'Source scores reset':
                return False
            if confirm and 'Confirm' not in s['new-group']:
                return False
            if person:
                return (person in s['question'] and 'mint tea' in s['choice-a']
                        and 'apple pie' in s['choice-b'] and s['clarify-title']
                        and ('Tentative' in s['clarify-title']) == (answer != 'Disputed'))
            return not (s['choice-a'] or s['choice-b'] or s['clarify-title'])

        # A ready SoftN frame may still describe the previous button press.
        deadline = monotonic() + 15
        while True:
            state = await snapshot()
            if errors or monotonic() >= deadline:
                raise AssertionError((tag, key, turns, answer, person, pace, change, state, errors[:4]))
            if state and matches(state):
                break
            await page.wait_for_timeout(40)
        assert not state['overflow'], (tag, key, state)
        if leader:
            scores = {state[f'trust-name-{i}']: int(state[f'trust-score-{i}'].split('/')[0])
                      for i in range(2)}
            assert set(scores) == {'Sam', 'Zoe'} and all(n in state['trust-status'] for n in scores), state
            assert scores[leader] > min(scores.values()), (tag, key, leader, scores)
        if key in ('choice-a', 'choice-b'):
            value = 'mint tea' if key == 'choice-a' else 'apple pie'
            assert 'Confirmed' in state['reply'] and value in state['reply'], (tag, key, state)
        readings.append(tuple(state[k] for k in ('question', 'answer', 'value1', 'clarify-title',
                                                  'trust-status', 'change-status', 'check-pace')))
        return state

    async def train():
        for index, name in enumerate(('Ivy', 'Lena', 'Nora')):
            await action('disagree', index * 3 + 2, 'Disputed', person=name)
            state = await action('choice-b', index * 3 + 3, leader='Sam')
        return state['trust-status']

    await action('start', 0)
    trained = await train()
    fourth = await action('disagree', 11, 'apple pie', person='Jude', leader='Sam')
    assert fourth['trust-status'] == trained, (tag, fourth)
    await action('disagree', 13, 'Disputed', person='Luca')
    first = await action('choice-a', 14, change='1 of 3')
    restored = await action('reload', 14, change='1 of 3')
    assert restored['trust-status'] == first['trust-status'], (tag, restored)
    await action('disagree', 16, 'Disputed', person='Hazel')
    await action('choice-a', 17, change='2 of 3')
    await action('disagree', 19, 'Disputed', person='Bea')
    changed = await action('choice-a', 20, change='Lead changed', leader='Zoe')
    full = await action('disagree', 22, 'mint tea', person='Ada', leader='Zoe')
    assert full['new-group'] and not full['disagree'], (tag, full)

    # The first click only requests confirmation. The second clears the
    # eight subjects, keeping the new leader and the outstanding audit.
    await action('new-group', 22, 'mint tea', person='Ada', confirm=True)
    group = await action('new-group', 0, leader='Zoe')
    restored = await action('reload', 0, leader='Zoe')
    assert group['trust-status'] == restored['trust-status'] == changed['trust-status'], (tag, group)
    await action('disagree', 2, 'Disputed', person='Ivy', leader='Zoe')
    deferred = await action('later', 2, 'Unresolved', leader='Zoe')
    assert deferred['review'] and deferred['trust-status'] == group['trust-status'], (tag, deferred)
    await action('review', 2, 'Disputed', person='Ivy')
    await action('choice-a', 3, leader='Zoe')
    for key in ('forget-trust', 'reload'):
        cleared = await action(key, 3)
        assert not cleared['trust-status'] and not cleared['forget-trust'], (tag, cleared)
        assert not any(x in cleared['change-status'] for x in ('Lead changed', '1 of 3', '2 of 3')), cleared

    # Save the alternative pace with an empty board. Neither tentative
    # answer can count as feedback, and the next question must be checked.
    await action('erase', 0)
    pace = 'Fewer checks'
    await action('check-pace', 0)
    await action('reload', 0)
    trained = await train()
    for turns, person in ((11, 'Jude'), (13, 'Luca')):
        offered = await action('disagree', turns, 'apple pie', person=person, leader='Sam')
        assert offered['trust-status'] == trained, (tag, offered)
    await action('disagree', 15, 'Disputed', person='Hazel', leader='Sam')
    await action('choice-b', 16, leader='Sam')
    return readings


async def session(browser, backend, width):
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
        print(backend, width, 'change checks passed', flush=True)
        return result
    except Exception as exc:
        print('Failed', backend, width, errors[:4], str(exc)[:900], flush=True)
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
            print('Leader changes, saved scores and both check schedules matched in six contexts.')
        finally:
            await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
