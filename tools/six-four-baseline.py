"""Reproduce the empty-workspace 6.3 comparison or replay it on the 6.4 candidate."""
from pathlib import Path
import json
import runpy
from playwright.sync_api import sync_playwright

def baseline(output, base, candidate=False):
    tools = Path(__file__).resolve().parent
    flag='check_six_four_conversation' if candidate else 'check_six_three_conversation'
    h = runpy.run_path(str(tools/'six-check.py'), init_globals={flag: True})
    result = {'package': h['package_checks'](), 'turns': []}
    if not candidate:
        assert result['package']['sha256'] == '08d81cc315800adf2386b3a5d2eced4be5fdb17df77e472f88618230a1ebcec4'
    with sync_playwright() as api:
        browser = api.chromium.launch(channel='chrome', headless=True)
        result['chrome'] = browser.version
        x = h['Player'](browser, base, 1366)
        assert x.ready['mode']=='D' and not x.ready['facts']
        intro = 'Will lives in Hobart. Bill lives in Darwin.'
        for message, compare in [(intro,False), ('Where does Will live?',True), ('Where does Bill live?',True)]:
            x.fill(message)
            x.click('#compare' if compare else '#send')
            x.wait(lambda s:not s['busy'] and s['results'] and s['results'][0]['input'] and
                   message in s['results'][0]['input'][0] and (compare or not s['entry']),timeout=120)
            reply = x.complete(compare)['results']
            if candidate:
                trace=x.page.evaluate("""()=>[...chatRoot().querySelectorAll('[data-result]')].map(c=>({...c.dataset}))""")
                for r,info in zip(reply,trace,strict=True):
                    r['data']=info
                    r['checked']=None if r['mode']=='A' else r['checked'] or r['raw']
            result['turns'].append(dict(message=message,results=reply))
            print(message,[(r['mode'],r['raw'],r['checked'],r['path']) for r in reply],flush=True)
            x.check()
        x.fill(intro)
        x.click('#review')
        review=x.wait(lambda s:'Darwin' in s['pending'])
        result['review'] = review['pending']
        assert not review['facts'] and x.ready['writes']==review['writes']
        if candidate:
            assert 'Hobart' in review['pending']
            for i,place in [(1,'Hobart'),(2,'Darwin')]:
                rows=result['turns'][i]['results']
                assert all('Okay.' in r['input'][0] for r in rows)
                assert all(r['data']['verified']=='false' for r in rows[:2])
                assert all(r['data']['verified']=='true' and place in r['checked'] for r in rows[2:])
        else:
            assert 'Hobart' not in review['pending']
            assert 'Hobart' not in (result['turns'][1]['results'][3]['checked'] or '')
            assert 'Darwin' in result['turns'][2]['results'][3]['checked']
        x.close()
        browser.close()
    output.parent.mkdir(exist_ok=True,parents=True)
    output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print('Recorded 6.4 comparison and both proposals.' if candidate else 'Recorded unchanged 6.3 comparison and missing proposal for Will.')

if __name__=='__main__':
    import argparse
    import sys
    sys.stdout.reconfigure(encoding='utf-8')
    arg=argparse.ArgumentParser(description=__doc__)
    arg.add_argument('--candidate',action='store_true')
    arg.add_argument('--output',type=Path)
    arg.add_argument('--port',type=int,default=4204)
    args=arg.parse_args()
    dest=args.output or Path('checks/64')/('candidate-browser.json' if args.candidate else 'legacy-browser.json')
    baseline(dest,'http://127.0.0.1:'+str(args.port),args.candidate)
