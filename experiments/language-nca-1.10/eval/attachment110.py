"""Post-study diagnostic. Move doubt between claims. Only the simple ordinal pair changes the word bag."""
from collections import Counter
from itertools import permutations
import random
import torch
from lnca.tokens import FIELDS,GROUPS,PERSON,SOURCE
from lnca.planner import EDGES
from lnca.io import ROOT,write
from train18 import TOKEN
from .worlds import NAMES
from writer110 import Writer110,description

LABELS={'city':'city','colour':'colour','job':'job','trusts':'trust','helps':'help','follows':'following'}
def pairs():
    rng=random.Random(171024)
    for a,b in permutations(FIELDS,2):
        for i,s in enumerate(SOURCE):
            reg=dict(zip(rng.sample(NAMES,12),rng.sample(PERSON,12)))
            p,q,v,w=list(reg)[:4]
            ops=[]
            for j,(n,f,value) in enumerate(((p,a,v),(q,b,w))):
                target=reg[value] if f in EDGES else GROUPS[f][(i+j)%4]
                ops.append(['WRITE',s,reg[n],f,target])
            x,y=[description(op,reg) for op in ops]
            base=x+' and '+y+'. '
            variants={
              'adjacent':['I think '+x+', but I know '+y+'.','I know '+x+', but I think '+y+'.'],
              'local_modal':[x+', perhaps. '+y+'.',x+'. '+y+', perhaps.'],
              'ordinal':[base+'I am unsure about the '+k+' fact.' for k in ('first','second')],
              'ordinal_contrast':[base+'I am unsure about the '+k+' fact but certain of the '+other+' fact.'
                                  for k,other in [('first','second'),('second','first')]],
              'field_contrast':[base+'I am unsure about the '+LABELS[f]+' claim but certain of the '+LABELS[g]+' claim.'
                                for f,g in [(a,b),(b,a)]],
              'field_swapped':[base+'The '+LABELS[f]+' claim is uncertain, but the '+LABELS[g]+' claim is confirmed.'
                               for f,g in [(a,b),(b,a)]]}
            for kind,texts in variants.items():
                if kind!="ordinal":assert sorted(TOKEN.findall(texts[0].lower()))==sorted(TOKEN.findall(texts[1].lower()))
                yield kind,reg,s,ops,texts

def run(writer):
    cases=list(pairs())
    data=[(t,reg,s,2021) for _,reg,s,_,texts in cases for t in texts]
    decisions=writer.details(data)
    total={}
    examples={}
    for i,(kind,reg,s,ops,texts) in enumerate(cases):
        c=total.setdefault(kind,Counter())
        valid=[]
        for j,d in enumerate(decisions[2*i:2*i+2]):
            first=d['claims'][j]
            second=d['claims'][1-j]
            correct=first['status']=='ASK' and first['candidate']==ops[j]
            clear=second['status']=='REVIEW' and second['candidate']==ops[1-j]
            valid.append(correct and clear)
            c.update(reports=1,targeted=int(correct),direct=int(clear),exact=int(valid[-1]),
                     both_ask=int(first['status']==second['status']=='ASK'),
                     unasked_review=int(first['status']=='REVIEW'))
        c.update(pairs=1,swapped=int(all(valid)))
        if not all(valid) and kind not in examples:
            examples[kind]=dict(texts=texts,ops=ops,statuses=[[c['status'] for c in d['claims']] for d in decisions[2*i:2*i+2]])
    return dict(scope='Post-study controls with fixed wording and equal token counts. Only the ordinal-only test changes a word.',results=total,examples=examples)

if __name__=='__main__':
    torch.set_num_threads(2)
    report=run(Writer110())
    write(ROOT/'results/attachment110.json',report)
    print(report['results'])
