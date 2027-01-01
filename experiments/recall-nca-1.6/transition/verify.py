"""Compare the offline module against untied full-matrix branches, then verify the clone."""
from frozen import *
from trajectory import features
from export import build
import subprocess

def heads():
    return json.loads((ROOT/'heads.json').read_text())['models']

def classify(model,x):
    W,b,V,c=map(np.asarray,model)
    out=np.tanh(x[...,:W.shape[1]]@W.T+b)@V.T+c
    p=out[...,:3]
    a=np.exp(p-p.max(-1,keepdims=True))
    return a/a.sum(-1,keepdims=True),1/(1+np.exp(-out[...,3]))

def start(net,base,opts):
    R,D=base
    mode=opts.get('mode','both')
    cells=opts.get('mask','input')
    if isinstance(cells,str):cells=MASKS[cells]
    key=net.keys[1]
    if mode in ('A','B','both'):
        banks={'A':(0,),'B':(1,),'both':(0,1)}[mode]
        m=edit(R[0],D[0],key,cells,banks,opts.get('strength',1))
        return m,opts.get('rate',.2)
    if mode=='clone':
        recipient=edit(R[0],D[0],key,[0])
        at28=net.run([],state=(recipient,R[1]),drain=28)[0][-1]
        z=net.project(at28)[1]
        out=R[0].copy()
        for i in range(16):
            out[i]+=key[:,None,None]*(z-net.project(out[i])[1])
        return out,.2
    turns={'real':[(0,1,1)],'correction':[(0,1,1),(1,1,1)],'missing':[(2,1,20),(3,1,20)]}
    return net.run(turns[mode],state=R)[0],.2

def replay(opts,net,base,models):
    m,rate=start(net,base,opts)
    mat=mixing(rate)
    history=[];bystanders=[]
    x=m.copy()
    for t in range(72):
        history.append(np.einsum('d,idso->iso',net.keys[1],x))
        proj=net.project(x[-1])
        if t>=7:
            pred=net.read(proj).argmax(1)
            bystanders.append(int(np.delete(pred==world(0)[1],1).sum()))
        x=(mat@x.reshape(16,-1)).reshape(m.shape)
    hist=np.array(history)
    z=hist[7:,15]
    p=net.read(z)
    f=features(z,hist[6:-1,15],hist[3:-4,15],hist[7:,0],(hist[7:,11]+hist[7:,14])/2)
    evidence,settle=classify(models['upstream'],f)
    banks=z[:,:,[2,1]].reshape(-1,4)
    data=np.hstack((p,evidence,settle[:,None],banks,
                    hist[:65,:,0,1],hist[:65,:,1,1],np.array(bystanders)[:,None]))
    return data,f

JS="""
global.window=global
require('./engine.js')
const opts=JSON.parse(require('node:fs').readFileSync(0,'utf8'))
const rows=opts.map(o=>Transition16.run(o).map(r=>[
  ...r.prob,...r.evidenceProb,r.settling,...r.bankA,...r.bankB,...r.gridA,...r.gridB,r.bystanders
]))
process.stdout.write(JSON.stringify(rows))
"""

def configs():
    for seed in range(1,6):
        for mask in ('input','inverse','all','none','reader'):
            yield dict(seed=seed,mask=mask)
        for mode in ('A','B','real','correction','clone','missing'):
            yield dict(seed=seed,mode=mode)
        for rate in (0,.1,.2,.4):
            for k,mode in enumerate(['A','B','both']):
                yield dict(seed=seed,mode=mode,rate=rate,mask=[0,2,6,8,11,14],
                           strength=[.25,.5,.75][k])

def main():
    assert (ROOT/'engine.js').read_bytes()==build()
    h=heads()
    conf=list(configs())
    js=json.loads(subprocess.check_output(['node','-e',JS],input=json.dumps(conf).encode(),cwd=ROOT))
    peak_logits=0.;peak_grid=0.;near_ties=0
    pairs=[];intervals=[];stress=[]
    for seed in range(1,6):
        net=Frozen(seed)
        base=[net.run(world(d)[0]) for d in (0,1)]
        models=h[str(seed)]
        for j,opts in enumerate(conf):
            if opts['seed']!=seed:continue
            ref,x=replay(opts,net,base,models)
            probe=np.array(js[j])
            assert probe.shape==ref.shape and np.all(np.isfinite(probe))
            peak_logits=max(peak_logits,float(abs(ref[:,:26]-probe[:,:26]).max()))
            peak_grid=max(peak_grid,float(abs(ref[:,26:]-probe[:,26:]).max()))
            near_ties+=int((abs(np.diff(np.sort(ref[:,:22],axis=1)[:,-2:],axis=1))<1e-9).sum())
            assert np.array_equal(ref[:,:22].argmax(1),probe[:,:22].argmax(1))
            assert np.array_equal(ref[:,22:25].argmax(1),probe[:,22:25].argmax(1))
            assert np.array_equal(ref[:,25]>=.5,probe[:,25]>=.5)
            assert (ref[:,-1]==63).all()
            if opts.get('mask')=='input':moving=ref;movingx=x
            if opts.get('mode')=='clone':static=ref;staticx=x
            if opts.get('mode') in ('real','correction','missing'):
                true={'real':1,'correction':0,'missing':2}[opts['mode']]
                assert (ref[:,22:25].argmax(1)==true).all() and (ref[:,25]<.5).all()
        assert abs(moving[21,:22]-static[21,:22]).max()<1e-12
        assert abs(moving[21,26:30]-static[21,26:30]).max()<1e-12
        assert moving[21,25]>.5 and static[21,25]<.5
        for model,weights in models.items():
            a,s=classify(weights,np.stack([movingx[21],staticx[21]]))
            if model=='current':assert abs(s[0]-s[1])<1e-10
            pairs.append(dict(seed=seed,model=model,moving_settle_p=s[0],clone_settle_p=s[1],
                       moving_conflict_p=a[0,1],clone_conflict_p=a[1,1],old_conflict_p=moving[21,21]))
        for t,row in enumerate(moving):
            intervals.append(dict(seed=seed,wait=t,tick=t+7,maya_mass=row[26],bill_mass=row[27],
                p_old_conflict=row[21],p_new_confirmed=row[22],p_new_conflict=row[23],p_new_unknown=row[24],
                p_new_unsettled=row[25],moving_truth=int(row[26]>.01)))
        for mode in ('A','B','both'):
            for rate in (0,.1,.2,.4):
                for mask in ('input','inverse'):
                    r,_=replay(dict(mode=mode,rate=rate,mask=mask),net,base,models)
                    # The zero-rate disconnected control never moves. The
                    # other masks approach a pure checkpoint in each bank.
                    end=np.array([1.,0.,1.,0.])
                    if rate and mask=='input' or not rate and mask=='inverse':
                        if mode!='B':end[:2]=[0,1]
                        if mode!='A':end[2:]=[0,1]
                    motion=np.max(abs(r[:,26:30]-end),axis=1)>.01
                    stable=~motion
                    agreeing=(r[:,26]==r[:,28])|(np.abs(r[:,26]-r[:,28])<1e-12)
                    e=r[:,22:25].argmax(1)
                    stress.append(dict(seed=seed,mode=mode,mask=mask,rate=rate,
                         moving=int(motion.sum()),correct_motion=int(((r[:,25]>=.5)==motion).sum()),
                         stable=int(stable.sum()),stable_correct=int((stable&(e==int(end[0]!=end[2]))).sum()),
                         conflict_while_unsettled=int(((e==1)&(r[:,25]>=.5)).sum()),
                         false_conflict_equal=int((agreeing&(e==1)).sum())))
    assert peak_logits<1e-5 and peak_grid<1e-5
    save('matched.csv',pairs);save('timeline.csv',intervals);save('stress.csv',stress)
    info=dict(configurations=len(conf),frames=len(conf)*65,max_probability_error=peak_logits,
              max_projection_error=peak_grid,old_near_ties=near_ties)
    dump('verified.json',info)
    print(info)

if __name__=='__main__':main()
