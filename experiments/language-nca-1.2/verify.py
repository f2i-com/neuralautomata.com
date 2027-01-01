"""Offline integrity checks plus a CPU replay of all 4,020 distributed questions."""
import json,gzip,unittest,torch
from seal import check,NAME
from lnca.io import ROOT,digest
from flex import Expanded,export
from eval.history import snapshot
from eval.bench import grid,trace
from eval.transfer import jscheck,second
from viewer.pack import render,OUT

def result(name):
    return json.loads((ROOT/'results'/f'{name}.json').read_bytes())

def run():
    if not __debug__:raise RuntimeError('Enable assertions for verification')
    torch.set_num_threads(2)
    manifest=ROOT/'SHA256SUMS'
    if manifest.exists():
        for line in manifest.read_text(encoding='utf8').splitlines():
            h,k=line.split('  ',1)
            assert digest(ROOT/k)==h,k
    check()
    assert (ROOT/'viewer/expanded.js').read_bytes()==export(NAME)
    assert (ROOT/'viewer/browser.js').read_bytes()==(ROOT/'viewer/revised.js').read_bytes().replace(
        b'...spelling(key)',b'...spelling(key.toLowerCase())')
    assert render()==OUT.read_bytes()
    assert result('history')['inputs']==snapshot()
    for k in ['lengths','stress','shared']:
        for path,h in result(k)['inputs' if k=='shared' else 'sha256'].items():
            assert digest(ROOT/path)==h,path
    reports=result('transfer')
    assert not reports['browser']['errors']
    model=Expanded()
    count=0
    groups={}
    for k in ('panel','negative','previous','fresh','unsupported','canonical','standard','pairs','middle'):
        if k in ('pairs','middle'):
            with gzip.open(ROOT/f'results/expanded-{k}.jsonl.gz') as stream:rows=[json.loads(line) for line in stream]
        else:rows=result('expanded-'+k)
        groups[k]=rows
        preds=model.infer([(r['question'],r['registry']) for r in rows])
        for (p,t),r in zip(preds,rows,strict=True):
            assert (list(p) if p else None)==r['plans'][NAME]
            assert t==r['decisions']
            if k in ['fresh','panel']:
                g=grid(r['events'])
                for j,want in enumerate(r['oracle']):
                    if j:g.write(*r['edit'][1:])
                    assert trace(g,r['gold'])==want
                    if not p or not p[1][-1].startswith('inverse:'):
                        assert trace(g,p)==r['paths'][NAME][j]
                assert (r['paths'][NAME]==r['oracle'])==r['both'][NAME]
            if k in ('pairs','middle'):assert r['traces'][NAME]==r['oracle']
        scores=reports['models'][NAME][k]
        if 'total' in scores:assert scores['total']==sum(r['plans'][NAME]==r['gold'] for r in rows)
        count+=len(rows)
    assert count==4020
    for source,row in zip(second(),groups['panel']+groups['negative'],strict=True):
        assert json.loads(json.dumps(source))=={k:row[k] for k in source}
    for r in result('lengths')['results']:
        assert all(v['all_paths']==100 for v in r['by_style'].values())
    assert not jscheck(groups['panel']+groups['negative']+groups['fresh'])['errors']
    suite=unittest.defaultTestLoader.discover(str(ROOT/'tests'))
    if not unittest.TextTestRunner().run(suite).wasSuccessful():raise RuntimeError('Test failure')
    print('Verified',count,'questions, saved traces, sealed inputs and standalone browser package.')
if __name__=='__main__':run()
