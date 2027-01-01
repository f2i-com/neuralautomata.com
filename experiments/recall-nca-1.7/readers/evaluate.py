"""Run the sealed comparison using fixed weights and the validation-selected diagnostics."""
import hashlib
import json
import time
from pathlib import Path
import numpy as np
from .fixtures import Network, MODES, REL, OUT, save
from .pool import read, pool
from .histories import manifest, simulate, oracle, text_audit, EPS
from .detector import VIEWS, inputs, predict, heuristic, labels, performance, f1, confusion

SEEDS=range(1,6)
METRICS=('false_conflict','true_recall','stable_accuracy','restricted_wait')
DIRECTION=np.array([-1,1,1,-1])

def raw(path):
    # Candidate weights are tied. Rename the two active columns to 0/1 and retain 26
    # unused columns so the softmax denominator and Unknown/Conflict indices are exact.
    compact=path[:,7:72]
    probs=np.empty((5,3,*compact.shape[:2],4),dtype='f')
    pooled=np.stack([pool(compact,m) for m in MODES])
    predictions=np.empty(probs.shape[:-1],dtype=np.int8)
    for i,seed in enumerate(SEEDS):
        net=Network(seed)
        for j,mode in enumerate(MODES):
            for start in range(0,len(path),80):
                sl=slice(start,start+80)
                x=np.zeros((*compact[sl].shape[:3],28))
                x[...,:2]=compact[sl]
                y=read(net,x,mode)
                small=y[...,[0,1,28,29]]
                assert np.array_equal(small.max(-1),y.max(-1))
                probs[i,j,sl]=small
                predictions[i,j,sl]=small.argmax(-1)
    return probs,predictions,pooled

def groups(meta):
    tags=np.array([row['tag'] for row in meta])
    return (tags=='shared',np.char.startswith(tags,'unequal_'),
            np.isin(tags,['agreement','withdraw','empty','dissent','corrected']))

def metrics(meta,histories,pred):
    # Shape [seed, reader, history, metric]. Each history contributes equally.
    false,unequal,stable=groups(meta)
    ids=np.array([r['id'] for r in meta])
    truth=np.array([r['truth'] for r in meta])
    delays=np.where(pred!=3,np.arange(1,66),0).max(-1)
    values=np.empty((*pred.shape[:2],len(histories),4))
    for i in range(len(histories)):
        mask=ids==i
        part=mask&unequal
        fields=mask&stable
        values[:,:,i,0]=(pred[:,:,mask&false]==3).mean((-1,-2))
        values[:,:,i,2]=(pred[:,:,fields]==truth[fields,None]).mean((-1,-2))
        if part.any():
            values[:,:,i,1]=(pred[:,:,part]==3).mean((-1,-2))
            values[:,:,i,3]=delays[:,:,part].mean(-1)
        else:
            values[:,:,i,[1,3]]=np.nan
    return values

def contrast(values,histories):
    rng=np.random.default_rng(17777)
    relations=np.array([f"{REL[h['r']]}/{h['n']}" for h in histories])
    summary={m:{} for m in MODES}
    accepted=[True]*3
    for j,key in enumerate(METRICS):
        ok=np.isfinite(values[0,0,:,j])
        vals=values[:,:,:,j][:,:,ok].transpose(1,0,2)
        per_history=vals.mean(axis=1)
        delta=per_history-per_history[0]
        sample=rng.integers(int(ok.sum()),size=(2000,int(ok.sum())))
        ci=np.percentile(delta[:,sample].mean(-1),[2.5,97.5],axis=1)
        for i,mode in enumerate(MODES):
            by_seed=vals[i].mean(-1)
            by_group={str(g):float(per_history[i,relations[ok]==g].mean()) for g in np.unique(relations[ok])}
            worst_group=min(by_group,key=lambda g:by_group[g]*DIRECTION[j])
            worst_seed=int(np.argmin(by_seed*DIRECTION[j]))
            summary[mode][key]=dict(histories=int(ok.sum()),mean=float(per_history[i].mean()),
                by_seed=by_seed.tolist(),by_group=by_group,worst_seed=worst_seed+1,worst_group=worst_group,
                delta_vs_sum=float(delta[i].mean()),paired_95=ci[:,i].tolist())
            lower=min(ci[:,i]*DIRECTION[j])
            if lower<0 or (j==0 and lower<=0):accepted[i]=False
    return dict(readers=summary,eligible=[m for m,ok in zip(MODES,accepted) if ok])

def status(values):
    return np.array([1,1,0,2],np.int8)[values]

def diagnostic(meta,histories,models,features,motion,answers,pooled):
    gold=labels(meta)
    unique=np.array([t['truth'] for t in meta])[:,None]
    shared,unequal,stable=groups(meta)
    variants=dict(heuristic=heuristic(features,models['heuristic']))
    for view in VIEWS:variants[view]=predict(models[view]['state'],features)
    results={}
    signals={}
    for view,(evidence,moving) in variants.items():
        result=performance((gold,motion[:,:,1]),(evidence,moving))
        result['settling_sensitivity']={str(e):f1(confusion(motion[:,:,j],moving,2)) for j,e in enumerate(EPS)}
        result['premature_settled']=int(np.count_nonzero((motion[:,:,1]>0)&~moving))
        result['premature_confirmed']=int(np.count_nonzero((motion[:,:,1]>0)&~moving&(evidence==1)))
        result['moving_frames']=int((motion[:,:,1]>0).sum())
        results[view]=result
        signals[view]=np.stack([evidence,moving.astype(int)]).astype(np.int8)
    for j,m in enumerate(MODES):
        raw=status(answers[:,j])
        cm=confusion(np.broadcast_to(gold,raw.shape),raw,3)
        scored=unique>=0
        result=dict(evidence_f1=f1(cm),matrix=cm.tolist(),coverage=1.,
                    endpoint_accuracy=float((answers[:,j]==unique)[:,scored[:,0]].mean()))
        for view,(evidence,moving) in variants.items():
            decided=np.where(evidence==1,pooled[j].argmax(-1),np.where(evidence==0,2,3))
            result[view]=dict(endpoint_accuracy=float((decided==unique)[scored[:,0]].mean()),
                false_conflict=float((decided[shared]==3).mean()),stable_accuracy=float((decided[stable]==unique[stable]).mean()),
                true_recall=float((decided[unequal]==3).mean()),coverage=1.)
        results[m]=result
    return results,signals

def save_cases(meta,pred,prob,motion,delays):
    rows=[]
    for j,h in enumerate(meta):
        gold=h['truth']
        for i in range(5):
            for m,mode in enumerate(MODES):
                a=pred[i,m,j]
                last=int(np.where(a!=3,np.arange(1,66),0).max()) if gold==3 else None
                rows.append(dict(**h,seed=i+1,reader=mode,frames=65,conflict=int((a==3).sum()),
                    unknown=int((a==2).sum()),confirmed=int((a<2).sum()),
                    correct=int((a==gold).sum()) if gold!=-1 else None,
                    premature_confirmed=int(((a<2)&(motion[j,:,1]>0)).sum()),
                    conflict_wait=last,censored=int(last==65) if last is not None else None,
                    settle_at_wait0=int(delays[j,0,1])))
    save('branches.csv',rows)

def digest(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()

def run():
    histories=manifest('test')
    assert histories==json.loads((OUT/'test.json').read_text(encoding='utf8'))
    models=json.loads((OUT/'models.json').read_text())
    print('Matched scripts',flush=True)
    language=text_audit(histories)
    print('Testing held-out trajectories',flush=True)
    meta,path,upstream=simulate(histories)
    features=inputs(path,upstream)
    motion,delays=oracle(path)
    prob,pred,pooled=raw(path)
    values=metrics(meta,histories,pred)
    result=contrast(values,histories)
    result.update(histories=len(histories),branches=len(meta),frames=len(meta)*65,coverage=1.,abstentions=0,
                  text=language,diagnostic=models['chosen'])
    result['detectors'],signals=diagnostic(meta,histories,models,features,motion,pred,pooled)
    save_cases(meta,pred,prob,motion,delays)
    save('trajectories.csv',meta)
    case_id=[row['tag'] for row in meta]
    result['unequal']={}
    for j,m in enumerate(MODES):
        part=groups(meta)[1]
        a=pred[:,j,part]
        result['unequal'][m]=dict(total=int(a.size),early_false_confirmation=int((a<2).sum()),
            censored=int((a[:,:,-1]!=3).sum()),trajectories=int(a.shape[0]*a.shape[1]))
    print('Saving projections',flush=True)
    np.savez_compressed(OUT/'traces.npz',rows=path[:,:72],input_rows=upstream,probs=prob,pooled=pooled,
                        predictions=pred,motion=motion,delays=delays,**signals)
    frozen=OUT.parents[1]/'base'/'frozen'/'runs'
    paths=[OUT/'models.json',OUT/'test.json',OUT/'train.json',OUT/'validation.json',
           OUT.parent/'PLAN.md',*(frozen/f'seed-{i}.json' for i in SEEDS)]
    result['sha256']={p.name:digest(p) for p in paths}
    (OUT/'heldout.json').write_text(json.dumps(result,indent=1)+'\n')
    for m,v in result['readers'].items():print(m,{k:(r['mean'],r['paired_95']) for k,r in v.items()})
    print('Eligible challengers',result['eligible'])

if __name__=='__main__':run()
