"""Stateless candidate pooling. The original learned scoring heads remain frozen."""
import numpy as np
from base.frozen.recall import Network

MODES = ('sum','max','scaled')

def checked(rows, valid=None):
    x = np.asarray(rows, dtype=np.float64)
    if x.ndim < 2 or min(x.shape[-2:]) == 0 or not np.isfinite(x).all() or (x < 0).any():
        raise ValueError("Expected finite nonnegative [...,speakers,candidates] tensor")
    if valid is not None:
        mask = np.broadcast_to(np.asarray(valid, dtype=bool), x.shape[:-1])
        x = np.where(mask[...,None], x, 0.)
    return x

def gain(x):
    mass = x.sum(axis=-1, dtype=np.float64)
    top = mass.max(axis=-1, keepdims=True)
    total = mass.sum(axis=-1, keepdims=True)
    g = np.divide(np.minimum(total,1.), top, out=np.ones_like(top), where=top>0)
    return np.maximum(1., g)

def pool(rows, mode='sum', valid=None):
    x = checked(rows, valid)
    if mode == 'sum':
        u = x.sum(axis=-2)
    elif mode in ('max','scaled'):
        u = x.max(axis=-2)
        if mode == 'scaled':
            u = u * gain(x)
    else:
        raise ValueError(mode)
    return u.clip(0,1)

def read(net, rows, mode='sum', valid=None):
    return Network.read(net, pool(rows,mode,valid)[...,None,:])

def logits(net,u):
    """Pre-softmax diagnostic for JS parity checks."""
    m = net.m
    h = np.tanh(u.sum(-1,keepdims=True) @ m['status.0.weight'].T + m['status.0.bias'])
    status = h @ m['status.2.weight'].T + m['status.2.bias']
    return np.concatenate([u*m['candidate.weight'][0,0]+m['candidate.bias'][0],status],-1)
