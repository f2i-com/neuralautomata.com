"""Reader results. Resample whole matched story families with replacement."""
import collections, gzip, json, random, sys
from pathlib import Path

root = Path(__file__).resolve().parent
variants = ['previous','literal','names','rules','current','seed23','seed47']
def paired(rows, control, target='current'):
    diffs = collections.defaultdict(list)
    for r in rows:
        diffs[r['family']].append(int(r[target]['correct'])-int(r[control]['correct']))
    gains = sum(n==1 for d in diffs.values() for n in d)
    losses = sum(n==-1 for d in diffs.values() for n in d)
    keys = list(diffs)
    counts = {k:(sum(d),len(d)) for k,d in diffs.items()}
    rng=random.Random(26)
    def sample():
        a=b=0
        for k in rng.choices(keys,k=len(keys)):
            delta,size=counts[k]
            a+=delta
            b+=size
        return round(100*a/b,2)
    distribution=sorted(sample() for _ in range(10000)) if gains or losses else [0]*10000
    return dict(gains=gains,losses=losses,points=round((gains-losses)*100/len(rows),2),
                interval=[distribution[249],distribution[9749]])

def score(rows):
    def variant(v):
        return dict(content=sum(r[v]['content'] for r in rows),
            correct=sum(r[v]['correct'] for r in rows),
            wrong_answer=sum(r[v]['action']=='ANSWER' and not r[v]['content'] for r in rows),
            unsupported=sum(r[v]['action']=='ANSWER' and r['gold']['action']!='ANSWER' for r in rows),
            missed=sum(r[v]['action']!='ANSWER' and r['gold']['action']=='ANSWER' for r in rows),
            perfect_stories=sum(all(r[v]['correct'] for r in rows if r['id']==k) for k in set(r['id'] for r in rows)))
    categories={}
    for c in sorted(set(r['category'] for r in rows)):
        g=[r for r in rows if r['category']==c]
        categories[c]=dict(n=len(g),**{v:sum(r[v]['correct'] for r in g) for v in variants})
    return dict(n=len(rows),stories=len(set(r['id'] for r in rows)),families=len(set(r['family'] for r in rows)),
        models={v:variant(v) for v in variants},categories=categories,
        vs={v:paired(rows,v) for v in variants if v!='current'})

if __name__=='__main__':
    with gzip.open(root/'results/comparison.jsonl.gz') as f:
        rows=[json.loads(line) for line in f]
    data={k:score([r for r in rows if r['set']==k]) for k in ['panel','stress','previous']}
    p=root/'results/summary.json'
    if '--verify' in sys.argv:assert data==json.loads(p.read_bytes())
    else:p.write_text(json.dumps(data,indent=2)+'\n',encoding='utf8',newline='\n')
    for k,d in data.items():
        print(k,d['models']['current'],d['vs']['previous'])
        print({c:[g['current'],g['n']] for c,g in d['categories'].items()})
