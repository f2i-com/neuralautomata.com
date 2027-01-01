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
