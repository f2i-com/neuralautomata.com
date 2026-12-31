"""Run the deployed Recall Chat package in headless Chrome, then cut the network.

    python -B tools/chat-check.py --base http://127.0.0.1:4196

Requires Python Playwright, Chrome and an already served site. Uses fresh contexts,
the production player, its normal CSP and the actual bundled weights.
"""
from argparse import ArgumentParser
from time import monotonic
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


# Retain references for assertions only. Leave closed roots closed, including
# the player's own nested root, and interact via the real controls.
PROBE = """
(() => {
  const create = Element.prototype.attachShadow, roots = [];
  Element.prototype.attachShadow = function(options) {
    const root = create.call(this, options);
    roots.push(root);
    return root;
  };
  window.chatRoot = () => roots.find(r => r.host.isConnected && r.getElementById('online'));
  window.chatState = () => {
    const root = chatRoot();
    if (!root?.getElementById('entry')) return {};
    const el = id => root.getElementById(id);
    const text = id => el(id).textContent;
    return {
      online: text('online'), state: text('state'), detail: text('detail'),
      input: parseInt(text('measure')), sample: el('sample').checked,
      entry: el('entry').value, count: text('limit'), welcome: !!el('welcome'),
      running: el('entry').disabled, send: text('send'),
      disabled: [...root.querySelectorAll('[disabled]')].map(x => x.id),
      on: el('on').getAttribute('aria-pressed') === 'true',
      off: el('off').getAttribute('aria-pressed') === 'true',
      messages: [...el('feed').querySelectorAll('.msg')].map(x =>
        [x.firstElementChild.textContent, x.lastElementChild.textContent])
    };
  };
})();
"""

LAYOUT = """
() => {
  const root = chatRoot(), bad = [];
  if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('page');
  const selectors = 'main,header,.chat,.composer,#feed,.msg,.write,textarea,button,aside,.foot';
  for (const el of root.querySelectorAll(selectors)) {
    const r = el.getBoundingClientRect();
    if (!r.width || r.left < -1 || r.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 2)
      bad.push(el.id || el.className || el.tagName);
  }
  const rect = s => root.querySelector(s).getBoundingClientRect();
  if (rect('#entry').right > rect('#send').left) bad.push('composer overlap');
  const a = rect('aside'), c = rect('.chat');
  if (a.left < c.right - 1 && a.top < c.bottom - 1) bad.push('sidebar overlap');
  return bad;
}
"""


def exercise(browser, base, width):
    mobile = width <= 480
    context = browser.new_context(viewport={'width': width, 'height': 800},
                                  is_mobile=mobile, has_touch=mobile, service_workers='block')
    page = context.new_page()
    page.add_init_script(PROBE)
    page.set_default_timeout(10000)
    requests, errors = [], []
    context.on('request', lambda req: requests.append(req.url))
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)

    def wait(predicate, timeout=25):
        deadline = monotonic() + timeout
        while monotonic() < deadline:
            state = page.evaluate('chatState()')
            if errors or state.get('online') == 'Model unavailable':
                raise AssertionError((width, errors, state))
            if state and predicate(state):
                return state
            page.wait_for_timeout(30)
        raise AssertionError((width, 'Timed out', state, errors))

    def control(selector):
        return page.evaluate_handle('s => chatRoot().querySelector(s)', selector).as_element()

    def click(selector):
        control(selector).click()

    def fill(value):
        control('#entry').fill(value)
        return wait(lambda s: s['entry'] == value[:480] and 'send' not in s['disabled'])

    def layout():
        bad = page.evaluate(LAYOUT)
        assert not bad, (width, bad)

    def reset():
        click('#reset')
        s = wait(lambda v: v['welcome'] and not v['messages'] and not v['entry'])
        assert s['on'] and not s['off'] and not s['sample'] and s['input'] == 0, s
        assert {'send', 'retry'} <= set(s['disabled']) and s['count'] == '0 / 480', s

    def complete(n):
        s = wait(lambda v: len(v['messages']) == n and not v['running'])
        reply = s['messages'][-1][1]
        assert 'reply tokens' in s['state'] and reply.strip() and 'retry' not in s['disabled'], s
        assert 0 < s['input'] <= 160 and s['send'].startswith('Send'), s
        return s

    try:
        page.goto(base.rstrip('/') + '/softn/#recall-chat', timeout=90000)
        initial = wait(lambda s: 'On device' in s['online'], timeout=90)
        page.wait_for_load_state('networkidle')
        assert initial['welcome'] and 'send' in initial['disabled'], initial
        assert 'invent facts' in control('.foot').inner_text()
        assert any(urlsplit(u).path.endswith('/recall-chat.softn') for u in requests), requests
        assert all(urlsplit(u).netloc == urlsplit(base).netloc for u in requests if u.startswith('http')), requests
        requests.clear()
        context.set_offline(True)
        layout()

        click('[data-example="plan"]')
        ready = wait(lambda s: len(s['messages']) == 4 and 'send' not in s['disabled'])
        click('#send')
        first = complete(6)
        assert first['messages'][-1][1] == 'You switched to Friday.' and first['input'] == 39, first
        click('#off')
        wait(lambda s: s['off'] and not s['on'])
        click('#retry')
        second = complete(8)
        assert second['messages'][-2][1] == ready['entry']
        assert second['messages'][:6] == first['messages'] and 'history off' in second['messages'][-1][0]
        assert 'Friday' not in second['messages'][-1][1] and second['input'] == 8, second
        layout()
        reset()

        click('#sample')
        wait(lambda s: s['sample'])
        control('#entry').click()
        page.keyboard.type('Hello')
        page.keyboard.press('Shift+Enter')
        page.keyboard.type('How are you?')
        manual = 'Hello\nHow are you?'
        wait(lambda s: s['entry'] == manual and not s['messages'])
        page.keyboard.press('Enter')
        a = complete(2)
        assert a['messages'][0][1] == manual and 'seed 17' in a['messages'][1][0], a
        assert a['entry'] == '' and a['count'] == '0 / 480', a
        click('#retry')
        b = complete(4)
        assert 'seed 18' in b['messages'][-1][0] and b['input'] == a['input'], b
        assert b['messages'][-1][1] != a['messages'][-1][1], b
        fill('Why?')
        click('#send')
        follow = complete(6)
        # 10 prompt + 8 seed-18 reply + 1 separator + 4 follow-up tokens.
        # The retry replaces the seed-17 turn in model context only.
        assert follow['input'] == 23 and 'seed 19' in follow['messages'][-1][0], follow
        reset()

        long = 'The ' * 118 + 'stop'
        fill(long)
        click('#send')
        active = wait(lambda s: s['running'] and s['send'] == 'Stop')
        assert {'reset', 'sample', 'on', 'off', 'retry'} <= set(active['disabled']), active
        click('#send')
        stopped = wait(lambda s: not s['running'] and '[Stopped]' in s['messages'][-1][1])
        assert 'left out' in stopped['state'] and stopped['entry'] == long, stopped
        fill('Hi!')
        click('#send')
        assert complete(4)['input'] == 5, 'Interrupted turn was included in the next prompt'
        fill('I ' * 145 + 'agree.')
        click('#send')
        clipped = complete(6)
        assert clipped['input'] == 160 and 'older tokens' in clipped['detail'], clipped
        layout()
        reset()

        fill('x' * 620)
        click('#send')
        rejected = wait(lambda s: 'shorten' in s['state'])
        assert not rejected['messages'] and rejected['count'] == '480 / 480', rejected
        literal = '<img src="x"> <a> <end> 🍀'
        fill(literal)
        click('#send')
        safe = complete(2)
        assert safe['messages'][0][1] == literal and safe['input'] == 26, safe
        assert page.evaluate("chatRoot().querySelector('#feed img, #feed a') === null")
        layout()
        reset()
        page.wait_for_timeout(150)
        assert not requests and not errors, (requests, errors)
        print(f'{width}px passed. With history “{first["messages"][-1][1]}” '
              f'Without history “{second["messages"][-1][1]}” No requests after loading.', flush=True)
    finally:
        context.close()


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--base', '--site', default='http://127.0.0.1:4196')
    parser.add_argument('--widths', type=int, nargs='+', default=[1366, 390, 320])
    args = parser.parse_args()
    with sync_playwright() as playwright:
        chrome = playwright.chromium.launch(channel='chrome', headless=True)
        try:
            for viewport in args.widths:
                exercise(chrome, args.base, viewport)
        finally:
            chrome.close()
