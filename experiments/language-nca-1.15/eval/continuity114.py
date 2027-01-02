"""Public 1.12 and 1.13 controls, including strong unchanged-value tests."""
from collections import Counter,defaultdict
import gzip,json
import torch
from lnca.io import ROOT,write
from lnca.tokens import PERSON
from .worlds import NAMES
from writer114 import Writer114
from writer113 import Writer113
from review113 import checked

def read(name):return json.loads((ROOT/name).read_bytes())
def records(k):
    with gzip.open(ROOT/f'eval/{k}.jsonl.gz') as f:return list(map(json.loads,f))

def proposal(d):
    return [dict(status=c['status'],op=c['candidate'],mode=c.get('mode','new'),
                 seq=(c.get('previous') or {}).get('seq')) for c in d['claims']]

def run():
    torch.set_num_threads(2)
    w=Writer114()
    models={'1.13':Writer113(initial=w.base.initial),'1.14':w}
    rows=records('previous112')
    old=records('previous113')
    assert len(rows)==768 and len(old)==960
    result={}
    reg=dict(zip(NAMES[:12],PERSON));p,q=list(reg)[:2]
    facts=[p+' lives in Perth.',p+' likes red.']
    turns=read('eval/turns112.json')
    for label,model in models.items():
        prior=Counter()
        for j in range(0,len(rows),64):
            group=rows[j:j+64]
            inputs=[(r['turns'],r['reg'],r['source'],r['year'],[]) for r in group]
            for r,d in zip(group,model.details(inputs),strict=True):
                actual=[(c['status'],c['candidate']) for c in d['claims']]
                prior.update(n=1,exact=int(actual==list(zip(r['expected'],r['ops']))))
        stats=defaultdict(Counter)
        inputs=[(facts+[x['text'].format(p=p,q=q)],reg,'S0',2018,[]) for x in turns]
        for x,d in zip(turns,model.details(inputs),strict=True):
            kind=x['kind']
            stable=[(c['status'],c['candidate'][4]) for c in d['claims']]==[('REVIEW','Perth'),('REVIEW','red')]
            stats[kind].update(n=1,route=int(kind==d['routes'][-1]['kind']),stable=int(stable))
        scores=defaultdict(Counter)
        inputs=[([r['text']],r['reg'],r['source'],r['year'],r['events']) for r in old]
        for r,d in zip(old,model.details(inputs),strict=True):
            ps=proposal(checked(d,r['reg']))
            right=[c['op'] for c in ps if c['mode']!='check' and c['status'] in ['ASK','REVIEW']]==[r['replacement']]
            for k in ['all',r['variant']]:
                scores[k].update(n=1,exact=int(ps==r['expected']),replacement=int(right))
        controls={}
        for form in ['{old}, not {new}.','I meant {old} rather than {new}.','Replace {new} with {old}.',
                     '{new}, not {old}.','I meant {new} rather than {old}.','Replace {old} with {new}.']:
            inputs=[];gold=[]
            for r in old:
                if r['variant']!='short':continue
                rev={v:k for k,v in r['reg'].items()}
                a,b=r['original'][4],r['replacement'][4]
                text=form.format(old=rev.get(a,a),new=rev.get(b,b))
                inputs.append(([text],r['reg'],r['source'],r['year'],r['events']))
                gold.append(r['expected'] if form in ['{new}, not {old}.','I meant {new} rather than {old}.','Replace {old} with {new}.'] else [])
            counts=Counter()
            for x,d,g in zip(inputs,model.details(inputs),gold,strict=True):
                counts.update(n=1,model=int(proposal(d)==g),guarded=int(proposal(checked(d,x[1]))==g))
            controls[form]=counts
        result[label]=dict(pending=prior,turns=stats,saved=scores,directions=controls)
    return result
if __name__=='__main__':
    a=run()
    write(ROOT/'results/continuity114.json',a)
    for name,t in a.items():print(name,t['pending'],t['turns'],t['saved'],t['directions'])
