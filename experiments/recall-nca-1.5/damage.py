"""Regeneration experiment. Compare a scalar mixing prediction with full cell simulation."""
import itertools
import random
import numpy as np
from study import save,RESULT
from recall import Network,Session

WAITS=(0,1,4,8,16,32,64,128)
def masks():
    rng=random.Random(82290)
    out={(): 'intact',tuple(range(16)):'erased',(0,):'input',(15,):'reader',
         tuple(range(1,16)):'only_input',(10,11,14,15):'lower_patch',(0,1,4,5):'upper_patch'}
    for d in range(7):
        out.setdefault(tuple(i for i in range(16) if i//4+i%4==d),'diagonal')
    for size in (1,2,4,8,12,15):
        for has_source in (False,True):
            choices=list(itertools.combinations(range(1,16),size-int(has_source)))
            for sample in rng.sample(choices,min(32,len(choices))):
                out.setdefault(((0,) if has_source else ())+sample,'sample')
    return out


def evaluate(seed):
    net=Network(seed)
    original=Session(net)
    original.tell('Ana: Imogen likes red.')
    original.wait(6)
    selected=masks()
    zero=np.array([[i in key for i in range(16)] for key in selected])
    traces=[]
    peak=0.
    for mode in ['once','clamped','frozen']:
        # Every field is linear in silence. Scale the clean source vector by
        # the same scalar in every component. Validate against the actual grid.
        gain=(~zero).astype(float)
        archive=[gain.copy()]
        for _ in range(max(WAITS)+7):
            if mode!='frozen':
                gain=.8*gain+.1*(gain[:,original.north]+gain[:,original.west])
            if mode=='clamped':gain[zero]=0
            archive.append(gain.copy())
        archive=np.array(archive)
        reader=archive[:,:,15]
        probs=net.read(reader[:,:,None,None]*original.bank[-1,0,0])
        hit=probs.argmax(-1)==0
        for k,(mask,label) in enumerate(selected.items()):
            if label!='sample':
                g=original.copy()
                g.exchange=mode!='frozen'
                g.damage(mask,permanent=mode=='clamped')
            for j,t in enumerate(WAITS):
                if label!='sample':
                    g.wait(t-WAITS[j-1] if j else t)
                    guess,prob=g.copy().query('Imogen','likes')
                    peak=max(peak,float(np.abs(prob-probs[t+7,k]).max()),
                             float(np.abs(g.bank[:,0,0,0,0]-archive[t,k]).max()))
                    assert (guess=='red')==bool(hit[t+7,k])
                traces.append(dict(seed=seed,mode=mode,mask=' '.join(map(str,mask)),label=label,
                        cells=len(mask),contains_input=int(0 in mask),wait=t,
                        before=float(reader[t,k]),after=float(reader[t+7,k]),
                        before_correct=int(hit[t,k]),correct=int(hit[t+7,k]),
                        red_probability=probs[t+7,k,0],
                        lost_after_first=int(hit[7,k] and not hit[t+7,k]),
                        recovered_and_stable=int(hit[t+7:,k].all()) if not hit[7,k] else ''))
    return traces,peak


if __name__=='__main__':
    RESULT.mkdir(exist_ok=True)
    rows=[]
    for seed in range(1,6):
        r,peak=evaluate(seed)
        print(seed,len(r),peak,flush=True)
        assert peak<1e-5
        rows.extend(r)
    save('damage.csv',rows)
    for label in ('reader','input','only_input','erased','lower_patch'):
        for mode in ('once','clamped','frozen'):
            parts=[r for r in rows if r['label']==label and r['mode']==mode]
            print(label,mode,*[sum(r['correct'] for r in parts if r['wait']==t) for t in (0,64,128)])
