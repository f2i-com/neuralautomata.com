"""Tiny two-dimensional word association test. Run with Python 3.10+ and NumPy."""
import os
for k in ('OPENBLAS_NUM_THREADS','OMP_NUM_THREADS','MKL_NUM_THREADS','BLIS_NUM_THREADS'):
    os.environ[k]='1'
import numpy as np
import sys,json,time
from pathlib import Path
N=4
names='Will Bill Maya Tess Luca Noor'.split()
colors='red blue green gold'.split()
tokens=names+colors+['likes']
V=len(tokens)
def cases(hold):
    rows=[]
    for a in range(6):
        for b in range(6):
            if a==b: continue
            for c in range(4):
                for d in range(4):
                    if ((c+d+a+b)%4==0)!=hold: continue
                    for q in [a,b]:
                        rows.append([a,10,6+c,b,10,6+d,q,10]+[-1]*7+[c if q==a else d])
    return np.array(rows)
def init(K,H,seed):
    rg=np.random.default_rng(seed)
    W=rg.normal(size=(H*5+V,K*(H+1) if K>1 else H)).astype('f')
    W[:5*H]*=1.12/np.sqrt(5*H)
    W[5*H:]*=.8
    if K>1:
        W[:5*H,:K] *= 1.35
        W[:5*H,K:]=W[:5*H,K:]*.76+np.tile(rg.normal(size=(5*H,H)).astype('f')*.82/np.sqrt(5*H),(1,K))
    O=rg.normal(size=(H,4)).astype('f')/H**.5
    return [W,O]
def soft(x):
    z=np.exp(x-x.max(-1,keepdims=True))
    return z/z.sum(-1,keepdims=True)
def run(P,X,K,train=False,block=False,flat=False):
    W,O=P; H=O.shape[0]; B=len(X); tape=[]
    s=np.zeros((B,N,N,H),dtype=W.dtype)
    size=B*N*N; mid=5*H
    for word in X[:,:-1].T:
        f=np.zeros((B,N,N,mid+V),dtype=W.dtype)
        f[:,:,:,:H]=s
        if not block:
            f[:,1:,:,H:2*H]=s[:,:-1]
            f[:,:-1,:,2*H:3*H]=s[:,1:]
            f[:,:,1:,3*H:4*H]=s[:,:,:-1]
            f[:,:,:-1,4*H:5*H]=s[:,:,1:]
        idx=np.where(word>=0)[0]; f[idx,0,0,mid+word[idx]]=1
        x=f.reshape(size,-1); u=x@W
        if K>1:
            g=soft(u[:,:K])
            if flat:g.fill(1/K)
            a=np.tanh(u[:,K:]).reshape(size,K,H)
            z=(a*g[:,:,None]).sum(1)
        else:
            a=z=np.tanh(u);g=None
        s=.25*s+.75*z.reshape(s.shape)
        if train:tape.append((x,g,a,z))
    last=s[:,-1,-1]; probs=soft(last@O)
    if not train:return probs
    y=X[:,-1]; loss=-np.log(probs[np.arange(B),y]+1e-20).mean()
    probs[np.arange(B),y]-=1; probs/=B
    dO=last.T@probs; ds=np.zeros_like(s);ds[:,-1,-1]=probs@O.T
    dW=np.zeros_like(W)
    for x,g,a,z in reversed(tape):
        dz=.75*ds.reshape(size,H)
        if K>1:
            dg=g*((a-z[:,None,:])*dz[:,None,:]).sum(2)
            da=(1-a*a)*g[:,:,None]*dz[:,None,:]
            du=np.concatenate((dg,da.reshape(size,-1)),1)
        else:du=dz*(1-a*a)
        dW+=x.T@du
        df=(du@W.T).reshape(B,N,N,-1)
        ds=.25*ds+df[:,:,:,:H]
        ds[:,:-1]+=df[:,1:,:,H:2*H]
        ds[:,1:]+=df[:,:-1,:,2*H:3*H]
        ds[:,:,:-1]+=df[:,:,1:,3*H:4*H]
        ds[:,:,1:]+=df[:,:,:-1,4*H:5*H]
    return loss,[dW,dO]
def fit(K,H,seed,steps):
    t=time.time();X=cases(False);T=cases(True);rg=np.random.default_rng(2000+seed)
    P=init(K,H,seed);mom=[0,0];var=[0,0]
    for i in range(1,steps+1):
        batch=X[rg.integers(len(X),size=24)]
        loss,grads=run(P,batch,K,True)
        lr=.009 if i<=steps*.85 else .003
        for j,d in enumerate(grads):
            mom[j]=.9*mom[j]+.1*d;var[j]=.999*var[j]+.001*d*d
            P[j]-=lr*(mom[j]/(1-.9**i))/(np.sqrt(var[j]/(1-.999**i))+1e-8)
        if i%100==0: print(i,round(float(loss),4),round(time.time()-t,2),flush=True)
    def evaluate(A,**kw):
        ok=run(P,A,K,**kw).argmax(1)==A[:,-1]
        return [int(ok.sum()),len(A)]
    z=dict(rules=K,width=H,seed=seed,steps=steps,parameters=sum(p.size for p in P),train=evaluate(X),test=evaluate(T),different=evaluate(T[T[:,2]!=T[:,5]]),cut=evaluate(T,block=True),equal_mix=evaluate(T,flat=True))
    print(z,flush=True)
    Path(f'r{K}h{H}s{seed}.json').write_text(json.dumps(dict(metrics=z,W=P[0].tolist(),O=P[1].tolist(),predictions=run(P,T,K).tolist())))
if __name__=='__main__': fit(*map(int,sys.argv[1:]))
