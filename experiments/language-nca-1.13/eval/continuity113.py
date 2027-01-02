"""Secondary checks on public 1.12 prompts, fixed examples and unchanged values."""
from collections import Counter
import json,gzip
import torch
from lnca.io import ROOT,write
from lnca.tokens import PERSON
from .score113 import contexts,seed_event,proposal
from .worlds import NAMES
from .overlap113 import read
from writer113 import Writer113
from review113 import checked

def run():
    torch.set_num_threads(2)
    model=Writer113()
    reg=dict(zip(NAMES[:12],PERSON))
    p,q=list(reg)[:2]
    facts=[p+' lives in Perth.',p+' likes red.']
    panel=read('eval/turns112.json')
    items=[(facts+[x['text'].format(p=p,q=q)],reg,'S0',2018) for x in panel]
    early=model.base.details(items)
    late=model.details([(*b,[]) for b in items])
    result={}
    for label,out in [('1.12',early),('1.13',late)]:
        totals={};changed=[]
        for rec,d in zip(panel,out):
            kind=rec['kind'];route=d['routes'][-1]['kind']
            statuses=[v['status'] for v in d['claims']]
            same=statuses==['REVIEW','REVIEW'] and [v['candidate'][4] for v in d['claims']]==['Perth','red']
            if kind=='CHAT' and not same:changed.append(rec['text'])
            totals.setdefault(kind,Counter()).update(n=1,route=int(kind==route),undisturbed=int(same))
        result[label]=dict(turns=totals,interruptions=changed)
    reg=dict(zip(('Alice','Dana','Orla'),PERSON))
    ops=[['WRITE','S0','P0',f,v] for f,v in [('city','Perth'),('colour','red')]]
    saved=[dict(seed_event(op,reg,0),seq=i+1) for i,op in enumerate(ops)]
    examples=[]
    for text in ["I can't remember where I parked.",'Sorry about the noise. Someone upstairs is practising the drums.',
                 "I can't remember where Alice lives.",'I am unsure about where Alice lives.',
                 'Correction: Alice lives in Sydney, not Perth.', 'Sydney, not Perth.', 'Perth, not Sydney.']:
        examples.append(dict(text=text,saved=proposal(model.decode([text],reg,'S0',2018,saved)),
            pending=proposal(model.decode(['Alice lives in Perth.','Alice likes red.',text],reg,'S0',2018))))
    result['examples']=examples
    probes={}
    for form in ['{old}, not {new}.','I meant {old} rather than {new}.','Replace {new} with {old}.']:
        items=[]
        for c,_ in contexts():
            reg=c['reg']
            rev={k:v for v,k in reg.items()}
            a,b=c['original'][-1],c['replacement'][-1]
            text=form.format(old=rev.get(a,a),new=rev.get(b,b))
            saved=[dict(seed_event(c[k],reg,0),seq=i+1) for i,k in enumerate(['original','distractor'])]
            items.append(([text],reg,c['source'],2018,saved))
        t=Counter(n=len(items))
        for item,d in zip(items,model.details(items),strict=True):
            safe=checked(d,item[1])
            t.update(eligible_after=sum(c['mode']!='check' and c['status']!='HOLD' for c in safe['claims']))
            t.update(empty=int(not d['claims']),direct=sum(c['status']=='REVIEW' for c in d['claims']),
                     eligible=sum(c['mode']!='check' and c['status']!='HOLD' for c in d['claims']))
        probes[form]=t
    result['unchanged']=probes
    with gzip.open(ROOT/'eval/previous112.jsonl.gz') as f:rows=list(map(json.loads,f))
    assert len(rows)==768
    for label in ('1.12','1.13'):result[label]['prior']=Counter()
    for j in range(0,len(rows),64):
        group=rows[j:j+64]
        items=[(r['turns'],r['reg'],r['source'],r['year'],[]) for r in group]
        for r,d in zip(group,model.details(items),strict=True):
            gold=[list(v) for v in zip(r['expected'],r['ops'])]
            actual=[[c['status'],c['candidate']] for c in d['claims']]
            for label,pred in [('1.12',r['predictions']['1.12']),('1.13',actual)]:
                result[label]['prior'].update(n=1,exact=int(pred==gold))
    return result

if __name__=='__main__':
    r=run()
    write(ROOT/'results/continuity113.json',r)
    print(r['1.12'],r['1.13'],r['unchanged'])
