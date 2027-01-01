"""Diagnostic interventions on predicted roles, without refitting any models."""
from collections import Counter
import json,gzip,torch
from lnca.io import ROOT,write
from net14 import load,pair_features
from policy14 import rank,ORDER

def read(k):
    p=ROOT/'results'/f'{k}.json'
    if p.exists():return json.loads(p.read_bytes())
    return [json.loads(line) for line in gzip.open(ROOT/'results'/f'{k}.jsonl.gz')]

def replay(model,tags):
    ids,a,b,x=pair_features([(t['word'],t['role']) for t in tags])
    probs=model(torch.from_numpy(x)).double().sigmoid().numpy()
    order,_=rank(ids,a,b,probs)
    goals=[i for i,t in enumerate(tags) if t['role']=='target']
    starts=[t['emit'] for t in tags if t['role']=='start']
    return [starts[0],[tags[i]['emit'] for i in order]] if len(starts)==1 and 0<len(order)<=6 and goals==order[-1:] else None

def swap(tags,other):
    # Replace only the open/skip decision, retaining every operation and the start.
    return [v if u['role'] in ('','open') and v['role'] in ('','open') else u for u,v in zip(tags,other,strict=True)]

def cause(r):
    if r['strict']['1.5']:return 'correct'
    if r['strict']['ungated']:return 'veto_of_correct'
    goal=[t['emit'] for t in r['tags'] if t['role']=='target']
    links=[t['emit'] for t in r['tags'] if t['role'] in ('prefix','link')]
    if goal!=r['gold'][1][-1:]:return 'goal'
    if Counter(links)!=Counter(r['gold'][1][:-1]):return 'links'
    return 'order'

@torch.inference_mode()
def main():
    torch.set_num_threads(2)
    model=load(ORDER)
    output={}
    for k in ['fresh','first','second']:
        rows=read(k)
        metrics={}
        for group,items in [('all',rows),('reorder',[r for r in rows if r['category']=='reorder'])]:
            counts=Counter()
            for r in items:
                old,new=r['old_tags'],r['tags']
                assert [t['word'] for t in old]==[t['word'] for t in new]
                assert replay(model,old)==r['plans']['old_ungated']
                assert replay(model,new)==r['plans']['ungated']
                for name,tags in [('old',old),('old_with_new_markers',swap(old,new)),
                                  ('new_with_old_markers',swap(new,old)),('new',new)]:
                    counts[name]+=replay(model,tags)==r['gold']
            metrics[group]=dict(n=len(items),ungated=counts,outcomes=Counter(cause(r) for r in items))
        metrics['gains']=[r['id'] for r in rows if r['strict']['1.5'] and not r['strict']['1.4']]
        metrics['losses']=[r['id'] for r in rows if r['strict']['1.4'] and not r['strict']['1.5']]
        output[k]=metrics
        print(k,metrics['reorder'])
    write(ROOT/'results/diagnosis.json',output)

if __name__=='__main__':main()
