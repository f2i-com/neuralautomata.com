"""Offline release check. Does not retrain models or modify stored results."""
import gzip,json,hashlib,unittest
import torch
from freeze import verify
from lnca.io import ROOT,digest
from lnca.planner import Planner,load_planner
from lnca.tasks import question
from eval.worlds import paired,blind,middle
from eval.score import make,trace
from viewer.pack import render,OUT

def result(name):
    return json.loads((ROOT/'results'/(name+'.json')).read_bytes())

def read(name):
    with gzip.open(ROOT/'results'/(name+'.jsonl.gz')) as f:
        yield from map(json.loads,f)

def check():
    if not __debug__:raise RuntimeError('Enable assertions')
    torch.set_num_threads(2)
    protocol=verify()
    manifest=ROOT/'SHA256SUMS'
    if manifest.exists():
        for line in manifest.read_text(encoding='utf8').splitlines():
            h,f=line.split('  ',1)
            assert digest(ROOT/f)==h,f
    assert render()==OUT.read_bytes()
    summary=result('depth')
    assert summary['freeze']==digest(ROOT/'freeze.json')
    assert result('writers')['cache']==digest(ROOT/'fixtures/writers.jsonl.gz')
    assert result('regression')['inputs']['archive']==digest(ROOT/'fixtures/old.jsonl.gz')
    assert result('browser-parity')['mismatches']==[]
    assert result('browser-parity')['comparisons']==1344
    assert result('recall-control')['script']==digest(ROOT/'eval/recall_control.py')
    assert result('curriculum')['script']==digest(ROOT/'eval/curriculum.py')
    assert result('cell-metrics')['sha256']==digest(ROOT/'weights/cells.json')
    for row in result('recall-control')['probes']:
        assert row['expected']==row['language'] and all(p==row['expected'] for p in row['recall'])
    assert len(result('curriculum')['runs'])==12
    assert all(r['test']['exact']==12288 for r in result('curriculum')['runs'])
    selected=protocol['selection']
    model=Planner(load_planner(ROOT/f'weights/{selected}.npz'))
    controls=[selected,'extended-23','extended-47']
    for tag,gen,saved in [('blind',blind(protocol),result('blind')),('paired',paired(protocol),read('paired')),('middle',middle(),read('middle'))]:
        originals=list(gen)
        plans=model.infer([(r['question'],r['registry']) for r in originals])
        good=[0]*6
        for r,old,(p,tags) in zip(originals,saved,plans,strict=True):
            assert json.loads(json.dumps(r))=={k:old[k] for k in r}
            assert json.loads(json.dumps(p))==old['predictions'][selected]
            assert json.loads(json.dumps(tags))==old['tags']
            good[len(r['gold'][1])-1]+=p==r['gold']
            if tag=='blind':continue
            assert p==r['gold']
            assert all(old['predictions'][k]==old['gold'] for k in controls)
            if tag=='paired':
                assert old['traces'][selected]==old['oracle']
                assert set(r['registry'].values())=={f'P{i}' for i in range(12)}
                assert r['oracle'][0][-1]['value']!=r['oracle'][1][-1]['value']
                for e,want in zip(r['changes'],r['oracle']):
                    assert trace(make(r['events']+([e] if e else [])),p)==want
            else:
                assert old['traces'][selected]==old['oracle']
                assert old['traces']['pilot']==old['shortcut']
                assert old['shortcut'][-1]['value']!=old['oracle'][-1]['value']
        print('CPU',tag,good)
        assert len(originals)==summary['counts'][tag]
        if tag=='blind':assert good==summary['blind'][selected]
        elif tag=='paired':assert good==summary['paired']['both'][selected]
        else:assert sum(good)==summary['middle'][selected]['trace']
    tests=unittest.defaultTestLoader.discover(str(ROOT/'tests'))
    if not unittest.TextTestRunner().run(tests).wasSuccessful():raise RuntimeError('Test failure')
    print('Verified study, offline lab and all 3,372 selected plans.')

if __name__=='__main__':check()
