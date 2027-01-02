"""Report what the post-study veto blocks, including useful proposals it suppresses."""
import json,gzip
from collections import Counter,defaultdict
import torch
from lnca.io import ROOT,write
from .continuity114 import proposal,read
from revision.writer import Writer115,checked115
from review115 import reviewed

def run():
    torch.set_num_threads(2)
    totals=defaultdict(Counter)
    with gzip.open(ROOT/'revision/traces.jsonl.gz') as f:
        for r in map(json.loads,f):
            v=r['variant']
            model=r['proposals']['1.15']
            after=proposal(reviewed(r['decision'],r['reg']))
            assert after==model or not after
            eligible=[p for p in after if p['status'] in ('ASK','REVIEW') and p['mode']!='check']
            for key in [v,'all']:
                totals[key].update(n=1,exact=int(after==r['expected']),eligible=len(eligible),blocked=int(after!=model),
                    wrong=sum(not r['expected'] or p['op']!=r['replacement'] for p in eligible),
                    lost=int(bool(model) and not after and bool(r['expected'])))
    w=Writer115()
    reg={'Alice':'P0'}
    event=dict(seq=1,year=2012,action=['WRITE','S0','P0','city','Perth'])
    for case in read('eval/speech115.json'):
        for k,text in case.items():
            d=w.decode([text],reg,'S0',2018,[event])
            a=proposal(checked115(d,reg));b=proposal(reviewed(d,reg))
            totals[k].update(n=1,blocked=int(a!=b),eligible=sum(p['status']!='HOLD' and p['mode']!='check' for p in b))
    return totals
if __name__=='__main__':
    r=run()
    write(ROOT/'results/review115.json',r)
    print(r)
