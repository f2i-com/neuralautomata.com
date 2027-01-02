"""Revisit the original panel and indirect-speech check with the second fit."""
import json,gzip
from collections import Counter,defaultdict
import torch
from lnca.io import ROOT,write
from eval.continuity114 import proposal
from .writer import Writer115,checked115
from . import speech

def run():
    torch.set_num_threads(2)
    w=Writer115()
    totals={}
    for panel in ('results/traces115','eval/previous114','eval/previous113'):
        with gzip.open(ROOT/(panel+'.jsonl.gz')) as f:rows=list(map(json.loads,f))
        inputs=[([r['text']],r['reg'],r['source'],r['year'],r['events']) for r in rows]
        group=defaultdict(Counter)
        for r,d in zip(rows,w.details(inputs),strict=True):
            ps=proposal(checked115(d,r['reg']))
            eligible=[p['op'] for p in ps if p['mode']!='check' and p['status'] in ('ASK','REVIEW')]
            for k in ('all',r['variant']):
                group[k].update(n=1,exact=int(ps==r['expected']),eligible=len(eligible),
                       replacement=int(eligible==[r['replacement']]),unwanted=int(bool(eligible) and r['variant'] in ['other','keep','doubt','report','question']))
        totals[panel]=group
    return dict(totals=totals,speech=speech.run())
if __name__=='__main__':
    r=run()
    write(ROOT/'revision/continuity.json',r)
    for k,t in r['totals'].items():print(k,{n:(v['exact'],v['unwanted']) for n,v in t.items()})
    print('Speech',r['speech']['stats'])
