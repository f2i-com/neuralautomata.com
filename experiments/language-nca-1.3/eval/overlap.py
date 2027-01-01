"""Post-evaluation lexical audit of the selected role head's own training stream."""
from collections import Counter
import json,re
from lnca.io import ROOT,write
from syntax13 import DEFAULT
from variety import varied
from freeze import check

def normalized(q, name):
    return tuple('@' if w.casefold()==name.casefold() else w.casefold()
                 for w in re.findall(r'[^\W_]+',q))

def fourgrams(t):
    return set(zip(t,t[1:],t[2:],t[3:]))

def main():
    check()
    meta=json.loads((ROOT/f'results/fit-{DEFAULT}.json').read_bytes())
    assert meta['variant']=='varied'
    panel=json.loads((ROOT/'challenge/panel.json').read_bytes())
    results=json.loads((ROOT/'results/fresh.json').read_bytes())
    questions=[normalized(r['question'],r['start']) for r in panel]
    words=set()
    substrings=set()
    exact=set()
    targets=set(questions)
    counts=Counter()
    for q,reg,fields,_ in varied(meta['seed'],meta['steps']*meta['batch']):
        t=normalized(q,next(iter(reg)))
        assert '@' in t
        if t in targets:exact.add(t)
        words.update(t)
        substrings.update(fourgrams(t))
        counts[str(len(fields))]+=1
    assert dict(counts)==meta['by_depth']
    examples=[]
    totals={}
    for t,x,r in zip(questions,panel,results,strict=True):
        assert r['id']==x['id'] and r['question']==x['question']
        missing=sorted(set(t)-words)
        missing4=fourgrams(t)-substrings
        groups=['all','exact' if t in exact else 'new_frame',
                'unseen_word' if missing else 'seen_words',
                'unseen_fourgram' if missing4 else 'seen_fourgrams']
        for k in groups:
            c=totals.setdefault(k,Counter())
            c['n']+=1
            for name in ['1.2',DEFAULT]:c[name]+=r['strict'][name]
        examples.append(dict(id=r['id'],match=t in exact,unseen_words=missing,
                             unseen_fourgrams=len(missing4),fourgrams=len(fourgrams(t))))
    report=dict(checkpoint=DEFAULT,training_by_depth=counts,totals=totals,examples=examples)
    write(ROOT/'results/overlap.json',report)
    print(totals)

if __name__=='__main__':main()
