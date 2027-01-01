"""Held-out English questions and matched cellular read interventions."""
from collections import Counter
import json, numpy as np
from dialogue import Session,Reader,prior
from questions import decompose
from evaluate import ROOT,RESULT,check,write,digest,encode

SHA='e204f81fa4aaf91a794af1e3f0dff526f636a7583d77e065b2716f6245d9e508'
MODES=['1.10','restart','input','rule','1.11','given_plan']
def cases(folder='chainblind'):
    path=ROOT/folder/'queries.json'
    original=folder=='chainblind'
    assert digest(path)==(SHA if original else (ROOT/'replication/sha256.txt').read_text().strip().lower())
    data=json.loads(path.read_text(encoding='utf8'))
    count=10 if original else 8
    assert len(set(x['id'] for x in data))==len(data)==5*count
    assert Counter(len(x['fields']) for x in data)=={k:count for k in range(2,7)}
    return data

def evaluate(x,seed):
    old=prior.Session(Reader(seed))
    g=Session(Reader(seed))
    text='\n'.join(x['facts'])
    old.feed(text)
    g.feed(text)
    gold=dict(start=x['start'],fields=x['fields'])
    try:parsed=decompose(x['question'])
    except ValueError:parsed=None
    for mode in MODES:
        b=(old if mode=='1.10' else g).copy()
        try:
            if mode in ('1.10','1.11'):ans=b.ask(x['question'])[0]
            elif mode=='given_plan':ans=b.ask_path(gold)[0]
            elif parsed is None:ans=b.ask(x['question'])[0]
            else:
                ans=b.ask_path(parsed,access='input' if mode=='input' else 'routed',
                               controller='rule' if mode=='rule' else 'learned',restart=mode=='restart')[0]
        except ValueError:ans='Rejected'
        steps=getattr(b,'last_hops',[])
        yield dict(id=x['id'],depth=len(x['fields']),seed=seed,model=mode,question=x['question'],
                   expected=x['expected'],answer=ans,correct=int(ans==x['expected']),plan=encode(gold if mode=='given_plan' else parsed) if mode!='1.10' else '',
                   exact_plan=int(parsed==gold) if mode not in ('1.10','given_plan') else '',reads=len(steps),
                   ticks=b.ticks-g.ticks if mode!='1.10' else b.ticks-old.ticks,trace=encode(steps))

def interventions():
    """Change only the memory for the first read, leaving all dialogue text fixed."""
    for seed in range(1,6):
        base=Session(Reader(seed))
        base.feed('Mia: Lance trusts Alice.\nMia: Alice trusts Vera.\nMia: Dana trusts Otis.')
        base.wait(6)
        path=dict(start='Lance',fields=['trusts','trusts'])
        for label,cells in [('intact',[]),('edit_input',[0]),('edit_readout',[15]),('edit_all',list(range(16))),
                            ('erase_input',[0]),('erase_readout',[15]),('hold_readout',[15])]:
            g=base.copy()
            if label.startswith('edit'):g.edit('Lance','trusts','Mia','Dana',cells)
            elif label.startswith(('hold','erase')):g.damage(cells,permanent=label.startswith('hold'))
            for access in ('routed','input'):
                b=g.copy()
                ans=b.ask_path(path,access=access)[0]
                yield dict(seed=seed,condition=label,access=access,answer=ans,steps=len(b.last_hops),
                           ticks=b.ticks-g.ticks,trace=encode(b.last_hops))

def panel(folder,out):
    questions=cases(folder)
    rows=[r for seed in range(1,6) for x in questions for r in evaluate(x,seed)]
    write(out+'.csv',rows)
    by_id=lambda m:np.array([np.mean([r['correct'] for r in rows if r['model']==m and r['id']==x['id']]) for x in questions])
    score={}
    for mode in MODES:
        selected=[r for r in rows if r['model']==mode]
        delta=(by_id('1.11')-by_id(mode))*100
        sim=np.random.default_rng(11127).choice(delta,size=(10000,len(delta))).mean(1)
        score[mode]=dict(total=len(selected),correct=sum(r['correct'] for r in selected),
                by_depth={k:sum(r['correct'] for r in selected if r['depth']==k) for k in range(2,7)},
                by_seed=[sum(r['correct'] for r in selected if r['seed']==i) for i in range(1,6)],
                plan_correct=sum(r['exact_plan'] for r in selected) if mode not in ('1.10','given_plan') else None,
                improvement_pp=round(float(delta.mean()),2),interval_pp=np.percentile(sim,[2.5,97.5]).round(2).tolist())
        print(mode,score[mode]['correct'],score[mode]['by_depth'],flush=True)
    (RESULT/(out+'.json')).write_text(json.dumps(score,indent=2)+'\n')

def main():
    check()
    write('interventions.csv',list(interventions()))
    panel('chainblind','multi_hop')
    panel('replication','replication')

if __name__=='__main__':main()
