"""Shared features for a small learned read controller, with NumPy runtime."""
import json
from pathlib import Path
from functools import lru_cache
import numpy as np

ROOT=Path(__file__).resolve().parent
ACTIONS=('continue','answer','stop')
def features(i,n,row,probs):
    # The controller has no name, token, relation identity or gold path.
    active=row[row.max(axis=-1)>1.e-7]
    tops=active.max(axis=-1)
    peak=float(tops.min()) if len(active) else 0.
    mixed=float((active.sum(axis=-1)-tops).max()) if len(active) else 0.
    mass=float(row.sum(axis=0).clip(0,1).sum())
    # Input depends on stage, total requested depth, continuous evidence
    # and probability mass assigned by the frozen neural readout.
    return np.array([i/6,n/6,probs[:12].sum(),probs[12:-2].sum(),probs[-2],probs[-1],
                     float(probs.max()),peak,mixed,min(3.,mass)/3],dtype=np.float64)

@lru_cache(maxsize=6)
def weights(seed):
    return [np.asarray(w,dtype=float) for w in json.loads((ROOT/f'controllers/read-{seed}.json').read_text())['weights']]

def network(x,w):
    a,b,c,d=w
    logits=np.maximum(0,x@a.T+b)@c.T+d
    z=np.exp(logits-logits.max(axis=-1,keepdims=True))
    return z/z.sum(axis=-1,keepdims=True)

def policy(i,n,row,probs,seed):
    score=network(features(i,n,row,probs),weights(seed))
    j=int(score.argmax())
    return ACTIONS[j],float(score[j])
