"""Train small causal status heads. The 1.4 value network is never fine-tuned."""
from frozen import *
from trajectory import *
import torch
from torch import nn
import torch.nn.functional as F
import itertools,time

def f1(tab):
    return float(np.mean(2*tab.diagonal()/np.maximum(1,tab.sum(1)+tab.sum(0))))
def matrix(y,pred,n):
    return np.bincount(y.astype(int)*n+pred.astype(int),minlength=n*n).reshape(n,n)
def fraction(condition,group):
    return float(condition[group].mean()) if group.any() else None

def metrics(data,e,s):
    valid=data['ok']
    truth=data['e']
    moving=data['y']
    ce=matrix(truth,e,3)
    cs=matrix(moving[valid],s[valid],2)
    covered=(~s)&valid
    return dict(e_f1=f1(ce),s_f1=f1(cs),false_conflict=fraction(e==1,truth==0),
                conflict_recall=fraction(e==1,truth==1),premature=fraction(~s,moving&valid),
                stable_coverage=fraction(~s,(~moving)&valid),coverage=fraction(~s,valid),
                safe_evidence=fraction((e==truth)&(~moving),covered),
                joint=fraction((e==truth)&(s==moving),valid),
                evidence_confusion=ce.tolist(),settle_confusion=cs.tolist())

def score(data,e,s):
    r=metrics(data,e,s)
    return (r['e_f1']+r['s_f1'])/2

def heuristic(x,limit):
    mass,tv,spread,drift=limit
    # Spread alone cannot separate a motionless mixture from an update.
    e=np.where(x[:,1]<mass,2,np.where((x[:,0]>mass)&(x[:,2]>tv),1,0))
    moving=(x[:,5]>drift)&((x[:,3]>spread)|(x[:,0]<.9999))
    return e,moving

def fit(train,seed,width,beta):
    torch.manual_seed(seed)
    model=nn.Sequential(nn.Linear(width,24),nn.Tanh(),nn.Linear(24,4))
    opt=torch.optim.AdamW(model.parameters(),lr=.026)
    X=torch.tensor(train['x'][:,:width],dtype=torch.float32)
    Y=torch.tensor(train['y'],dtype=torch.float32)
    E=torch.tensor(train['e'])
    OK=torch.tensor(train['ok'],dtype=torch.float32)
    for _ in range(360):
        i=torch.randint(0,len(X),(256,))
        logits=model(X[i])
        loss=F.cross_entropy(logits[:,:3],E[i])+beta*(
            OK[i]*F.binary_cross_entropy_with_logits(logits[:,3],Y[i],reduction='none')).mean()
        opt.zero_grad(set_to_none=True)
        loss.backward();opt.step()
    return [p.detach().cpu().tolist() for p in model.parameters()]

def apply(weights,x):
    a,b,c,d=map(np.asarray,weights)
    out=np.tanh(x[:,:a.shape[1]]@a.T+b)@c.T+d
    y=out[:,:3]
    probs=np.exp(y-y.max(1,keepdims=True))
    return probs/probs.sum(1,keepdims=True),1/(1+np.exp(-out[:,3]))

def match(data,ep,sp):
    # Every method receives the same count of non-abstained cases.
    ok=data['ok'];truth=data['e'];moving=data['y']
    n=int(.65*ok.sum())
    # Resolve ties without favouring early or late waits.
    tie=np.random.default_rng(1808).permutation(len(sp))
    ids=np.lexsort((tie,np.where(ok,sp,np.inf)))[:n]
    correct=ep==truth
    return dict(coverage_count=n,safe_at_65=float((correct[ids]&~moving[ids]).mean()),
           flag_rate_real_conflicts=float((sp[truth==1]>=.5).mean()))

def main():
    torch.set_num_threads(1)
    allrows=plan()
    save('manifest.csv',allrows)
    grouped={k:[r for r in allrows if r['split']==k] for k in SPLITS}
    ds={k:dataset(rows) for k,rows in grouped.items()}
    train,dev,test=[ds[k] for k in SPLITS]
    limits=list(itertools.product([.001,.05,.2],[.05,.1,.25],[0.,.001,.01],[.005,.02,.05,.12]))
    lim=max(limits,key=lambda v:score(dev,*heuristic(dev['x'],v)))
    final={};ranks=[];summary=[];preds={};selected=[]
    z=complete(test['trace'],grouped['test'])
    sensitivity=[]
    ordinary=(test['x'][:,3]<1e-10)&(test['e']==0)&(test['x'][:,1]>.9999)&~test['y']
    agree=(test['e']==0)&(np.abs(z[:,0]-z[:,1]).max(-1)<1e-10)
    for eps in (.001,.01,.05):
        y,ok,first=map(np.array,zip(*(targets(trace,eps) for trace in test['trace'])))
        sensitivity.append(dict(epsilon=eps,scored=int(ok.sum()),censored=int((~ok).sum()),
            unsettled=int((y&ok).sum()),median_settle_tick=float(np.median(first)),
            last_settle_tick=int(first.max())))
        preds[f'target_{eps}']=y.astype(np.uint8)
        preds[f'first_settled_{eps}']=first
    for seed in [0,1,2,3,4,5]:
        if seed==0:
            # Development smoke only. Do not query the held-out set.
            w=fit(train,seed,8,1)
            p,s=apply(w,dev['x'])
            print('Development',score(dev,p.argmax(1),s>=.5),flush=True)
            continue
        model=Frozen(seed)
        old=model.read(z)
        old_which=old.argmax(1)
        frozen=np.where(old_which==21,1,np.where(old_which==20,2,0))
        right=(old_which==z.sum(1).argmax(1))
        assert right[ordinary].all()
        e,s=heuristic(test['x'],lim)
        results={'frozen':(frozen,np.zeros_like(frozen,dtype=float)),'heuristic':(e,s.astype(float))}
        fits={}
        for kind,width in [('current',4),('history',6),('upstream',8)]:
            trials=[]
            for beta in (.25,1.,4.):
                start=time.perf_counter()
                w=fit(train,seed,width,beta)
                dt=time.perf_counter()-start
                p,s=apply(w,dev['x'])
                quality=score(dev,p.argmax(1),s>=.5)
                trials.append((quality,beta,w))
                ranks.append(dict(seed=seed,model=kind,loss_weight=beta,seconds=dt,validation=quality))
            best,beta,w=max(trials,key=lambda item:item[0])
            fits[kind]=w
            selected.append(dict(seed=seed,model=kind,loss_weight=beta,validation=best))
            p,s=apply(w,test['x'])
            results[kind]=(p.argmax(1),s)
            preds[f'{seed}_{kind}_e']=p.astype('f')
        final[str(seed)]=fits
        preds[f'{seed}_frozen']=old.astype('f')
        for kind,(e,pr) in results.items():
            preds[f'{seed}_{kind}_settling']=pr.astype('f')
            preds[f'{seed}_{kind}_pred']=e.astype(np.uint8)
            rec=metrics(test,e,pr>=.5)
            rec.update(match(test,e,pr))
            rec['false_conflict_two_equal']=float((e[agree]==1).mean())
            rec['stable_value_accuracy']=float(((pr[ordinary]<.5)&right[ordinary]&(e[ordinary]==0)).mean())
            summary.append(dict(seed=seed,model=kind,**rec))
        print(seed,[(r['model'],round(r['joint'],5)) for r in summary[-5:]],flush=True)
    preds.update(projections=z.astype('f'),truth=test['e'].astype(np.uint8),valid=test['ok'])
    np.savez_compressed(ROOT/'predictions.npz',**preds)
    save('metrics.csv',summary)
    save('sensitivity.csv',sensitivity)
    save('validation.csv',ranks)
    dump('heads.json',dict(models=final,selected=selected,heuristic=lim))
    print('Heuristic thresholds',lim)

if __name__=='__main__':main()
