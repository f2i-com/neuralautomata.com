"""Replay the selected checkpoints and check the distributed study offline."""
import gzip,json,unittest,torch
from lnca.io import ROOT,digest
from freeze import check
from reader16 import Reader16
from reader15 import Reader15
from eval.score import examples,evaluate,reports
from eval.audit import inputs
from eval.interventions import build as edits, score as rescore, VALUES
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
    assert result('overlap')['freeze_sha256']==digest(ROOT/'freeze.json')
    interventions=result('interventions')
    assert interventions['source']==digest(ROOT/'eval/interventions.py')
    assert interventions['values']==VALUES
    report=result('scores')
    assert report['freeze']==digest(ROOT/'freeze.json')
    groups={}
    previous=Reader15()
    reader=Reader16(features=previous.features)
    n=0
    for name,expected in examples(cfg).items():
        rows=groups[name]=group_rows(name)
        n+=len(rows)
        items=[(r['question'],r['registry']) for r in rows]
        for old,new,r,e in zip(previous.details(items,explain=False),reader.details(items,explain=False),rows,expected,strict=True):
            assert plain(e)=={k:r[k] for k in e},r['id']
            for res,version,cand,tag,score in [(old,'1.5','old_ungated','old_tags','old_support'),
                                                 (new,'1.6','ungated','tags','support')]:
                assert plain(res['plan'])==r['plans'][version],r['id']
                assert plain(res['candidate'])==r['plans'][cand],r['id']
                assert res['tags']==r[tag] and abs(res['support']-r[score])<1e-4,r['id']
                assert res['rejected']==r['vetoes'][version]
            for k in ['cycles','order','rejected']:assert new[k]==r[k],(k,r['id'])
            if name in ('fresh','now','numbered'):
                replica=dict(r)
                evaluate(replica,report['models'])
                assert replica['strict']==r['strict'] and replica['traces']==r['traces'],r['id']
            if name in ('pairs','middle'):
                assert r['strict']['1.6'] and r['traces']['1.6']==(r['oracle'] if 'changes' in r else [r['oracle']])
    for name,v in reports(groups,report['models']).items():assert plain(v)==report[name],name
    assert n==5400 and report['browser']['comparisons']==5*n and not report['browser']['errors']
    for k,m in [('1.5',previous),('raw',Reader16(gate='raw-11',features=reader.features)),('1.6',reader)]:
        v=rescore(m,list(edits()))
        expected=interventions['models'][k]
        for key in ['totals','placement']:assert plain(v[key])==expected[key]
        for sid,rows in v['details'].items():
            for key,triples in rows.items():
                for x,y in zip(triples,expected['details'][sid][key],strict=True):
                    assert plain(x[1:])==y[1:] and abs(x[0]-y[0])<1e-4
    hits=set().union(*(d['hits']['digit'] for d in result('overlap')['sources'].values()))
    clean=[r for r in groups['fresh'] if r['id'] not in hits]
    print('With matching templates removed',len(clean),{k:sum(r['strict'][k] for r in clean) for k in ('1.5','1.6')})
    suite=unittest.defaultTestLoader.discover(str(ROOT/'tests'))
    if not unittest.TextTestRunner().run(suite).wasSuccessful():raise RuntimeError('Test failure')
    print('Verified both readers on',n,'inputs, 216 paired replays, summary counts, frozen files and standalone lab.')

if __name__=='__main__':run()
