"""Independent float64 implementation of the two published 1.3 models."""
from pathlib import Path
import os
os.environ["OPENBLAS_NUM_THREADS"]="1"
os.environ["MKL_NUM_THREADS"]="1"
import numpy as np

ROOT=Path(__file__).resolve().parent
I=np.arange(16)
DIST=I//4+I%4
ROWS=np.eye(16)
LINK=np.zeros((16,16))
for i in range(1,16):
    if i>=4:LINK[i,i-4]=1
    if i%4:LINK[i,i-1]=1
    LINK[i]/=LINK[i].sum()
MIX=.75*ROWS+.25*LINK
MIX[0,0]=1


def prob(logits):
    e=np.exp(logits-logits.max(-1,keepdims=True))
    return e/e.sum(-1,keepdims=True)


def reset(bank):
    return np.zeros(bank.shape[:-1]),bank,np.zeros((*bank.shape[:-2],22))


def swap(bank, donor, key, mask, strength=1.):
    """Replace the given unit-vector projection in selected cells only."""
    shift=np.einsum('...d,...cdv->...cv',key,donor-bank)
    return bank+strength*key[...,None,:,None]*shift[...,None,:]*mask[...,None,None]


def fixtures():
    seed=45291
    def shuffle():
        nonlocal seed
        order=list(range(16))
        for j in range(15,0,-1):
            seed=(1664525*seed+1013904223)%(2**32)
            q=(seed*(j+1))//2**32
            order[j],order[q]=order[q],order[j]
        return order
    orders=np.array([[shuffle(),shuffle()] for _ in range(12)])
    case=np.arange(12)[:,None]
    a=(I+case//3)%4
    b=(a+1+case%3)%4
    truths=np.stack((a,b),1)
    colours=np.take_along_axis(truths,orders,axis=-1)
    history=np.stack([orders,np.full_like(orders,20),16+colours],-1).reshape(24,-1)
    return history,truths,orders


class Frozen:
    def __init__(self,family,seed=1,reverse=False):
        with np.load(ROOT/"weights.npz") as w:
            self.vocab,self.first,self.second,self.reader=[
                w[f"{family}_{seed}_{key}"].astype(float) for key in ("vocab","first","second","reader")]
        self.u=self.vocab[:16,:16]
        np.testing.assert_array_equal(self.u@self.u.T,ROWS)
        self.src,self.dst=(15,0) if reverse else (0,15)
        self.dist=DIST[::-1] if reverse else DIST
        self.links=LINK[::-1,::-1] if reverse else LINK
        self.p=MIX[::-1,::-1] if reverse else MIX
        if family=="isolated":self.p=ROWS

    def controller(self,f):
        y=np.tanh(f@self.first.T)@self.second.T
        strength=f.sum(-1,keepdims=True)/(1+np.exp(-y[...,:3]))
        return *np.split(strength,3,-1),np.tanh(y[...,3:])

    def step(self,state,word=None,no_mix=False):
        k,m,s=state
        s=self.links@s
        if word is not None:s[...,self.src,:]=self.vocab[word]
        a,w,e,v=self.controller(s[...,16:])
        if not no_mix:m=(self.p@m.reshape(-1,16,128)).reshape(m.shape)
        proj=np.einsum("...i,...ij->...j",k,m)
        m=m+k[...,None]*(w*v-e*proj)[...,None,:]
        return k+a*(s[...,:16]-k),m,s

    def encode(self,history,wait=6,no_mix=False):
        state=reset(np.zeros((len(history),16,16,8)))
        for word in history.T:state=self.step(state,word,no_mix)
        for _ in range(wait):state=self.step(state,no_mix=no_mix)
        return state

    def query(self,state,who,no_mix=False):
        for word in [who,20]+[None]*7:
            state=self.step(state,word,no_mix)
        k,m,_=state
        return prob(np.einsum("...i,...ij->...j",k[...,self.dst,:],m[...,self.dst,:,:])@self.reader.T),state

    def transfer(self,no_mix=False,clamp=None):
        """After reset, derive the exact map for a private nine-step query.
        The name finds a zero key. Only the next word, likes, can write.
        Resolve the linear part and the 8-dimensional bias independently.
        """
        latch,write,erase,val=self.controller(self.vocab[[0,20],16:])
        a=latch[0,0]
        q=np.column_stack((ROWS,np.zeros((16,8))))
        for t in range(9):
            if not no_mix:q=self.p@q
            active=self.dist==t-1
            q[active]*=1-a*a*erase[1,0]
            q[active,16:]+=a*write[1,0]*val[1]
            if clamp is not None:q[clamp]=0
        coeff=q[self.dst]*a*(1-latch[1,0])
        return coeff[:16],coeff[16:]

    def branch(self,bank,wait=0,no_mix=False):
        row,bias=self.transfer(no_mix)
        if not no_mix:row=row@np.linalg.matrix_power(self.p,wait)
        read=np.einsum("c,...cdv->...dv",row,bank)
        return prob((self.u@read+bias)@self.reader.T)
