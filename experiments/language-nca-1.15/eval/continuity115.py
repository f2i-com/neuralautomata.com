"""Replay earlier published decisions. These tests were available during development."""
import json,gzip
from collections import Counter,defaultdict
import torch
from lnca.io import ROOT,write
from .continuity114 import records,proposal,read
from review114 import checked114
from writer114 import Writer114
from writer115 import Writer115,checked115
from lnca.tokens import PERSON
from .worlds import NAMES

def run():
    torch.set_num_threads(2)
    prior=records('previous114')
    old=records('previous113')
    pending=records('previous112')
    assert (len(prior),len(old),len(pending))==(960,960,768)
    out={}
    w=Writer115()
    for label,model,check in [('1.14',Writer114(initial=w.base.initial),checked114),('1.15',w,checked115)]:
        totals=defaultdict(Counter)
        for key,rows in [('1.14',prior),('1.13',old)]:
            batch=[([r['text']],r['reg'],r['source'],r['year'],r['events']) for r in rows]
            for r,d in zip(rows,model.details(batch),strict=True):
                ps=proposal(check(d,r['reg']))
                actual=[p['op'] for p in ps if p['mode']!='check' and p['status'] in ('ASK','REVIEW')]
                for k in [key,key+' '+r['variant']]:
                    totals[k].update(n=1,exact=int(ps==r['expected']),eligible=len(actual),
                       replacement=int(actual==[r['replacement']]),unwanted=int(bool(actual) and r['variant'] in ['other','keep','doubt']))
        for i in range(0,len(pending),64):
            group=pending[i:i+64]
            inputs=[(r['turns'],r['reg'],r['source'],r['year'],[]) for r in group]
            for r,d in zip(group,model.details(inputs),strict=True):
                actual=[(c['status'],c['candidate']) for c in check(d,r['reg'])['claims']]
                totals['1.12'].update(n=1,exact=int(actual==list(zip(r['expected'],r['ops']))))
        turns=read('eval/turns112.json')
        reg=dict(zip(NAMES[:12],PERSON));p,q=list(reg)[:2]
        batch=[([p+' lives in Perth.',p+' likes red.',r['text'].format(p=p,q=q)],reg,'S0',2018,[]) for r in turns]
        for r,d in zip(turns,model.details(batch),strict=True):
            stable=[(c['status'],c['candidate'][4]) for c in check(d,reg)['claims']]==[('REVIEW','Perth'),('REVIEW','red')]
            totals[r['kind']].update(n=1,stable=int(stable),route=int(d['routes'][-1]['kind']==r['kind']))
        for phrase in read('eval/fresh114.json'):
            reg={'Alice':'P0','Orla':'P1'}
            event=dict(seq=1,year=2012,action=['WRITE','S0','P0','city','Perth'])
            change,keep=[check(model.decode([phrase.format(old=x,new=y)],reg,'S0',2018,[event]),reg)
                         for x,y in [('Perth','Sydney'),('Sydney','Perth')]]
            op=['WRITE','S0','P0','city','Sydney']
            good=proposal(change)==[dict(mode='correction',op=op,seq=1,status='REVIEW')]
            totals['extra'].update(n=1,exact=int(good and not keep['claims']),silent=int(not keep['claims']))
        out[label]=totals
    return out

if __name__=='__main__':
    r=run()
    write(ROOT/'results/continuity115.json',r)
    for k,t in r.items():print(k,{a:v['exact'] for a,v in t.items() if 'exact' in v})
