"""Post-hoc timing test. Move a date across known changes, then alter only the ticket."""
from collections import Counter
import json,re
import torch
from lnca.io import ROOT,write,digest
from reader17 import Reader17
from history17 import snapshot
from chat import execute
from .score import tidy

def swap(text,a,b):
    q,n=re.subn(r'(?<!\d)'+str(a)+r'(?!\d)',str(b),text)
    assert n==1
    return q

def test(rows):
    reader=Reader17()
    items=[]
    for w in rows:
        date=w['year']
        code=w['identifier']
        assert code!=date
        q=w['questions']['both']
        items.extend((s,w['registry']) for s in
                     [q,swap(q,code,date),swap(q,date,date-6),swap(q,date,date+4)])
    counts=Counter()
    evidence=[]
    results=iter(reader.details(items,explain=False))
    for w in rows:
        y=w['year']
        reg=w['registry']
        log=w['scenes'][0]
        output=[]
        for k,year in enumerate((y,y,y-6,y+4)):
            row=next(results)
            plan=row['plan']
            def read(p,at,cell=True):
                return tidy(execute(snapshot(log,at,cell),p,reg.values())) if p else []
            actual=read(plan,row['year'])
            assert actual==read(plan,row['year'],False)
            expected=read(w['plan'],year,False)
            assert read(w['plan'],year)==expected
            if k==2:assert expected[-1]['value']=='Unknown'
            if k==3:assert expected==w['expected'][1][0]
            hit=(plan is not None and list(plan)==w['plan'] and row['year']==year and actual==expected)
            output.append(dict(year=row['year'],plan=plan,trace=actual,hit=hit))
        a,b,c,d=output
        counts.update(n=1,original=int(a['hit']),same_digits=int(b['hit']),
            same_decision=int(a==b),before=int(c['hit']),after=int(d['hit']),
            all_correct=int(all(t['hit'] for t in output)))
        evidence.append(dict(id=w['id'],outcomes=output))
    return dict(input=digest(ROOT/'results/traces.json'),script=digest(__file__),counts=counts,rows=evidence)

if __name__=='__main__':
    torch.set_num_threads(2)
    result=test(json.loads((ROOT/'results/traces.json').read_bytes()))
    print(result['counts'])
    write(ROOT/'results/shifts17.json',result)
