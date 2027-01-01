"""Development only. All prompts here come from published releases."""
from policy14 import Reader14
from lnca.io import ROOT
from syntax13 import Reader13
from eval.worlds import registry
from eval.audit import panel
import json,random,torch

def old(key):
    rng=random.Random(130981)
    return [(r['question'],registry(rng,r['start']),r.get('fields')) for r in json.loads((ROOT/('fixtures/'+key+'.json')).read_bytes())]

def main():
    torch.set_num_threads(2)
    cases={'pos':old('v13/panel'),'neg':old('v13/unsupported'),
           'near':old('round2-panel')}
    for d in (3,6,12,24,48):
        cases[d]=[(q,case[0],case[2]) for case,questions in list(panel(d,128,True))[:35] for _,q,_,_ in questions]
    base=Reader13()
    for k,rows in cases.items():
        items=[(q,r) for q,r,_ in rows]
        def ok(p,f):return list(p[1])==f if p else f is None
        prev=base.infer(items,limit=64)
        print(k,len(rows),'1.3',sum(ok(p,f) for (p,t),(_,_,f) in zip(prev,rows)))
        for name in ('brief-11','counts-11','counts-23','counts-47'):
            rd=Reader14(name,gate='mixed-'+name.split('-')[1],features=base.features)
            res=list(rd.details(items,limit=64,explain=False))
            print(name,'ungated',sum(ok(x['candidate'],f) for x,(_,_,f) in zip(res,rows)), 'cycles',sum(x['cycles']>0 for x in res),
                  'at .001/.03/.1/.5/.9',*[sum(ok(x['candidate'] if x['support']>=t else None,f) for x,(_,_,f) in zip(res,rows)) for t in (.001,.03,.1,.5,.9)])
if __name__=='__main__':main()
