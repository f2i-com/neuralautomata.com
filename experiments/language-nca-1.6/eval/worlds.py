"""Held-out questions. Every field and slot is drawn independently of model predictions."""
from itertools import product
import random,json
from lnca.tasks import question
from lnca.tokens import ROOT,FIELDS,PERSON,SOURCE,GROUPS
from lnca.planner import EDGES

NAMES='Véla Jorun Sámi Alvie Ceri Jelka Flint Esmé Lysna Marit Zoya Deniz Tova Quinn Keita Diya Miro Belen'.split()

def registry(r,start):
    people=[start]+r.sample([x for x in NAMES if x.casefold()!=start.casefold()],11)
    r.shuffle(people)
    return dict(zip(people,r.sample(PERSON,12)))

def blind(protocol):
    r=random.Random(protocol['blind']['seed'])
    for row in json.loads((ROOT/'fixtures/blind.json').read_bytes()):
        reg=registry(r,row['start'])
        yield dict(id=row['id'],question=row['question'],registry=reg,gold=(reg[row['start']],row['fields']))

def event(s,p,f,v):
    return ('WRITE',s,p,f,v)

def step(e):
    _,s,p,f,v=e
    return dict(person=p,field=f,value=v,sources=[s])

def paired(protocol):
    cfg=protocol['paired_worlds']
    r=random.Random(cfg['seed'])
    for d in cfg['depths']:
        for j in range(cfg['per_depth']):
            start=r.choice(NAMES)
            reg=registry(r,start)
            a=reg[start]
            others=r.sample([p for p in PERSON if p!=a],11)
            paths=[[a]+others[b*(d-1):(b+1)*(d-1)] for b in range(2)]
            assert len(set(sum(paths,[])))==2*d-1
            fields=r.choices(EDGES,k=d-1)+[FIELDS[(j+d)%6]]
            terminals=r.sample(GROUPS[fields[-1]],2)
            src=r.choice(SOURCE)
            routes=[]
            for people,answer in zip(paths,terminals):
                routes.append([event(r.choice(SOURCE) if i else src,p,f,v) for i,(p,f,v) in
                               enumerate(zip(people,fields,people[1:]+[answer],strict=True))])
            facts=routes[0]+routes[1][1:]
            r.shuffle(facts)
            i=d//2
            _,s,p,f,v=routes[0][i]
            erase=('RETRACT',s,p,f,'Unknown')
            oppose=event(r.choice([k for k in SOURCE if k!=s]),p,f,r.choice([x for x in GROUPS[f] if x!=v]))
            left,right=[[step(e) for e in branch] for branch in routes]
            missing=left[:i]+[dict(person=p,field=f,value='Unknown',sources=[])]
            dispute=left[:i]+[dict(person=p,field=f,value='Conflict',sources=sorted([s,oppose[1]]))]
            yield dict(id=f'pair-{d}-{j:03}',question=question(start,fields),registry=reg,gold=(a,fields),
                       events=facts,changes=[None,routes[1][0],erase,oppose],oracle=[left,right,missing,dispute])

def middle():
    """Three queries per fixed database. The direct shortcut has a fourth, distinct city."""
    r=random.Random(790331)
    for repetition in range(100):
        for first,last in product(EDGES,repeat=2):
            start=r.choice(NAMES)
            reg=registry(r,start)
            root=reg[start]
            x,*rest=r.sample([p for p in PERSON if p!=root],7)
            after=dict(zip(EDGES,rest[:3]))
            ends=dict(zip(EDGES,rest[3:]))
            cities=r.sample(GROUPS['city'],4)
            def fact(p,f,v):return event(r.choice(SOURCE),p,f,v)
            one=fact(root,first,x)
            two={k:fact(x,k,after[k]) for k in EDGES}
            three={k:fact(after[k],last,ends[k]) for k in EDGES}
            city={k:fact(ends[k],'city',c) for k,c in zip(EDGES,cities)}
            decoy=fact(after[last],'city',cities[-1])
            facts=[one,*two.values(),*three.values(),*city.values(),decoy]
            r.shuffle(facts)
            for mid in EDGES:
                fields=[first,mid,last,'city']
                yield dict(id=f'{repetition:03}-{first}-{last}-{mid}',question=question(start,fields),
                           registry=reg,gold=(root,fields),events=facts,
                           oracle=list(map(step,[one,two[mid],three[mid],city[mid]])),
                           shortcut=list(map(step,[one,two[last],decoy])))
