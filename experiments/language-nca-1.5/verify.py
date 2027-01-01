"""Replay the selected checkpoints and check the distributed study offline."""
import gzip,json,unittest,torch
from lnca.io import ROOT,digest
from freeze import check
from policy14 import Reader14
from reader15 import Reader15
from eval.score import examples,evaluate,reports
from eval.audit import inputs
from viewer.pack import render,OUT

def result(name):
    return json.loads((ROOT/'results'/f'{name}.json').read_bytes())

def plain(x):
    return json.loads(json.dumps(x))

def group_rows(name):
    path=ROOT/f'results/{name}.jsonl.gz'
    if path.is_file():
        with gzip.open(path) as f:return [json.loads(r) for r in f]
    return result(name)

def run():
    if not __debug__:raise RuntimeError('Enable assertions for verification')
    torch.set_num_threads(2)
    manifest=ROOT/'SHA256SUMS'
    if manifest.exists():
        for line in manifest.read_text(encoding='utf8').splitlines():
            h,k=line.split('  ',1)
            assert digest(ROOT/k)==h,k
    cfg=check()
    assert OUT.read_bytes()==render()
    assert inputs()==result('audit')['sha256']
    assert digest(ROOT/'eval/date_probe.py')==result('date-probe')['inputs']
    report=result('scores')
    assert report['freeze']==digest(ROOT/'freeze.json')
    groups={}
    previous=Reader14()
    reader=Reader15(features=previous.features)
    n=0
    for name,expected in examples(cfg).items():
        rows=groups[name]=group_rows(name)
        n+=len(rows)
        items=[(r['question'],r['registry']) for r in rows]
        for old,new,r,e in zip(previous.details(items,explain=False),reader.details(items,explain=False),rows,expected,strict=True):
            assert plain(e)=={k:r[k] for k in e},r['id']
            for res,version,cand,tag,score in [(old,'1.4','old_ungated','old_tags','old_support'),
                                                 (new,'1.5','ungated','tags','support')]:
                assert plain(res['plan'])==r['plans'][version],r['id']
                assert plain(res['candidate'])==r['plans'][cand],r['id']
                assert res['tags']==r[tag] and abs(res['support']-r[score])<1e-4,r['id']
                assert res['rejected']==r['vetoes'][version]
            for k in ['cycles','order','rejected']:assert new[k]==r[k],(k,r['id'])
            if name=='fresh':
                replica=dict(r)
                evaluate(replica,report['models'])
                assert replica['strict']==r['strict'] and replica['traces']==r['traces'],r['id']
            if name in ('pairs','middle'):
                assert r['strict']['1.5'] and r['traces']['1.5']==(r['oracle'] if 'changes' in r else [r['oracle']])
    for name,v in reports(groups,report['models']).items():assert plain(v)==report[name],name
    assert n==5136 and report['browser']['comparisons']==5*n and not report['browser']['errors']
    suite=unittest.defaultTestLoader.discover(str(ROOT/'tests'))
    if not unittest.TextTestRunner().run(suite).wasSuccessful():raise RuntimeError('Test failure')
    print('Verified both readers on',n,'inputs, 120 paired replays, summary counts, frozen files and standalone lab.')

if __name__=='__main__':run()
