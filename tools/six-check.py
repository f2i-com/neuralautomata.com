"""Exercise the real Recall 6 archive in the site's SoftN runtime.

Run after npm run build and npm start -- 4198
    python -B tools/six-check.py --base http://127.0.0.1:4198 --output ../recall6-work/player

Requires Python Playwright and installed Chrome. psutil optionally measures
aggregate browser process RSS. Uses only fresh local contexts and fictional inputs.
"""
import argparse
import hashlib
import json
import math
import os
import platform
import re
import runpy
import statistics
import subprocess
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
# The later players share this offline matrix, plus their own model and
# conversation probes. Running this file directly tests the original.
THREAD_CHECK = globals().get('check_six_three_conversation')
PROFILE_CHECK = THREAD_CHECK or globals().get('check_six_two_conversation')
FIVE=globals().get('check_six_five_edition')
EXPERIMENT_CHECK = FIVE or globals().get('check_six_four_conversation')
CHAT_CHECK = EXPERIMENT_CHECK or PROFILE_CHECK or globals().get('check_six_one_conversation')
VERSION = 5 if FIVE else 4 if EXPERIMENT_CHECK else 3 if THREAD_CHECK else 2 if PROFILE_CHECK else 1 if CHAT_CHECK else 0
SLUG = ('recall-six', 'recall-six-one', 'recall-six-two', 'recall-six-three', 'recall-six-four','recall-six-five')[VERSION]
if FIVE in ['large','ternary']:SLUG+='-'+FIVE
DECODER=ROOT/(f'experiments/recall-six/v65/{FIVE}/recall.wasm' if FIVE in ['large','ternary'] else 'experiments/recall-chat/native/recall.wasm')
PACKAGE = ROOT / f'site/downloads/{SLUG}.softn'
QUESTION = 'Where does Mira’s friend live?'
NAMESPACE = f'softn-v2:com.neuralautomata.{SLUG}:'
PROBE = runpy.run_path(str(ROOT / 'tools/chat-check.py'))['PROBE']
# Observe guest writes from the outside. Aborting a host IDB transaction tests
# whether the guest keeps its last valid state until the host confirms a save.
PROBE += """
(() => {
  window.sixWrites = [];
  for (const op of ['put','delete']) {
    const fn = IDBObjectStore.prototype[op];
    IDBObjectStore.prototype[op] = function (...args) {
      const key = args.at(-1);
      if (this.name==='idb' && Array.isArray(key) && /^softn-v2:/.test(key[0]) && /^[sp]\\[/.test(key[1])) {
        sixWrites.push(key);
        if (window.refuseWrite) {
          this.transaction.abort();
          throw new DOMException('Storage full','QuotaExceededError');
        }
      }
      return fn.apply(this,args);
    };
  }
})();
"""
STATE = """
() => {
  const r=chatRoot();
  if (!r?.querySelector('#state')) return {};
  const el=s=>r.querySelector(s), txt=s=>el(s)?.textContent;
  return {
    online:txt('#online'), scope:txt('#scope'), notice:txt('#notice'), mode:el('[aria-pressed=true]')?.dataset.mode,
    pending:txt('#pending'), facts:[...r.querySelectorAll('#facts .fact')].map(n=>n.innerText).join(' '), state:txt('#state'), entry:el('#entry').value,
    snapshot:el('#snapshot').value, limit:txt('#limit'), count:txt('#count'),
    active:!el('#progress').hidden, busy:el('#entry').disabled,
    disabled:[...r.querySelectorAll('button:disabled')].map(b=>b.id||b.dataset.mode),
    writes:sixWrites.length, results:[...r.querySelectorAll('[data-result]')].map(card=>({
      mode:card.dataset.result, status:card.dataset.status||card.querySelector('small').textContent,
      origin:card.querySelector('small').textContent, raw:card.querySelector('.raw')?.textContent,
      checked:card.querySelector('.checked')?.textContent??(card.querySelector('small').textContent==='Generated · checked'?card.querySelector('.raw').textContent:null),
      evidence:card.querySelector('.evidence')?.textContent, path:card.querySelector('.path')?.textContent,
      input:[...card.querySelectorAll('pre')].map(n=>n.textContent), ms:Number(card.dataset.ms)
    }))
  };
}
"""
LAYOUT = """
() => {
  const r=chatRoot(), bad=[];
  if(document.documentElement.scrollWidth>innerWidth+1) bad.push('page');
  for (const node of r.querySelectorAll('main,header,aside,.row,button,textarea,details,summary,pre,.answer,.composer,#feed,#pending,#facts')) {
    const rect=node.getBoundingClientRect();
    if(!rect.width||node.closest('details:not([open])')&&!node.matches('summary,details'))continue;
    if(rect.left< -1 || rect.right>innerWidth+1 || node.scrollWidth>node.clientWidth+2)
      bad.push([node.id||node.className||node.tagName,node.scrollWidth,node.clientWidth]);
    if(node.matches('button,summary')&&!node.innerText.trim())bad.push('missing name');
    if(node.matches('textarea')&&!r.querySelector('label[for="'+node.id+'"]'))bad.push('missing label');
    if(parseFloat(getComputedStyle(node).animationDuration)>0)bad.push('animation');
  }
  return bad;
}
"""
# Exercise importing raw file bytes through the supported SoftN API. This uses
# the same runtime and CSP as the preview, with no custom resolver or app ID.
IMPORT = """
async () => {
  const {mountSoftNContainer}=await import('./runtime/softn.js');
  const source=await document.querySelector('#bundle').files[0].arrayBuffer();
  document.querySelector('[data-catalogue]').hidden=true;
  document.querySelector('#active-project').hidden=false;
  document.querySelector('#loading').hidden=true;
  const host=document.getElementById('guest');
  const app=await mountSoftNContainer(host,{source,runtimeUrl:new URL('runtime/',location.href).href});
  host.dataset.tier=app.engineTier;
}
"""

def sha(data):
    return hashlib.sha256(data).hexdigest()


def package_checks():
    digest = sha(PACKAGE.read_bytes())
    assert PACKAGE.stat().st_size <= 64 * 1024**2
    with zipfile.ZipFile(PACKAGE) as bundle:
        files = bundle.namelist()
        assert len(set(files)) == len(files)
        spec = json.loads(bundle.read('manifest.json'))
        assert spec['id'] == 'com.neuralautomata.'+SLUG and spec['engine'] == 2
        assert set(files) == {'manifest.json', 'permission.json', *sum(spec['files'].values(), [])}
        assert json.loads(bundle.read('permission.json')) == {'permissions': {}}
        assert [p for p in files if p.endswith(('.wasm', '.bin'))] == ['recall.bin', 'recall.wasm']
        assert not any(re.search(r'(train|eval|\.jsonl|reference)', p) for p in files)
        packed = json.loads((ROOT / 'public/data/recall-chat.json').read_bytes())['quantized']['packed']
        if CHAT_CHECK:
            selected = json.loads((ROOT / f'experiments/recall-six/v6{VERSION}/writer.json').read_bytes())['sha256']
            assert packed != selected and spec['name'] == f'Recall 6.{VERSION}'
            packed = selected
        assert sha(bundle.read('recall.bin')) == packed
        assert bundle.read('recall.wasm') == (ROOT / 'experiments/recall-chat/native/recall.wasm').read_bytes()
    page = (ROOT / 'site/softn/index.html').read_text(encoding='utf8')
    assert f'{SLUG}.softn?v={digest[:16]}' in page
    return {'sha256': digest, 'bytes': PACKAGE.stat().st_size, 'packed': packed}


def chrome_memory():
    try:
        import psutil
        children = psutil.Process().children(recursive=True)
        rows = [p.memory_info().rss for p in children if p.name().lower() in ('chrome', 'chrome.exe', 'chromium')]
        return sum(rows) or None
    except Exception:
        return None


class Player:
    def __init__(self, browser, base, width, imported=False, fault=None):
        self.width, self.base, self.imported = width, base.rstrip('/'), imported
        self.context = browser.new_context(viewport={'width': width, 'height': 840},
                                           is_mobile=width < 500, has_touch=width < 500,
                                           reduced_motion='reduce', service_workers='block')
        self.page = p = self.context.new_page()
        p.add_init_script(PROBE)
        if fault == 'simd':
            size = DECODER.stat().st_size
            p.add_init_script("""
              const compile=WebAssembly.compile;
              WebAssembly.compile=async function(bytes,...rest){
                if (bytes?.byteLength===SIZE) {
                  window.rejectedDecoder=true;
                  throw new WebAssembly.CompileError('SIMD unavailable');
                }
                return compile.call(WebAssembly,bytes,...rest);
              };
            """.replace('SIZE', str(size)))
        if fault == 'storage':
            p.add_init_script('window.refuseWrite=true')
        self.requests, self.errors, self.responses = [], [], []
        self.context.on('request', lambda req: self.requests.append(req.url))
        p.on('response', lambda res: self.responses.append(res) if PACKAGE.name in res.url else None)
        p.on('pageerror', lambda e: self.errors.append(str(e)))
        p.on('console', lambda m: self.errors.append(m.text[:250]) if m.type == 'error' else None)
        p.set_default_timeout(10000)
        self.open()
        self.initial_cold = self.cold

    def open(self, reload=False):
        p = self.page
        self.online()
        self.responses.clear()
        at = time.perf_counter()
        if reload:
            p.reload(timeout=90000)
        else:
            p.goto(self.base + '/softn/' + ('' if self.imported else '#'+SLUG), timeout=90000)
        if self.imported:
            p.evaluate("""()=>{let input=document.createElement('input');input.type='file';
              input.id='bundle';document.body.append(input)}""")
            p.locator('#bundle').set_input_files(str(PACKAGE))
            p.evaluate(IMPORT)
        self.ready = self.wait(lambda s: 'On device' in s['online'] or 'unavailable' in s['online'], 90)
        self.cold = round((time.perf_counter() - at) * 1000, 1)
        p.wait_for_load_state('networkidle')
        assert not self.errors, self.errors
        assert all(urlsplit(r).netloc == urlsplit(self.base).netloc for r in self.requests if r.startswith('http'))
        if self.imported:
            assert not self.responses
        else:
            assert len(self.responses) == 1
            if not reload:
                with urlopen(self.responses[0].url) as stream:
                    assert sha(stream.read()) == sha(PACKAGE.read_bytes())
            assert p.locator(f'[data-app={SLUG}] a[download]').evaluate('a=>a.href') == self.responses[0].url
        self.tier = p.locator('#guest').get_attribute('data-tier')
        self.requests.clear()
        self.context.set_offline(True)

    def online(self):
        self.context.set_offline(False)

    def close(self):
        self.page.wait_for_timeout(100)
        assert not self.requests and not self.errors, (self.requests, self.errors)
        self.context.close()

    def wait(self, condition, timeout=30):
        until = time.monotonic() + timeout
        while time.monotonic() < until:
            s = self.page.evaluate(STATE)
            if s and condition(s):
                return s
            self.page.wait_for_timeout(20)
        raise AssertionError((self.width, self.errors, str(s)[:1800]))

    def control(self, selector):
        return self.page.wait_for_function('s=>chatRoot().querySelector(s)', arg=selector).as_element()

    def click(self, selector):
        self.control(selector).click()

    def fill(self, value):
        self.control('#entry').fill(value)
        return self.wait(lambda s: s['entry'] == value and 'send' not in s['disabled'])

    def check(self):
        bad = self.page.evaluate(LAYOUT)
        assert not (bad or self.errors or self.requests), (self.width, bad, self.errors, self.requests)
        if not self.imported:
            assert self.page.evaluate('base=>sixWrites.every(key=>key[0]===base)', NAMESPACE)

    def reset(self):
        self.click('#reset')
        return self.wait(lambda s: not s['entry'] and not s['busy'] and 'chats cleared' in s['state'] and not s['results'])

    def review(self, text):
        self.fill(text)
        self.click('#review')
        return self.wait(lambda s: s['pending'] and text.split('.')[0] in s['pending'])

    def approve(self, expected):
        self.click('#pending button.primary')
        return self.wait(lambda s: expected in s['facts'] and not s['busy'] and not s['pending'])

    def complete(self, compare=False):
        n = 4 if compare else 1
        result = self.wait(lambda s: len(s['results']) == n and not s['busy'] and
                           all((row['status']=='ok' if CHAT_CHECK else row.get('checked')) for row in s['results']))
        assert all(r['status'] == ('ok' if CHAT_CHECK else 'Generated · ok') for r in result['results']), result
        return result

    def clear(self):
        self.click('#clear')
        self.click('#confirm .danger')
        self.wait(lambda s: 'Workspace cleared' in s['notice'] and not s['busy'] and
                  not s['snapshot'] and not s['facts'] and not s['results'])

    def mode(self, value):
        self.click('[data-mode=' + value + ']')
        self.wait(lambda s: s['mode'] == value)

    def snapshot(self):
        if not self.control('#export').is_visible():
            self.click('aside summary')
        self.click('#export')
        return self.wait(lambda s: s['snapshot'])['snapshot']


def measure(row):
    raw = row['input']
    lookup, first, generation = map(float, re.findall(r'(\d+\.\d+) ms', raw[-1]))
    count = int(re.search(r'(\d+) reply tokens', raw[-2])[1])
    return dict(mode=row['mode'], input_tokens=len(raw[1].split()), reply_tokens=count,
                first_ms=first, lookup_ms=lookup, generation_ms=generation, turn_ms=row['ms'],
                tokens_per_second=round(count*1000/generation, 2))


def exercise(player, output):
    x = player
    p = x.page
    width = x.width
    session = ('import-' if x.imported else 'preview-') + str(width)
    print('Testing', session, 'ready', x.ready['online'], x.cold, 'ms', flush=True)
    assert x.ready['mode'] == ('D' if CHAT_CHECK else 'A') and 'Local' in x.ready['scope'] and not x.ready['facts']
    x.check()
    cdp = x.context.new_cdp_session(p)
    tree = cdp.send('Accessibility.getFullAXTree')['nodes']
    names = {(node['role']['value'], node.get('name', {}).get('value')) for node in tree}
    cdp.detach()
    assert ('textbox', 'Your message') in names
    for label in ('New chat', 'A Transformer', 'B Memory', 'C Graph', 'D Combined',
                  'Compare all 4', 'Send', 'Review facts', 'Replay', 'Clear workspace'):
        assert ('button', label) in names
    if output:
        p.screenshot(path=output / (session + '.png'), full_page=True)
    conversation = CHAT_CHECK(x, session, output) if CHAT_CHECK else []
    if width == 1366:
        for n in (159,160,161):
            text = ('I ' * (n-2)).strip()
            x.control('#entry').fill(text)
            state = x.wait(lambda s: s['limit'].startswith(str(n)+' /'))
            assert ('send' in state['disabled']) == (n > 160)
            assert ('compare' in state['disabled']) == (n > 160)
        x.reset()
    p.evaluate("localStorage.setItem('softn-v2:com.neuralautomata.recall:ls:test','keep')")
    x.control('[data-mode=A]').focus()
    p.keyboard.press('Tab')
    focused = p.evaluate("""()=>{const b=chatRoot().activeElement;
        return [b?.dataset?.mode,b&&getComputedStyle(b).outlineStyle]}""")
    assert focused == ['B','solid'], focused
    p.keyboard.press('Enter')
    x.wait(lambda s: s['mode'] == 'B')
    x.mode('A')
    x.fill('Hello.')
    p.keyboard.press('Enter')
    assert x.complete()['writes'] == x.ready['writes']
    x.reset()
    x.click('[data-example=friend]')
    x.wait(lambda s: 'Mira' in s['entry'])
    x.click('#review')
    pending = x.wait(lambda s: 'Perth.' in s['pending'])
    assert not pending['facts'] and pending['writes'] == x.ready['writes'] and 'Mira' in pending['pending']
    x.check()
    x.approve('Perth')
    before = x.wait(lambda s: 'Hobart' in s['entry'])
    if width == 1366:
        x.mode('D')
        x.fill(QUESTION)
        x.click('#send')
        check_before = x.complete()['results'][0]
        assert 'Perth' in check_before['checked']
        x.fill('Actually, Leo lives in Hobart.')
    else:
        check_before = None
    x.click('#review')
    correction = x.wait(lambda s: 'Correction' in s['pending'])
    assert 'Perth' in correction['pending'] and 'Hobart' in correction['pending']
    after = x.approve('Hobart')
    assert 'Perth' not in after['facts']
    if width == 1366:
        x.reset()
        x.fill(QUESTION)
    else:
        x.click('#guide button')
    x.wait(lambda s: s['entry'] == QUESTION)
    x.click('#compare')
    compared = x.complete(True)
    assert compared['writes'] == after['writes']
    a,b,c,d = compared['results']
    assert [row['mode'] for row in (a,b,c,d)] == list('ABCD')
    assert a['input'][1] == b['input'][1] == c['input'][1]
    assert a['raw'] == b['raw'] == c['raw']
    assert a['checked'] == b['checked'] == 'Unavailable' and 'Missing friend' in c['checked']
    assert d['path'] == 'Mira → friend → Leo → city → Hobart' and d['checked'] == 'Leo lives in Hobart.', d
    assert all('Perth' not in str(row) for row in (a,b,c,d))
    assert 'rank 1 · r1' in d['input'][8] and 'rank 1 · r2' in d['input'][8]
    assert 'Hobart' not in a['input'][0] and 'Hobart' not in b['input'][0] and 'Hobart' not in c['input'][0]
    rss = chrome_memory()
    x.check()
    if output:
        p.screenshot(path=output / (session + '-compare.png'), full_page=True)
    x.click('[data-result=D] summary')
    x.check()
    x.click('[data-result=D] summary')
    x.click('#retry')
    x.wait(lambda s: s['active'])
    replay = x.complete(True)
    assert replay['writes'] == after['writes']
    for one, two in zip(compared['results'], replay['results']):
        assert one['input'][:-1] == two['input'][:-1] and one['raw'] == two['raw']
    x.mode('B')
    x.fill('Where does Leo live?')
    x.click('#send')
    assert x.complete()['results'][0]['checked'] == 'Leo lives in Hobart.'
    x.reset()
    x.mode('D')
    x.review('Jo says Leo lives in Sydney.')
    assert not x.control('#pending input').is_checked()
    x.fill(QUESTION)
    x.click('#send')
    blocked = x.complete()
    assert 'review' in blocked['results'][0]['checked'].lower()
    assert blocked['writes'] == after['writes']
    x.click('#pending button:last-child')
    x.wait(lambda s: 'unchanged' in s['notice'] and 'Sydney' not in s['facts'])
    x.reset()
    x.fill('Tell me a long story about a fox.' if width == 1366 else 'The ' * 110 + 'writer.')
    x.click('#compare')
    x.wait(lambda s: s['active'])
    x.click('#stop')
    stopped = x.wait(lambda s: not s['busy'] and 'Stopped' in s['state'])
    assert 'retry' not in stopped['disabled'] and stopped['writes'] == after['writes']
    if width == 1366:
        x.click('#retry')
        x.wait(lambda s: s['active'])
        completed = x.complete(True)
        assert completed['writes'] == after['writes']
        assert p.evaluate("chatRoot().querySelectorAll('#feed .question').length") == 1
    x.reset()
    x.click('[data-example=plan]')
    x.wait(lambda s: 'Monday' in s['entry'])
    x.click('#send')
    assert 'Monday' in x.complete()['results'][0]['checked']
    assert 'Hobart' in x.reset()['facts']
    exported = x.snapshot()
    assert 'Hobart' in exported and 'Perth' not in exported and 'Sydney' not in exported
    x.control('#snapshot').fill(exported.replace('Hobart', 'Bendigo'))
    x.click('#import')
    x.wait(lambda s: 'Invalid snapshot' in s['notice'] and 'Hobart' in s['facts'])
    x.check()
    # Set the network back online only to reload the host and archive.
    x.open(reload=True)
    assert 'Hobart' in x.ready['facts'] and not x.ready['entry'] and not x.ready['results']
    x.click('[aria-label="Forget Leo city"]')
    x.click('#confirm .danger')
    gone = x.wait(lambda s: 'forgotten' in s['notice'] and not s['busy'])
    assert 'Hobart' not in gone['facts'] and 'Mira' in gone['facts']
    x.click('#sleep')
    x.wait(lambda s: 'Sleep finished' in s['notice'] and not s['busy'])
    assert 'Hobart' not in x.snapshot()
    x.check()
    x.open(reload=True)
    assert 'Hobart' not in x.ready['facts'] and 'Mira' in x.ready['facts']
    x.mode('D')
    x.fill(QUESTION)
    x.click('#send')
    assert 'Missing city' in x.complete()['results'][0]['checked']
    x.click('aside summary')
    x.control('#snapshot').fill(exported)
    x.click('#import')
    x.wait(lambda s: 'Snapshot validated' in s['notice'])
    x.click('#restore button')
    x.wait(lambda s: 'Hobart' in s['facts'] and not s['busy'])
    x.clear()
    x.check()
    x.open(reload=True)
    assert not x.ready['facts'] and 'Damaged' not in x.ready['scope']
    assert p.evaluate("localStorage.getItem('softn-v2:com.neuralautomata.recall:ls:test')") == 'keep'
    x.close()
    print('Passed', session, 'offline teach, correction, compare, replay, stop, reload, forget, sleep and clear', flush=True)
    return dict(session=session, tier=x.tier, cold_ms=x.initial_cold, browser_rss_bytes=rss, conversation=conversation, before=before['facts'], before_answer=check_before, after=after['facts'],
                question=QUESTION, results=compared['results'], timings=list(map(measure, compared['results'])))


def faults(browser, base):
    x = Player(browser, base, 390, fault='simd')
    assert x.page.evaluate('window.rejectedDecoder') and 'SIMD' in x.ready['state']
    assert {'A', 'B', 'C', 'D', 'send', 'compare', 'retry'} <= set(x.ready['disabled'])
    x.close()
    x = Player(browser, base, 390, fault='storage')
    assert 'Temporary' in x.ready['scope']
    x.review('Leo lives in Perth.')
    x.approve('Perth')
    data = x.snapshot()
    x.clear()
    x.control('#snapshot').fill(data)
    x.click('#import')
    x.wait(lambda s: 'Snapshot validated' in s['notice'])
    x.click('#restore button')
    x.wait(lambda s: 'Perth' in s['facts'] and not s['busy'])
    x.check()
    x.close()
    x = Player(browser, base, 390)
    x.review('Leo lives in Perth.')
    x.approve('Perth')
    x.page.evaluate('window.refuseWrite=true')
    x.review('Actually, Leo lives in Hobart.')
    x.click('#pending button.primary')
    failed = x.wait(lambda s: 'Storage failed' in s['notice'] and not s['busy'])
    assert 'Hobart' in failed['pending'] and 'Perth' in failed['facts'] and 'Hobart' not in failed['facts']
    x.check()
    x.open(reload=True)
    assert 'Perth' in x.ready['facts'] and 'Hobart' not in x.ready['facts']
    x.review('Actually, Leo lives in Hobart.')
    x.approve('Hobart')
    # Damage only the live record of this test context, keeping its old checksum.
    assert x.page.evaluate("""base=>new Promise((resolve,reject)=>{
      const req=indexedDB.open('softn-container');
      req.onsuccess=()=>{
        const tx=req.result.transaction('idb','readwrite'),store=tx.objectStore('idb');
        const read=store.openCursor();let edited=false;
        read.onsuccess=()=>{
          const cursor=read.result;
          if(!cursor)return;
          if(cursor.key[0]===base&&String(cursor.value).includes('Hobart')){
            cursor.update(cursor.value.replaceAll('Hobart','Sydney'));edited=true;
          }
          cursor.continue();
        };
        tx.oncomplete=()=>resolve(edited);
        tx.onabort=()=>reject(tx.error);
      };
    })""", NAMESPACE)
    x.open(reload=True)
    assert 'Damaged' in x.ready['scope'] and {'B','D','compare'} <= set(x.ready['disabled'])
    x.clear()
    x.open(reload=True)
    assert not x.ready['facts'] and 'Local' in x.ready['scope']
    x.close()
    print('Passed simulated SIMD rejection, temporary memory, host save failure, rollback and corrupt snapshot', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', default='http://127.0.0.1:4198')
    parser.add_argument('--widths', type=int, nargs='+', default=[1366,390,320])
    parser.add_argument('--jobs', type=int, choices=range(1,6), default=1,
                        help='Run independent browser sessions concurrently. Use 1 for timing measurements.')
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    if urlsplit(args.base).hostname not in ('127.0.0.1','localhost','::1'):
        parser.error('Use a local preview.')
    if args.output:
        args.output.mkdir(exist_ok=True, parents=True)
    spec = ROOT / 'experiments/recall-chat/native/recall.wasm'
    wasm_memory = int(subprocess.check_output(['node', '-e',
        "const wasm=new WebAssembly.Module(require('fs').readFileSync(process.argv[1]));"
        "console.log(new WebAssembly.Instance(wasm).exports.memory.buffer.byteLength)", str(spec)]))
    assert wasm_memory == 214499328 and wasm_memory <= 256 * 1024**2
    report = dict(package=package_checks(), platform=platform.platform(), wasm_bytes=wasm_memory,
                  cpu=platform.processor(), threads=os.cpu_count(), sessions=[])
    def session(job):
        # Every thread gets its own Playwright connection, Chrome and storage.
        with sync_playwright() as api:
            browser = api.chromium.launch(channel='chrome', headless=True)
            try:
                if job is None:
                    faults(browser, args.base)
                    return browser.version
                width, imported = job
                result = exercise(Player(browser, args.base, width, imported=imported), args.output)
                if args.jobs > 1:
                    # Parallel processes make the aggregate RSS meaningless.
                    result['browser_rss_bytes'] = None
                return result
            finally:
                browser.close()

    jobs = [(width, False) for width in args.widths] + [(390, True), None]
    report['jobs'] = args.jobs
    with ThreadPoolExecutor(max_workers=args.jobs) as worker:
        *report['sessions'], report['chrome'] = worker.map(session, jobs)
    assert len({json.dumps([(r['raw'],r['checked'],r['input'][1:3]) for r in row['results']])
                for row in report['sessions']}) == 1
    assert len({json.dumps([(r['raw'],r['input'][1:3]) for r in row['conversation']])
                for row in report['sessions']}) == 1
    rows = [m for s in report['sessions'] for m in s['timings']]
    report['samples'] = len(rows)
    report['summary'] = {}
    for name in ('first_ms', 'lookup_ms', 'turn_ms', 'tokens_per_second'):
        data = sorted(row[name] for row in rows)
        report['summary'][name] = dict(p50=statistics.median(data), p95=data[math.ceil(.95*len(data))-1])
    print('Timing', report['samples'], report['summary'])
    if args.output:
        (args.output / 'browser.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf8')


if __name__ == '__main__':
    main()
