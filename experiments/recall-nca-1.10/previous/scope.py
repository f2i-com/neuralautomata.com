"""Select shared predicates. The selector sees only grammatical descriptors, no names or values."""
from pathlib import Path
import json
import numpy as np
from functools import lru_cache

ROOT=Path(__file__).resolve().parent
AUX=['do','be','either']
FOCUS=['plain','both','first','last','field']
# field is an explicit noun like 'city'. A slot at index 6 means no noun.
def features(frames,aux,focus,field):
    rows=[]
    for i,f in enumerate(frames):
        rows.append([int(f['verb']==k) for k in AUX[:2]]+[int(aux==k) for k in AUX]+
                    [int(focus==k) for k in FOCUS]+[int(f['rel']==k) for k in range(6)]+
                    [int(field==k) for k in range(6)]+
                    [int(f['root']),int(f['last']),int(f['first']),int(f['inside']),
                     int(f['single']),int(f['passive']),int(f['same']),int(f['live'])])
    return np.asarray(rows,dtype=np.float64)

@lru_cache(maxsize=6)
def weights(seed):
    obj=json.loads((ROOT/f'runs/scope-{seed}.json').read_text())
    return [np.array(v,dtype=float) for v in obj['weights']]

def select(seed,frames,aux,focus,field,mode):
    if mode=='last':return [float(i==len(frames)-1) for i in range(len(frames))]
    if mode=='all':return [1.]*len(frames)
    w,b,u,c=weights(seed)
    h=np.maximum(0,features(frames,aux,focus,field)@w.T+b)
    logits=(h@u.T+c).ravel().clip(-40,40)
    return (1/(1+np.exp(-logits))).tolist()
