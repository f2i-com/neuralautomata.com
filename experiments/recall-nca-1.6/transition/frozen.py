"""Float64 replay of the shared 1.4 rule. One complete 4 × 4 grid per call."""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
from pathlib import Path
import csv,json
import numpy as np
ROOT=Path(__file__).resolve().parent
NAMES='Will Bill Maya Tess Luca Noor Ava Kai Zara Hugo Iris Finn Rosa Theo Lina Jude'.split()
VALUES=NAMES+'red blue green gold Unknown Conflict'.split()
MASKS={'input':[0],'inverse':list(range(1,16)),'all':list(range(16)),'none':[],'reader':[15]}
def save(path,rows):
    with (ROOT/path).open('w',encoding='utf8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]))
        w.writeheader();w.writerows(rows)
def dump(path,data):(ROOT/path).write_bytes((json.dumps(data,indent=2,allow_nan=False)+'\n').encode())
def links():
    mat=np.zeros((16,16))
    for i in range(1,16):
        if i>=4:mat[i,i-4]=1
        if i%4:mat[i,i-1]=1
        mat[i]/=mat[i].sum()
    return mat
N=links()
def mixing(rate=.2):
    mat=(1-rate)*np.eye(16)+rate*N
    mat[0,0]=1.
    return mat
MIX=mixing()

class Frozen:
    def __init__(self,seed):
        with np.load(ROOT/'weights.npz',allow_pickle=False) as f:
            self.w={k.split('.',1)[1]:f[k].astype(float) for k in f.files if k.startswith(f'{seed}.')}
        self.keys=self.w['keys'].reshape(64,64)
        assert np.array_equal(self.keys@self.keys.T,np.eye(64))
        h=np.tanh(self.w['control.0.weight'].T)
        raw=np.clip(.5+(h@self.w['control.2.weight'].T)/6,0,1).reshape(8,2,2)
        both=(raw+raw[:,:,::-1])/2
        for a in (0,2):
            both[a]=(raw[a]+raw[a+1,:,::-1])/2
            both[a+1]=both[a,:,::-1]
        self.gates=both.reshape(8,4)
        assert np.array_equal(self.gates[:2],[[1,0,1,0],[0,1,0,1]])
        assert np.allclose(self.gates[5,2:],0,atol=0)
        assert not self.gates[[4,6,7]].any()
        self.mix=MIX
    def logits(self,z):
        # z is (..., 2 sources, 20 objects). The last two scores are status logits.
        w=self.w
        h=np.tanh(z.swapaxes(-2,-1)@w['features.0.weight'].T)
        score=(h@w['object_head.weight'].T+w['object_head.bias'])[...,0]
        q=np.tanh(h.sum(-2)@w['status_head.0.weight'].T+w['status_head.0.bias'])
        return np.concatenate([score,q@w['status_head.2.weight'].T+w['status_head.2.bias']],-1)
    def read(self,z):
        y=self.logits(z)
        e=np.exp(y-y.max(-1,keepdims=True))
        return e/e.sum(-1,keepdims=True)
    def encode(self,turn):
        a,key,v=turn
        return np.concatenate((self.keys[key],np.eye(21)[v,:20],self.gates[a]))
    def step(self,state,turn=None):
        memory,pulse=state
        sig=N@pulse
        if turn is not None:sig[0]=self.encode(turn)
        prior=self.mix@memory.reshape(16,-1)
        prior=prior.reshape(16,64,2,20)
        if sig.any():
            k,v,g=np.split(sig,[64,84],axis=1)
            z=np.einsum('id,idso->iso',k,prior)
            delta=g[:,:2,None]*v[:,None,:]-g[:,2:,None]*z
            prior+=k[:,:,None,None]*delta[:,None,:,:]
        return prior,sig
    def project(self,m):
        return (self.keys@m.reshape(64,40)).reshape(64,2,20)
    def initial(self):
        return np.zeros((16,64,2,20)),np.zeros((16,88))
    def run(self,turns,state=None,drain=6):
        if state is None:state=self.initial()
        for turn in turns:state=self.step(state,turn)
        for _ in range(drain):state=self.step(state)
        return state
    def query(self,state,key):
        m,s=self.run([(5,key,20)],state)
        assert np.array_equal(s[-1,:64],self.keys[key])
        return self.read(self.project(m[-1])[key,:])

def edit(R,D,key,cells,banks=(0,1),alpha=1):
    """Immutable recipient and donor. No target label or transcript is used."""
    out=R.copy()
    for s in banks:
        diff=D[cells,:,s]-R[cells,:,s]
        row=np.einsum('d,ido->io',key,diff)
        out[cells,:,s]+=alpha*key[None,:,None]*row[:,None,:]
    return out

def world(d):
    truth=[]
    for q in range(64):
        value=16+((q//4+d)%4) if q%4==0 else (q+1+d)%16
        if q==1:value=2-d
        truth.append(value)
    return [(a,q,v) for q,v in enumerate(truth) for a in range(2)],np.array(truth)
