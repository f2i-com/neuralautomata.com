"""Matched-world intervention scores with percentile intervals over worlds."""
import gzip,json
from pathlib import Path
from .score import bootstrap
from lnca.train import ROOT,report

def outcomes(folder):
    pairs={}
    with gzip.open(folder/'test.jsonl.gz','rt',encoding='utf8') as f:
        for line in f:
            row=json.loads(line)
            if row['variant'] not in ('original','edited'):continue
            entry=pairs.setdefault(row['world'],{})
            path=row['paths']['exact']
            entry[row['variant']]=bool(path) and path[-1][2]==row['expected']
    assert len(pairs)==600 and all(len(d)==2 for d in pairs.values())
    return {k:int(all(v.values())) for k,v in pairs.items()}
def main():
    results={}
    for size in ('1M','10M'):
        raw,swapped=(outcomes(ROOT/'results/memory'/f'main-{size}-{arm}-11-base') for arm in ('raw','swapped'))
        assert raw.keys()==swapped.keys()
        delta=[swapped[k]-raw[k] for k in raw]
        results[size]=dict(seed=11,worlds=len(delta),raw=sum(raw.values()),swapped=sum(swapped.values()),
                           gained=delta.count(1),lost=delta.count(-1),swapped_minus_raw=sum(delta)/len(delta),
                           bootstrap_95=bootstrap(delta))
    report(ROOT/'results/memory/paired.json',results)
    print(results)
if __name__=='__main__':main()
