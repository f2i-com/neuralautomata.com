"""Offline replay of the final study. Verify the original frozen study as well."""
import gzip,json,unittest,torch
from lnca.io import ROOT,digest
from freeze import check
from policy14 import Reader14
from eval.score import examples,evaluate,summarize,improvement
from eval.audit import inputs
from viewer.pack import render,OUT

def result(name):
    return json.loads((ROOT/'results'/f'{name}.json').read_bytes())

def plain(x):
    return json.loads(json.dumps(x))

def first():
    root=ROOT/'round1'
    report=json.loads((root/'results/scores.json').read_bytes())
    assert digest(root/'freeze.json')==report['freeze']
    files=json.loads((root/'freeze.json').read_bytes())
    for key,h in files.items():
        p=root/key
        assert digest(p if p.is_file() else ROOT/key)==h,key
    assert report['browser']['comparisons']==19296 and not report['browser']['errors']
    return len(files)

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
    assert first()==100
    assert OUT.read_bytes()==render()
    assert inputs()==result('audit')['sha256']
    report=result('scores')
    assert report['freeze']==digest(ROOT/'freeze.json')
    reader=Reader14()
    n=0
    for name,expected in examples(cfg).items():
        rows=group_rows(name)
        n+=len(rows)
        pred=reader.details([(r['question'],r['registry']) for r in rows])
        for prediction,r,e in zip(pred,rows,expected,strict=True):
            assert plain(e)=={k:r[k] for k in e},r['id']
            assert plain(prediction['plan'])==r['plans']['1.4'],r['id']
            assert plain(prediction['candidate'])==r['plans']['ungated'],r['id']
            for key in ['cycles','order','tags','rejected']:assert prediction[key]==r[key],(key,r['id'])
            assert abs(prediction['support']-r['support'])<1e-4,r['id']
            if name in ['fresh','replica']:
                replica=dict(r)
                evaluate(replica,report['models'])
                assert replica['strict']==r['strict'] and replica['traces']==r['traces'],r['id']
            if name in ('pairs','middle'):
                assert r['strict']['1.4'] and r['traces']['1.4']==(r['oracle'] if 'changes' in r else [r['oracle']])
        for k,table in report['models'].items():
            assert summarize(rows,k)==table[name],(k,name)
        if name in ['fresh','replica']:
            for c in [name,'reorder','other']:
                key=c if c==name or name=='fresh' else 'replica_'+c
                sub=rows if c==name else [r for r in rows if r['category']==c]
                assert improvement(sub)==report['delta'][key]
                for k,table in report['models'].items():assert summarize(sub,k)==table[key],(k,key)
    assert n==4944 and report['browser']['comparisons']==4*n and not report['browser']['errors']
    suite=unittest.defaultTestLoader.discover(str(ROOT/'tests'))
    if not unittest.TextTestRunner().run(suite).wasSuccessful():raise RuntimeError('Test failure')
    print('Verified',n,'plans, 216 paired replays, 212 frozen input hashes, both studies and standalone browser package.')

if __name__=='__main__':run()
