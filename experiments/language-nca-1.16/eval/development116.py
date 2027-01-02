"""Rerun the first panel after refinement. These conversations are development data now."""
import gzip,json,torch
from collections import Counter,defaultdict
from lnca.io import ROOT,write
from refinement.editor import Editor116,reviewed116
from eval.continuity114 import proposal

def run():
    torch.set_num_threads(2)
    m=Editor116()
    with gzip.open(ROOT/'results/traces116.jsonl.gz') as f:rows=[json.loads(s) for s in f]
    assert len(rows)==864
    totals=defaultdict(Counter)
    inputs=[(r['text'],r['reg'],r['source'],r['year'],r['events']) for r in rows]
    for d,r in zip(m.details(inputs),rows,strict=True):
        actions=proposal(reviewed116(d,r['reg']))
        ready=[a for a in actions if a['mode']!='check' and a['status'] in ('ASK','REVIEW')]
        for k in ['all',r['variant']]:
            totals[k].update(n=1,exact=int(actions==r['expected']),eligible=len(ready),
                             wrong=sum(a not in r['expected'] for a in ready))
    return totals
if __name__=='__main__':
    d=run()
    write(ROOT/'results/development116.json',d)
    print(dict(d))
