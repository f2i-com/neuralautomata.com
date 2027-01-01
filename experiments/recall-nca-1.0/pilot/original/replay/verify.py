import trial as t
from trial import np,json,Path,sys
import subprocess
X=np.asarray(json.loads(subprocess.check_output(['node','memory.mjs'])))
assert np.array_equal(X,t.cases(True))
rng=np.random.default_rng(123)
for K,H in [(1,22),(3,12)]:
    P=[a.astype('d') for a in t.init(K,H,4)]
    batch=t.cases(False)[::100]
    loss,grads=t.run(P,batch,K,True)
    for a,grad in zip(P,grads):
        v=rng.normal(size=a.shape)
        old=a.copy()
        a[:]=old+1e-6*v; hi=t.run(P,batch,K,True)[0]
        a[:]=old-1e-6*v; lo=t.run(P,batch,K,True)[0]
        a[:]=old
        assert np.isclose((hi-lo)/2e-6,(v*grad).sum(),atol=1e-6)
    for seed in range(1,11):
        model=json.loads(Path(f'r{K}h{H}s{seed}.json').read_text())
        W,O=[np.asarray(model[k],dtype='f') for k in ['W','O']]
        def test(Y,**kw):return t.run([W,O],Y,K,**kw)
        p=test(X)
        assert np.allclose(p,model['predictions'],atol=1e-4)
        assert (p.argmax(1)==X[:,-1]).sum()==model['metrics']['test'][0]
        mask=X[:,2]!=X[:,5]
        early=X.copy();early[:,:6]=-1
        flip=X.copy()
        flip[:,6]=X[np.arange(len(X))^1,6]
        cnt=lambda prob:int((prob.argmax(1)==X[:,-1]).sum())
        print(K,seed,'correct/240',cnt(p),'two distinct/192',int((p.argmax(1)==X[:,-1])[mask].sum()),'paired correct/96',int((p.argmax(1)==X[:,-1])[mask].reshape(-1,2).all(1).sum()),'no memory',cnt(test(early)),'blocked',cnt(test(X,block=True)),'other name',cnt(test(flip)))
