"""Second study. Scope detector and post-study detail locator on a fresh matched panel."""
import argparse,json,gzip,random
from collections import Counter
import torch
from lnca.io import ROOT,write,digest
from lnca.tokens import SOURCE,PERSON,GROUPS
from lnca.planner import EDGES
from writer19 import Writer19
from writer18 import Writer18
from eval.worlds import NAMES
from eval.score19 import read,inputs,persist,recall,tally
from eval import overlap19 as overlap
from freeze import verify
from .detail import Detail
import xdb18

PINS={'audit19/panel.json':'303b0d0d1b5e76fe528f58f607c6af4fc1f0e2146ca953339746b01d5f68a790',
      'audit19/README.md':'778a36631affcdc96d031a19471646ac97309acbf944a867714b17599763a736'}
MANIFEST=ROOT/'guard/frozen.json'
KINDS=('aside','qualified','source')
def check(freeze=False):
    verify()
    keys=[*PINS,'eval/frozen19.json','guard/detail.py','guard/detail.npz','guard/evaluate.py',
          'viewer/review/heads.js','viewer/review/detail.js','results/fit-detail.json']
    hashes={k:digest(ROOT/k) for k in keys}
    assert all(hashes[k]==h for k,h in PINS.items())
    if freeze:
        if MANIFEST.exists():raise FileExistsError(MANIFEST)
        write(MANIFEST,hashes)
    assert hashes==json.loads(MANIFEST.read_bytes())

def matches():
    # Search the original 1.8/1.9 writer streams, known tests and first 1.9 panel.
    keys={overlap.normalize(r[k]):[r['id'],k] for r in read('audit19/panel.json') for k in KINDS}
    assert len(keys)==144
    hits={}
    def scan(name,iterator):
        for text in iterator:
            if text in keys:hits.setdefault(name,set()).add(tuple(keys[text]))
    for k,n,iterator in overlap.references():scan(k,iterator)
    scan('main', (overlap.normalize(row[k]) for row in read('challenge19/panel.json') for k in overlap.KINDS))
    for module,n in [(overlap.language18,96000),(overlap.language19,172800)]:
        for seed in overlap.SEEDS:
            scan(module.__name__,(overlap.normalize(x[0]) for x in module.stream(seed,n)))
    return {k:[list(x) for x in sorted(v)] for k,v in hits.items()}

def fresh(excluded):
    rng=random.Random(198812)
    for row in read('audit19/panel.json'):
        f=row['field']
        for s in SOURCE:
            reg=dict(zip(rng.sample(NAMES,12),rng.sample(PERSON,12)))
            p,b=list(reg)[:2]
            v=b if f in EDGES else GROUPS[f][SOURCE.index(s)]
            gold=['WRITE',s,reg[p],f,reg.get(v,v)]
            for k in KINDS:
                q=row[k].format(p=p,v=v,article='an' if v=='artist' else 'a')
                yield dict(id=row['id'],clean=row['id'] not in excluded,text=q,field=f,kind=k,reg=reg,source=s,
                           gold=gold if k=='aside' else None)

def filter_decision(d,g):
    if g['allow'] or not d['approved']:return d
    return dict(d,approved=False,action=None,reason='No uncertain side detail located. Rephrase the main claim.')

def fresh_tally(cases):
    metrics={}
    for label in ('all','clean'):
        retained=[c for c in cases if label=='all' or c['clean']]
        report={}
        for method in ('1.8','1.9','review'):
            ok=[x['actions'][method]==x['gold'] for x in retained]
            c=Counter(n=len(retained)//3)
            for i,k in enumerate(KINDS):c[k]=sum(ok[i::3])
            c['unwanted']=2*c['n']-c['qualified']-c['source']
            c['complete']=sum(all(ok[j:j+3]) for j in range(0,len(ok),3))
            c['wrong']=sum(x['actions'][method] is not None and x['actions'][method]!=x['gold'] for x in retained[::3])
            c['perfect_frames']=sum(all(ok[j:j+12]) for j in range(0,len(ok),12))
            report[method]=c
        metrics[label]=report
    return metrics

def evaluate(hits):
    check()
    torch.set_num_threads(2)
    w=Writer19()
    loc=Detail(w.features)
    cases=list(fresh({pair[0] for group in hits.values() for pair in group}))
    items=[(x['text'],x['reg'],x['source'],2024) for x in cases]
    base=Writer18(features=w.features).details(items)
    raw=w.details(items)
    proof=loc.check(raw,[t[1] for t in items])
    batch=[]
    for i,(x,b,d,g) in enumerate(zip(cases,base,raw,proof,strict=True)):
        final=filter_decision(d,g)
        x.update(actions={'1.8':b['action'],'1.9':d['action'],'review':final['action']},decision=d,evidence=g)
        batch.append(dict(final,trial=i))
    result=xdb18.apply(None,batch)
    assert [(e['trial'],e['action']) for e in result['events']]==[(d['trial'],d['action']) for d in batch if d['approved']]
    with gzip.open(ROOT/'results/traces19.jsonl.gz') as f:rows=[json.loads(x) for x in f]
    evidence=loc.check([x['decision'] for r in rows for x in r['records']],[t[1] for t in inputs(rows)])
    replay=[]
    for i,g in enumerate(evidence):
        x=rows[i//4]['records'][i%4]
        d=filter_decision(x['decision'],g)
        x['decision']=d
        x['predictions']={'review':d['action']}
        replay.append(d)
    storage=persist(rows,w,replay)
    recall(rows)
    return dict(overlap=hits,independent=fresh_tally(cases),audit_stored=len(result['events']),
                replay_storage=storage,replay=tally(rows)['groups'],cases=cases,replay_evidence=evidence)

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--initialize',action='store_true')
    args=cli.parse_args()
    check(args.initialize)
    report=evaluate(matches())
    print(report['independent'],report['replay']['clean'],report['overlap'])
    write(ROOT/'results/detail19.json',report)
