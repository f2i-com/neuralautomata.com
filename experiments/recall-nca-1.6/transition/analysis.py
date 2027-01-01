"""Summarise grouped results and run exploratory mechanistic controls."""
import statistics,time
from frozen import *
from verify import classify,heads
from trajectory import *

def read(name):
    with (ROOT/name).open(encoding='utf8') as f:return list(csv.DictReader(f))

def main():
    rows=[r for r in plan() if r['split']=='test']
    data=dataset(rows)
    x=data['x']
    movements=data['y']
    # Explicit exploratory analysis after the validation-only comparison.
    # No future observations are used as predictors.
    control=[]
    for eps in (.001,.01,.05):
        y,ok,first=map(np.array,zip(*(targets(s,eps) for s in data['trace'])))
        for measure in ['source','neighbour','either']:
            feature={'source':x[:,6],'neighbour':x[:,7],'either':x[:,6:].max(1)}[measure]
            pred=feature>transform(eps)
            errors=(pred!=y.ravel())&ok.ravel()
            control.append(dict(epsilon=eps,distance=measure,errors=int(errors.sum()),n=int(ok.sum())))
    save('exploratory.csv',control)
    metrics=read('metrics.csv')
    summary=[]
    for model in ['frozen','heuristic','current','history','upstream']:
        group=[r for r in metrics if r['model']==model]
        entry=dict(model=model)
        for key in ('joint','e_f1','s_f1','false_conflict_two_equal','conflict_recall','premature',
                    'stable_coverage','coverage','safe_evidence','safe_at_65','stable_value_accuracy'):
            entry[key]=statistics.mean(float(r[key]) for r in group)
        entry['worst_joint']=min(float(r['joint']) for r in group)
        summary.append(entry)
    save('summary.csv',summary)
    values=np.load(ROOT/'predictions.npz',allow_pickle=False)
    by_history=[]
    for name in ['frozen','heuristic','current','history','upstream']:
        hits=[]
        for k in range(1,6):
            e=values[f'{k}_{name}_pred']
            s=values[f'{k}_{name}_settling']>=.5
            hits.append(((e==data['e'])&(s==movements)).reshape(-1,65))
        hits=np.array(hits)
        for i,row in enumerate(rows):
            by_history.append(dict(model=name,test_id=row['id'],scenario=row['kind'],frame_accuracy=hits[:,i].mean(),
                   perfect_runs=int(hits[:,i].all(1).sum()),runs=5))
    save('trajectory_scores.csv',by_history)
    # A causal difference that no current- or recent-only detector can see.
    # At score tick 5, the first changed pulse needs one more hop to arrive.
    target=np.zeros((16,2,20));target[:,:,2]=1
    initial=target.copy();initial[0,:,2]=0;initial[0,:,1]=1
    tr=[initial]
    for _ in range(6):tr.append((MIX@tr[-1].reshape(16,40)).reshape(16,2,20))
    z=np.array(tr)
    assert np.array_equal(z[:6,-1],np.repeat(target[-1:],6,axis=0))
    assert not np.array_equal(z[6,-1],target[-1])
    first=features(z[5,15],z[4,15],z[1,15],z[5,0],(z[5,11]+z[5,14])/2)
    second=features(*[target[15]]*5)
    equal=[]
    for s,w in heads().items():
        for name,weight in w.items():
            probs,p=classify(weight,np.stack([first,second]))
            if name!='upstream':assert p[0]==p[1]
            equal.append(dict(seed=s,model=name,tick=5,changing=p[0],static=p[1]))
    save('before_arrival.csv',equal)
    timings=[]
    for model,w in heads()['1'].items():
        for _ in range(10):classify(w,x[0])
        samples=[]
        for _ in range(5):
            start=time.perf_counter_ns()
            for i in range(200):classify(w,x[i])
            samples.append((time.perf_counter_ns()-start)/2e5)
        timings.append(dict(model=model,parameters=sum(np.size(p) for p in w),numpy_us=statistics.median(samples)))
    save('timing.csv',timings)
    print('Test frames',len(movements),'changing',int(movements.sum()))
    print('Distance controls',control)
    print('Runtime',timings)
if __name__=='__main__':main()
