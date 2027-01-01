"""Build grouped, balanced synthetic projections without using frozen benchmark cases."""
import random
from frozen import *
SPLITS={'train':270,'dev':90,'test':135}
FACTOR=65
KINDS=['agreement','missing','withdrawn','disagree','partial','update','dispute_wave',
       'one_wave','damage','both_dispute','weak_dispute','patch_loss','unknown','one_lost','two_lost']
# 0 Confirmed, 1 Conflict, 2 Unknown. The intended reports label evidence.
LABELS=[0,0,2,1,0,0,1,0,0,1,1,1,2,0,2]
OPTIONS={'train':([.14,.20,.27],[.2,.4,.7,.8,1.]),'dev':([.16,.23],[.32,.67,.88]),
         'test':([.1,.2,.4],[.25,.5,.75,1.])}
UNITS=np.eye(4)
ZERO=np.zeros(4)

def plan():
    rng=random.Random(752603)
    used_masks={0,1,65534,65535}
    result=[]
    for j,(split,n) in enumerate(SPLITS.items()):
        group=[]
        for i in range(n):
            case=i%len(KINDS)
            while True:
                mask=rng.randrange(2,65534)
                if case in (8,11):mask &= ~1
                if mask not in used_masks:break
            used_masks.add(mask)
            rate,strength=OPTIONS[split]
            # Object labels and subjects are carried in the manifest. The
            # features do not depend on their order or spelling.
            subject=rng.randrange(*[(0,8),(8,11),(11,16)][j])
            relation=rng.randrange(4)
            values=rng.sample([16,17,18,19] if relation==0 else
                              [k for k in range(16) if k!=subject],4)
            a=rng.choice(strength)
            if case in (4,10) and a==1:a=strength[1]
            group.append(dict(split=split,id=f'{split}-{i:03}',person=subject,relation=relation,
                         values=' '.join(map(str,values)),kind=KINDS[case],mask=mask,
                         strength=a,rate=rng.choice(rate),swap=int(rng.random()<.5)))
        result.extend(group)
    assert len(set(r['mask'] for r in result))==len(result)
    return result

def prototype(case,alpha):
    a,b,c,d=UNITS
    p=(1-alpha)*a+alpha*b
    q=(1-alpha)*c+alpha*d
    edges=[
      ((a,a),(a,a)),              # Both active and identical
      ((a,ZERO),(a,ZERO)),        # One live source
      ((ZERO,ZERO),(ZERO,ZERO)),  # Both withdrawn
      ((a,b),(a,b)),              # Ordinary dispute
      ((p,p),(p,p)),              # Static partial edit
      ((a,a),(p,p)),              # Both sources change together
      ((a,c),(p,c)),              # A updates during a true dispute
      ((a,ZERO),(p,ZERO)),        # One active source updates
      ((a,a),(ZERO,ZERO)),        # Downstream damage
      ((a,c),(p,q)),              # Both move and still disagree
      ((p,a),(p,a)),              # Only one source partly changed
      ((a,c),(ZERO,c)),           # Temporary damage to one bank under dispute
      ((ZERO,ZERO),(ZERO,ZERO)),  # No reports
      ((a,ZERO),(a,ZERO)),        # B withdrew
      ((ZERO,ZERO),(ZERO,ZERO))]  # All erased
    return np.array(edges[case])

def transform(d):return np.log1p(100*np.minimum(d,1.))/np.log(101.)

def features(now,past1,past4,source,up):
    """Current local projections, past-only variation and optional upstream summaries."""
    sums=now.sum(-1)
    normal=now/np.maximum(sums[...,None],1e-12)
    tv=.5*abs(normal[...,0,:]-normal[...,1,:]).sum(-1)
    spread=(sums-now.max(-1)).max(-1)
    distance=lambda other:transform(abs(now-other).max(axis=(-2,-1)))
    return np.stack([sums.min(-1),sums.max(-1),tv,spread,
                     distance(past1),distance(past4),distance(source),distance(up)],axis=-1)

def targets(trace,eps=.01):
    # The 256+64 windows are fully observed for every scored wait.
    score=np.arange(7,72)
    late=trace[score+256]
    ok=np.ones(len(score),bool)
    for i in range(65):ok&=np.abs(trace[score+256+i]-late).max(axis=(1,2))<=eps
    # Report first settled tick on a common full 392-frame horizon.
    delta=np.abs(trace-late[-1]).max(axis=(1,2))
    t=np.where(delta>eps)[0]
    first=int(t[-1]+1 if len(t) else 0)
    if first>len(trace)-8:ok[:]=False
    # Per-branch settling labels use that branch's own +256 reference.
    moving=np.zeros(len(score),bool)
    for j,tick in enumerate(score):
        moving[j]=np.max(np.abs(trace[tick:tick+321]-late[j]))>eps
    return moving,ok,first

def trajectory(row):
    # Each feature of a fixed projection obeys the same scalar diffusion.
    case=KINDS.index(row['kind'])
    pair=prototype(case,row['strength'])
    if row['swap']:pair=pair[:,::-1]
    mat=mixing(row['rate'])
    f=np.array([(row['mask']>>i)&1 for i in range(16)],float)
    fraction=np.empty((392,3))
    for tick in range(392):
        fraction[tick]=(f[-1],f[0],(f[11]+f[14])*.5)
        f=mat@f
    z=pair[0]+fraction[:,:,None,None]*(pair[1]-pair[0])
    t=np.arange(7,72)
    X=features(z[t,0],z[t-1,0],z[t-4,0],z[t,1],z[t,2])
    return X,np.full(65,LABELS[case]),z[:,0]

def dataset(rows):
    group=[trajectory(r) for r in rows]
    x,e,trace=map(np.array,zip(*group))
    target,ok,first=map(np.array,zip(*(targets(z) for z in trace)))
    return dict(x=x.reshape(-1,8),e=e.reshape(-1),y=target.reshape(-1),ok=ok.reshape(-1),
                first=first,trace=trace)

def complete(trace,rows):
    z=np.zeros((len(rows),65,2,20))
    for j,row in enumerate(rows):
        for k,v in enumerate(map(int,row['values'].split())):
            z[j,:,:,v]=trace[j,7:72,:,k]
    return z.reshape(-1,2,20)
