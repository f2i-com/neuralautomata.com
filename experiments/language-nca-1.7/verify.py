"""Offline CPU replay, with optional fresh browser engine comparison using Node."""
import json,sys,unittest
import torch
from lnca.io import ROOT,digest
from freeze import check
from eval import score,legacy17,preservation17,shifts17,audit
from viewer.pack import render,OUT

def load(k):
    return json.loads((ROOT/f'results/{k}.json').read_bytes())

def equal(a,b):
    if isinstance(a,dict):
        return a.keys()==b.keys() and all(equal(v,b[k]) for k,v in a.items())
    if isinstance(a,(tuple,list)):
        return len(a)==len(b) and all(equal(v,w) for v,w in zip(a,b))
    if isinstance(a,float):return abs(a-b)<1e-4
    return a==b

def run():
    if not __debug__:raise RuntimeError('Keep assertions enabled.')
    torch.set_num_threads(2)
    manifest=ROOT/'SHA256SUMS'
    if manifest.exists():
        for line in manifest.read_text(encoding='utf8').splitlines():
            h,k=line.split('  ',1)
            assert digest(ROOT/k)==h,k
    cfg=check()
    assert OUT.read_bytes()==render(),'Rebuild viewer with viewer/pack.py'
    assert audit.inputs()==load('audit')['sha256']
    for k,h in load('overlap17')['input_sha256'].items():assert digest(ROOT/k)==h,k
    stored=load('traces')
    rows=score.score(cfg)
    for a,b in zip(rows,stored,strict=True):assert equal(a,b),a['id']
    summary=load('scores')
    browser=summary.pop('browser')
    assert equal(score.summary(rows),summary)
    assert browser['plans']==512 and browser['grid_traces']==768 and not browser['errors']
    if '--node' in sys.argv:
        live=score.parity(rows)
        assert equal(live,browser)
        print('Browser replay',live,flush=True)
    assert equal(shifts17.test(stored),load('shifts17'))
    legacy=load('legacy17')['models']
    older,newer=score.Reader16(),score.Reader17()
    cases=legacy17.questions()
    routine=load('preservation17')
    pairs=list(preservation17.paired(json.loads((ROOT/'eval/protocol.json').read_bytes())))
    middle=list(preservation17.middle())
    for key,reader in [('1.6',older),('1.7',newer)]:
        assert equal(legacy17.evaluate(cases,reader),legacy[key])
        for name,items in [('paired',pairs),('middle',middle)]:
            assert equal(preservation17.evaluate(items,reader),routine[name][key])
    dated=preservation17.evaluate(pairs,newer,dated=True)
    for k,d in dated.items():assert equal(d,routine['dated'][k])
    suite=unittest.defaultTestLoader.discover(str(ROOT/'tests'))
    if not unittest.TextTestRunner().run(suite).wasSuccessful():raise RuntimeError('Test failure')
    print('Verified 256 time and ID questions, 360 archived prompts, 600 edited pairs, 600 dated paths, 2700 middle verbs, and the standalone lab.')

if __name__=='__main__':run()
