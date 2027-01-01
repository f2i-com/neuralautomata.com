"""Training examples are typed sequences. Capital letters label name *mentions*.
An event like 'p:BA' means B acts upon A, even if A occurred earlier.
A standalone '-' after the colon marks an incidental or hypothetical mention.
Neither the runtime lexer nor the training file contains dialogue answers.
"""
from pathlib import Path
import random
import numpy as np
ROOT=Path(__file__).resolve().parent
VOC='pad n c l j v p g like live work is pron obj who whom whose where and but with by in as , the it one that no old doubt repair from to at on of home gets has pref each both then while so visit a for withdraw'.split()
ID={w:i for i,w in enumerate(VOC)}
L=40
PIVOTS=set('cljvpg')
# Abstract grammar supports a relative clause before or after the main verb,
# passive and fronted objects, shared arguments and changes of discourse focus.
PATTERNS="""
A v:AB B
A is p:BA by B
B is the one A v:AB
it is B that A v:AB
B is who A v:AB
A is the one who v:AB B
the one A v:AB is B
the one who v:AB B is A
A v:AB B who v:BC C
A v:AB B , who v:BC C
A v:AB B , whom C v:CB
A v:AB B and v:AC C
A v:AB B and pron v:AC C
A v:AB B and C v:CD D
A v:AB B , C v:CD D
A v:AB B and C v:CB obj
A v:AB B and C is p:DC by D
A v:AB B , who is p:CB by C
A v:AB B , who v:BC C , who v:CD D
A is p:BA by B , who v:BC C
A is p:BA by B , who is p:CB by C
A is p:BA by B , who is p:CB by C , who is p:DC by D
A is p:BA by B , who v:BC C , who is p:DC by D
A v:AB B , who is p:CB by C , who v:CD D
A is p:BA by B , who v:BC C , who v:CD D
A v:AB B , who v:BC C , who is p:DC by D
A is p:BA by B , who is p:CB by C , who is p:DC by D , who is p:ED by E
A v:AB B , who is p:CB by C , who is p:DC by D
A v:AB B , C v:CD D , and E v:EF F
A v:AB B , C v:CD D , E v:EF F , and G v:GH H
A v:AB B , who v:BC C , who v:CD D and v:CE E
A v:AB B , who v:BC C , who v:CD D , and E v:EF F
A v:AB B , who v:BC C , who v:CD D , who v:DE E
A is p:BA by B and C is p:DC by D
A is p:BA by B and is p:CA by C
A is p:BA by B , with C g:CB obj
A v:AB B , with C g:CB obj
A v:AB B with C g:CD D
A , p:BA by B , v:AC C
A , who v:AB B , v:AC C
A who v:AB B v:AC C
A , whom B v:BA , v:AC C
A , who is p:BA by B , v:AC C
A , who v:AB B , is p:CA by C
A , who v:AB B , v:AC C , who v:CD D
A , who v:AB B and v:AC C , v:AD D
A v:AB B , who v:BC C and v:BD D
A v:AB B , who v:BA obj
A , p:BA by B , is p:CA by C
A , p:BA by B , who v:BC C
A is p:BA by B , with C g:CD D
A v:AB and v:AB B
A v:AB , v:AB and v:AB B
A v:AB B and v:AB obj
A v:AB B , then v:AC C
A v:AB B while C v:CD D
A v:AB B but C v:CD D
B is the one A v:AB and v:AB
B is the one A v:AB and C v:CB
B is the one A v:AB , while C v:CD D
B is the one A v:AB and C is the one D v:DC
A is the one who v:AB B and v:AC C
A is the one who v:AB B , who v:BC C
A , p:BA by B , who is p:CB by C
A , who v:AB B , is the one C v:CA
A v:AB B , then C v:CD D and E v:EF F
A v:AB B , while C v:CD D , who v:DE E
A v:AB B , who v:BC C , who v:CD D , who v:DE E
A is g:AB B , who is g:BC C
A is g:AB B and g:AC C
A is g:AB B while C is g:CD D
A is p:BA by B , p:CB by C
A v:AB B , but no v:- C
A no v:- B , but v:AC C
A old v:- B but v:AC C
A old p:- by B but is p:CA by C
A v:AB B , no C
A v:AB B , repair C
A v:AB B and C v:CD D , who v:DE E
A v:AB B , repair D v:DC C
A v:AB B , repair v:AC C
A has B v:BA
A gets v:BA from B and v:AC C
A gets v:BA from B , who v:BC C
A v:AB B , who gets v:CB from C
A v:AB B , while C gets v:DC from D
A v:AB B , with C g:CD D
A v:AB B , who v:BC C while D v:DE E
A v:AB B and C v:CD D , who v:DE E
A v:AB B , who v:BC C , while D v:DE E
"""
ATTRS=[
    [('like c','like c:@'),('pref is c','pref is c:@'),('like the pref c','like the pref c:@')],
    [('live in l','live in l:@'),('live l home','live l:@ home'),('is live in l','is live in l:@')],
    [('work as a j','work as a j:@'),('is a j','is a j:@'),('work as j','work as j:@')]]
MIXED="""
A XA
A XA and YA
A XA , YA and Z
A XA , and pron YA
A XA , where pron YA
A XA , where pron YA and Z
A XA , where B YB
A XA , where pron YA and v:AB B
A XA , where pron YA and v:AB B , who ZB
A XA , where pron YA , and v:AB B , who v:BC C
A XA , where pron YA and v:AB B , a j:B
A XA , who v:AB B , who v:BC C
A XA , who v:AB B and v:AC C
A , who XA and YA , v:AB B , who ZB
A , who XA , v:AB B , who YB and ZB
A is p:BA by B , who is p:CB by C , who YC
A v:AB B , who v:BC C , who YC and ZC
A XA , YA and ZA , while B XB and YB
A XA and YA , but B XB and YB
A p:- B old and YA
A XA but B old Y0
A XA and B doubt v:- C
A XA and B YB
A XA , B YB and C ZC
A XA while B YB
A XA , while B YB and ZB
A XA but B YB
A XA and v:AB B
A XA , v:AB B and YA
A XA and v:AB B , who YB
A XA and v:AB B , who v:BC C
A XA , where pron v:AB B
A XA , where pron v:AB B , who YB
A XA , where pron work as a j:A
A XA , where pron v:AB B , and YA
A XA , with B g:BC C
A XA , is p:BA by B
A , who XA , YA
A , who XA , v:AB B
A , who XA and YA , v:AB B
A , who XA , v:AB B , who ZB
A , who XA , v:AB B , who v:BC C
A , who XA , is p:BA by B
A , who v:AB B , YA
A , whom B v:BA , YA
A , who is p:BA by B , YA
A , a j:A , v:AB B
A , a j:A , XA
A , the j:A , v:AB B , who YB
A , the j:A , XA and v:AB B
A , a j:A who XA , v:AB B
A , a j:A , v:AB B , a j:B
A v:AB B , a j:B who YB
A v:AB B , who XB
A v:AB B who XB
A v:AB B , who XB and YB
A v:AB B , whose pref is c:B
A v:AB B , the j:B
A v:AB B , a j:B
A v:AB B , who XB , where pron YB
A v:AB B and YA
A v:AB B , then YA
A v:AB B and C YC
A v:AB B , who v:BC C , who YC
A v:AB B while C YC
A v:AB B , who YB , and Z
A is p:BA by B , who YB
A is p:BA by B and XA
A is p:BA by B , a j:B
A is the one B v:BA and XA
A XA and is the one B v:BA
the j:A is A , who XA
the j:A A v:AB B
a j:A , A XA
in l:- , A XA
A XA but no Y0
A old X0 , but YA
A XA , repair YA
A XA , no l:-
A like c:A , no c:-
A like c:A , repair like c:A
A live in l:A , repair live in l:A
A XA but visit l:-
A visit l:- but YA
A XA , so the c:- is for B
the c:- is for A , B YB
A XA and the c:- is for B
A XA , and B is doubt Y0
A doubt X0 but B YB
A doubt v:- B , but C YC
A XA , but B no v:- C
A XA , while B old Y0
A XA and B YB , while C v:CD D
A XA , who YA , v:AB B
A XA , where B v:BC C
A XA with B , who YB
A XA , where pron v:AB B who ZB
A XA and YA , while B ZB
A XA and YA , and B ZB
A XA , YA and v:AB B
A XA , YA , and v:AB B
A XA and v:AB B and YA
A XA and YA and Z
A XA , then pron YA
A XA , who v:AB B
A XA , repair D YD
"""

def patterns():
    for seq in PATTERNS.strip().splitlines():yield seq
    for seq in MIXED.strip().splitlines():yield seq
    for s in ['A doubt v:- B','A no v:- B','A visit l:-','A old work as a j:-','the c:- is for A','the l:- is for A','A no like c:-','A is doubt a j:-','A old live in l:-','A doubt live in l:-','A old v:- B and v:- C']:
        yield s

def expand(pattern,rng):
    values=rng.sample(ATTRS,3)
    out=[]
    for w in pattern.split():
        if w[0] in 'XYZ':
            who=w[1:] or 'A'
            if who=='0':who='-'
            out.extend(rng.choice(values['XYZ'.index(w[0])])[1].replace('@',who).split())
        else:out.append(w)
    return out

def generate(rng):
    phrase=rng.choice(ALL)
    w=expand(phrase,rng)
    if rng.random()<.4:
        w=rng.choice([['repair'],[','],['in',','],['the',','],['in','the',','],['with','the',','],['at',','],['for',','],['and'],['but']])+w
    if rng.random()<.30:w+=rng.choice([['in','the'],['for','the'],['with','the'],['on'],['at','the'],['to','the'],[',']])
    encoded=[]
    for token in w:
        if token=='the' and rng.random()<.18:continue
        if token=='and' and rng.random()<.14:encoded.append(',')
        if token==',' and rng.random()<.15:continue
        encoded.append(token)
    return encode(encoded)

def encode(words):
    loc={w:i for i,w in enumerate(words) if w[0].isupper()}
    x=np.zeros(L,np.int64); y=np.full((L,2),-100,np.int64)
    assert len(words)<=L
    for i,w in enumerate(words):
        kind,_,target=w.partition(':')
        x[i]=ID['n' if w in loc else kind]
        if target:
            if target=='-':y[i,0]=L
            elif target in loc:y[i,0]=loc[target]
            else:
                assert len(target)==2,(words,target)
                y[i]=loc[target[0]],loc[target[1]]
    return x,y

ALL=list(patterns())
def data(seed,n):
    rng=random.Random(seed)
    x,y=zip(*(generate(rng) for _ in range(n)))
    return np.stack(x),np.stack(y)
