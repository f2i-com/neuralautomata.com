"""Verify a checkout or a clean archive offline, including the frozen study."""
import gzip
import json
import unittest
import torch
from lnca.io import ROOT, digest
from syntax13 import DEFAULT, Reader13
from freeze import check
from eval.score import examples, evaluate, summarize, improvement
from eval.audit import inputs
from viewer.pack import render, OUT

def result(name):
    return json.loads((ROOT/'results'/f'{name}.json').read_bytes())

def plain(x):
    return json.loads(json.dumps(x))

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
    report=result('scores')
    assert report['freeze']==digest(ROOT/'freeze.json')
    model=Reader13()
    cases=examples(cfg)
    n=0
    for group,expected in cases.items():
        path=ROOT/f'results/{group}.jsonl.gz'
        if path.is_file():
            with gzip.open(path) as f:rows=[json.loads(line) for line in f]
        else:rows=result(group)
        n+=len(rows)
        pred=model.infer([(r['question'],r['registry']) for r in rows])
        for (p,tags),r,e in zip(pred,rows,expected,strict=True):
            assert plain(e)=={k:r[k] for k in e},r['id']
            assert (list(p) if p else None)==r['plans'][DEFAULT],r['id']
            assert tags==r['tags'],r['id']
            if group=='fresh':
                replica=dict(r)
                evaluate(replica,report['models'])
                assert replica['strict']==r['strict'] and replica['traces']==r['traces'],r['id']
            if group in ('pairs','middle'):
                assert r['strict'][DEFAULT] and r['traces'][DEFAULT]==(r['oracle'] if 'changes' in r else [r['oracle']])
        for k,table in report['models'].items():
            assert summarize(rows,k)==table[group],(k,group)
        if group=='fresh':
            for category in ['fresh','reorder','other']:
                sub=rows if category=='fresh' else [r for r in rows if r['category']==category]
                assert improvement(sub)==report['delta'][category]
                for k,table in report['models'].items():
                    assert summarize(sub,k)==table[category],(k,category)
    assert n==4584 and report['browser']==dict(comparisons=3*n,errors=[])
    suite=unittest.defaultTestLoader.discover(str(ROOT/'tests'))
    if not unittest.TextTestRunner().run(suite).wasSuccessful():raise RuntimeError('Test failure')
    print('Verified',n,'plans, 144 paired memory replays, summary counts, sealed inputs and standalone viewer.')

if __name__=='__main__':run()
