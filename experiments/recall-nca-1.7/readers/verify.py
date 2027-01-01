"""Invariant suite and independent Node comparison. Run from 1.7 with python -m readers.verify."""
import json
import subprocess
import numpy as np
from .build import build, ROOT, Network
from .pool import MODES, pool, read, logits
from .detector import predict, observable

def compare(x,y):
    return float(np.max(np.abs(np.asarray(x)-np.asarray(y))))

def mechanism():
    """Compare the distance recurrence to independent 4 x 4 grid updates."""
    from .fixtures import save
    out=[]
    for depth in (3,6):
        for rate in (0,.1,.2,.4):
            for alpha in (.25,.5,.75,1.):
                for inverse in (False,True):
                    x=np.full((4,4),alpha if inverse else 0.)
                    x[0,0]=0 if inverse else alpha
                    f=np.full(7,x[-1,-1])
                    f[0]=x[0,0]
                    for tick in range(1,depth+66):
                        before=x.copy()
                        for i,j in np.ndindex(4,4):
                            if i+j==0:continue
                            n=before[i-1,j] if i else before[i,j-1]
                            w=before[i,j-1] if j else before[i-1,j]
                            x[i,j]=(1-rate)*before[i,j]+.5*rate*(n+w)
                        f[1:]=(1-rate)*f[1:]+rate*f[:-1]
                        assert np.max(abs(x-f[np.add.outer(range(4),range(4))]))<1e-12
                        if tick>depth:
                            out.append(dict(depth=depth,rate=rate,alpha=alpha,inverse=int(inverse),
                                wait=tick-depth-1,tick=tick,predicted=f[depth],observed=x.flat[3 if depth==3 else 15]))
    save('diffusion.csv',out)
    return len(out)

def verify():
    build()
    rng=np.random.default_rng(17000)
    samples=[]
    nets={s:Network(s) for s in range(1,6)}
    for seed,net in nets.items():
        for width in (2,13,28,76):
            x=rng.random((2,3,8,width))
            valid=rng.random((2,3,8))>.25
            before=x.copy()
            order=rng.permutation(8)
            col=rng.permutation(width)
            for mode in MODES:
                target=pool(x,mode,valid)
                np.testing.assert_allclose(pool(x[...,order,:],mode,valid[...,order]),target)
                np.testing.assert_allclose(pool(x[...,col],mode,valid),target[...,col])
                assert np.array_equal(read(net,x,mode,valid),read(net,x,mode,valid))
                assert np.array_equal(before,x)
                lone=np.zeros_like(x)
                lone[...,0,:]=x[...,0,:]
                assert np.array_equal(read(net,lone,mode),net.read(lone))
                assert np.array_equal(read(net,x,mode,np.zeros(8,bool)),net.read(x*0))
                assert np.isfinite(read(net,x*0,mode)).all()
                samples.append([x[0,0].tolist(),seed,mode,valid[0,0].tolist()])
            for n in (1,2,4,8):
                for mass in (1e-200,.1,.5,1):
                    p=rng.random(width)
                    p/=p.sum()
                    rows=np.tile(p*mass,(n,1))
                    np.testing.assert_allclose(pool(rows,'scaled'),min(n*mass,1)*p)
                    samples.append([rows.tolist(),seed,'scaled',None])
    assert np.array_equal(pool(np.eye(2),'scaled'),np.ones(2))
    for v in (np.inf,np.nan,-1):
        try:pool([[v]])
        except ValueError:continue
        raise AssertionError(v)
    script="""require('./engine.js');
        let q=JSON.parse(require('fs').readFileSync(0,'utf8'));
        const r=RecallReaders;
        const trace=q.traces.map(a=>r.run(a).map(f=>[f.rows,...r.modes.map(m=>f[m].p),f.detector]));
        console.log(JSON.stringify([q.samples.map(a=>r.score(...a)),trace]));"""
    traces=[dict(mode=mode,seed=seed,speakers=n,k=k) for seed in nets
            for mode in ('shared','partial','full','dissent','withdraw','agreement','clone')
            for n,k in ((1,0),(2,1),(4,2),(8,7))]
    scores,paths=json.loads(subprocess.check_output(['node','-e',script],cwd=ROOT,
                                  input=json.dumps(dict(samples=samples,traces=traces)).encode()))
    diffs=dict(pooled=0.,logits=0.,probabilities=0.,rows=0.)
    for (x,seed,m,v),actual in zip(samples,scores):
        net=nets[seed]
        u=pool(x,m,v)
        for field,expected in [('pooled',u),('logits',logits(net,u)),('probabilities',read(net,x,m,v))]:
            diffs[field]=max(diffs[field], compare(actual[field if field!='probabilities' else 'p'],expected))
    models=json.loads((ROOT/'results'/'models.json').read_text())
    state=models[models['chosen']]['state']
    for opt,trace in zip(traces,paths):
        n,k,mode=opt['speakers'],opt['k'],opt['mode']
        grid=np.zeros((16,8,2))
        grid[:,:n,0]=1
        if mode in ('shared','clone'):
            grid[0,:n]=[0,1]
        elif mode in ('partial','full','dissent'):
            grid[:,n-k:n]=[0,1]
            if mode=='partial':grid[1:,n-k:n]=0
            if mode=='full':grid[1:]=0
        elif mode=='withdraw':grid[:,n-k:n]=0
        rows=[]
        source=[]
        for t in range(100):
            if mode=='clone' and t==28:grid[:]=grid[-1]
            rows.append(grid[-1].copy())
            source.append(grid[0].copy())
            z=grid.reshape(4,4,8,2)
            z[1:,1:]=.8*z[1:,1:]+.1*(z[:-1,1:]+z[1:,:-1])
            z[1:,0]=.8*z[1:,0]+.2*z[:-1,0]
            z[0,1:]=.8*z[0,1:]+.2*z[0,:-1]
        offset=35 if mode=='clone' else 7
        x=np.zeros((65,8,28))
        x[:,:,[12,27]]=rows[offset:offset+65]
        obs=observable(np.asarray(rows[offset:offset+65]),np.asarray(rows[offset-4:offset+61]),
                       np.asarray(source[offset:offset+65]))
        evidence,moving=predict(state,obs)
        for j,f in enumerate(trace):
            assert f[-1]==dict(evidence=['Unknown','Confirmed','Conflict'][int(evidence[j])],
                               moving=bool(moving[j])),(opt,j)
        diffs['rows']=max(diffs['rows'],compare([f[0] for f in trace],x[:,:,[12,27]]))
        for j,m in enumerate(MODES):
            expected=read(nets[opt['seed']],x,m)[:,[12,27,28,29]]
            diffs['probabilities']=max(diffs['probabilities'],compare([f[j+1] for f in trace],expected))
    assert max(diffs.values())<1e-5, diffs
    result=dict(cases=len(samples),frames=len(traces)*65,max_error=diffs,mechanism=mechanism())
    print(result)
    (ROOT/'results').mkdir(exist_ok=True)
    (ROOT/'results'/'parity.json').write_text(json.dumps(result,indent=2)+'\n')

if __name__=='__main__':verify()
