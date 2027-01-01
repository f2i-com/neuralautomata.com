"""What disappears if a report is removed from just one source bank?"""
import random,itertools
from frozen import *

WAITS=np.array([0,1,4,8,16,32,64,128])
# The 64-question panel cycles over agreement, disagreement, A-only, empty.
# The reversed B-only panel is also scored, giving 128 questions per mask.
# One-hot output equivariance lets us reuse five representative projections.
def masks():
    rng=random.Random(90214)
    items={(): 'intact',(0,):'input',(15,):'reader',(10,11,14,15):'patch',
           tuple(range(16)):'all',tuple(range(1,16)):'inverse'}
    for t in range(7):
        items.setdefault(tuple(i for i in range(16) if i//4+i%4==t),'diagonal')
    for n in (1,2,4,8,12,15):
        for has0 in (0,1):
            pool=list(itertools.combinations(range(1,16),n-has0))
            for cells in rng.sample(pool,min(32,len(pool))):
                items.setdefault(((0,) if has0 else ())+cells,'sample')
    return items

def board(net,reverse=False):
    turns=[];gold=[]
    for q in range(64):
        # Offset each person's category to vary the affected relation.
        case=(q+q//4)%4
        x=16+q//4%4 if q%4==0 else (q+1)%16
        y=16+(q//4+1)%4 if q%4==0 else (q+2)%16
        if case==0:turns.extend([(0,q,x),(1,q,x)])
        elif case==1:turns.extend([(0,q,x),(1,q,y)])
        elif case==2:turns.append((int(reverse),q,x))
        gold.append([x,21,x,20][case])
    m,_=net.run(turns)
    assert np.array_equal(net.read(net.project(m[15])).argmax(1),gold)
    return m,np.array(gold)

def gains(ms,mode):
    zero=np.array([[i in cells for i in range(16)] for cells in ms])
    gain=(~zero).astype(float)
    times=[]
    for t in range(136):
        times.append(gain.copy())
        if mode!='frozen':gain=gain@MIX.T
        if mode=='clamp':gain[zero]=0
    return np.array(times)

def main():
    ms=masks()
    order=list(ms)
    groups=sorted(set((label,len(mask),int(0 in mask)) for mask,label in ms.items()))
    ids={(label,n,a):[j for j,m in enumerate(order) if (ms[m],len(m),int(0 in m))==(label,n,a)] for label,n,a in groups}
    reps=np.zeros((5,2,20))
    reps[0,:,0]=1;reps[1,0,0]=1;reps[1,1,1]=1;reps[2,0,0]=1;reps[3,1,0]=1
    answers=np.array([0,21,0,0,20]);counts=np.array([32,32,16,16,32])
    summary=[];raw={};peak=0.
    for mode in ['once','clamp','frozen']:
        seq=gains(ms,mode)
        raw[mode+'_gain']=seq[WAITS].astype('f')
        raw[mode+'_reader']=seq[WAITS+7,:,-1].astype('f')
        for bank,banks in [('A',[0]),('B',[1]),('both',[0,1])]:
            z=np.broadcast_to(reps,(8,len(ms),5,2,20)).copy()
            for b in banks:z[:,:,:,b,:]*=seq[WAITS+7,:,-1,None,None]
            for seed in range(1,6):
                net=Frozen(seed)
                y=net.read(z).argmax(-1)
                raw[f'{mode}_{bank}_{seed}']=y.astype(np.uint8)
                hit=((y==answers)*counts).sum(-1)
                false=32*(y[:,:,0]==21)
                lost=32*(y[:,:,1]!=21)
                if seed==1 and mode=='once':
                    # Independent explicit two-board replay at the four named masks.
                    boards=[board(net,flip) for flip in (False,True)]
                    for j,cells in enumerate(order):
                        if ms[cells] not in ('reader','input','inverse','patch'):continue
                        real=np.zeros(8)
                        for mom,gold in boards:
                            m=mom.copy()
                            for bank_id in banks:m[list(cells),:,bank_id]=0
                            for t in range(136):
                                if t-7 in WAITS:
                                    i=int(np.where(WAITS==t-7)[0][0])
                                    real[i]+=(net.read(net.project(m[-1])).argmax(1)==gold).sum()
                                m=(MIX@m.reshape(16,-1)).reshape(m.shape)
                        peak=max(peak,float(abs(hit[:,j]-real).max()))
                for (label,n,a),indexes in ids.items():
                    for t,wait in enumerate(WAITS):
                        summary.append(dict(mode=mode,bank=bank,seed=seed,mask=label,size=n,input=a,
                           masks=len(indexes),wait=int(wait),questions=128*len(indexes),
                           correct=int(hit[t,indexes].sum()),false_conflict_agree=int(false[t,indexes].sum()),
                           missed_disagreement=int(lost[t,indexes].sum()),per_class=32*len(indexes),
                           full_panels=int((hit[t,indexes]==128).sum())))
    assert peak==0.
    raw['masks']=np.array([sum(1<<i for i in c) for c in order])
    np.savez_compressed(ROOT/'damage.npz',**raw)
    save('damage.csv',summary)
    print(len(ms),'masks. Direct board discrepancy',peak)

if __name__=='__main__':main()
