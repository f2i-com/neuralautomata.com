"""Predefined independent histories and silent branches. See PLAN.md for selection."""
import json
import random
import numpy as np
from .fixtures import ASK, PROPS, WITHDRAW, OUT, REL, VAL, Network, Session, save

# Groups vary by split. Even the optional text audit uses names absent from the fixtures.
NAMES=[
    'Alva Leni Eira Janek Bina Vito Yuma Olin Dima Lope Zita Petra Emrys Neri Linh Imre',
    'Taro Luca Enid Kimi Bora Malin Torin Amara Nikolette Esraï Linus Xinyi Olya Ruairi Louna Inga',
    'Anouk Filip Nóra Sadie August Ilya Elsa Miro Mei Alek Dario Liisa Fleur Idris Kofi Joelle']
SOURCES=[
    'Zora Solenne Nel Ilse Marli Anji Oona Zev',
    'Pau Rami Pippa Edda Onni Esmé Gita Nina',
    'Mina Æsa Inez Euan Céline Jani Rina Ola']
SPLITS=('train','validation','test')
# train, validation and evaluation use disjoint mask/strength combinations
PATCHES=[[[15],[11,14,15],list(range(1,16))],
         [[10,11,14,15],[6,7,9,10,11,13,14,15],list(range(1,16))],
         [[3,6,7,9,10,11,12,13,14,15],[5,6,7,8,9,10,11,13,14,15],list(range(1,16))]]
STRENGTHS=[[0,.1,.25],[0,.12,.4],[0,.035,.17,.34]]
EPS=(.001,.01,.05)
EVIDENCE=('Unknown','Confirmed','Conflict')

def manifest(split):
    k=SPLITS.index(split)
    rng=random.Random(17001+k)
    result=[]
    for r in range(6):
        for n in (1,2,4,8):
            for rep in range([5,2,5][k]):
                h=len(result)
                names=rng.sample(NAMES[k].split(),16)
                order=rng.sample(SOURCES[k].split(),n)
                values=rng.sample(VAL[r],2) if r<3 else names[1:3]
                values=sorted(values)
                if (r+rep)%2:values.reverse()
                # Repeat full downstream loss in both directions, plus held-out patches.
                mask=PATCHES[k][2 if rep in (0,1,4) else rep-2]
                weak=0 if rep==0 else rng.choice(STRENGTHS[k])
                intact=1 if rep==0 else 1-rng.choice(STRENGTHS[k])
                result.append(dict(id=h,r=r,n=n,subject=names[0],order=order,old=values[0],new=values[1],
                    delay=rng.randint(1,12),alpha=rng.choice([1,1,.9,.75]),mask=mask,
                    weak=weak,intact=intact,rep=rep))
    return result

def seal():
    OUT.mkdir(exist_ok=True)
    for part in SPLITS:
        (OUT/f'{part}.json').write_text(json.dumps(manifest(part),ensure_ascii=False,indent=1)+'\n',encoding='utf8')

def text_audit(histories,version='1.5'):
    """Replay matched direct and English scripts before the common edit. Verify all inputs."""
    output=[]
    for seed in range(1,6):
        if version=='1.7':
            from base.dialogue import Reader
            from dialogue import Session as Dialogue
            net=Reader(seed)
        else:
            net=Network(seed)
        for h in histories:
            r,p,a,b,s=h['r'],h['subject'],h['old'],h['new'],h['order']
            direct=Session(net)
            text=Dialogue(net) if version=='1.7' else Session(net)
            errors=dict(rejected=0,wrong_role=0,wrong_write=0,wrong_query=0,wrong_read=0)
            calls=queries=0
            def send(t,v):
                nonlocal calls
                calls+=1
                record=dict(source=t,person=p,value=v or '',act='report' if v else 'withdraw',
                            relation=REL[r],error='',text='')
                direct.put(record)
                phrase=(PROPS[r].format(v) if v else WITHDRAW[r].format(p))
                msg=f"{t}: {p} {phrase}." if v else f"{t}: I retract my claim about {phrase}."
                rec=text.tell(msg)
                errors['rejected']+=bool(rec['error'])
                errors['wrong_role']+=not rec['error'] and any(rec[key]!=record[key] for key in record if key!='text')
            def check(expected):
                nonlocal queries
                queries+=1
                direct.wait(6)
                text.wait(6)
                errors['wrong_write']+=not (text.people==direct.people and text.sources==direct.sources and
                                            np.array_equal(direct.bank,text.bank))
                question=ASK[r].format(p)
                q=text.parse(question) if version=='1.7' else net.parse(question,text.people)
                if q.get('inverse') or (q['error'],q['act'],q['person'],q['relation'])!=('','ask',p,REL[r]):
                    errors['wrong_query']+=1
                else:
                    errors['wrong_read']+=text.copy().ask(question)[0]!=expected
                assert direct.copy().query(p,REL[r])[0]==expected
            for t in s:send(t,a)
            check(a)
            send(s[-1],b)
            check('Conflict' if len(s)>1 else b)
            send(s[-1],None)
            check(a if len(s)>1 else 'Unknown')
            for t in s:
                send(t,b)
                for obj in (direct,text):obj.wait(h['delay'])
            check(b)
            for t in s:send(t,None)
            check('Unknown')
            output.append(dict(id=h['id'],seed=seed,writes=calls,queries=queries,**errors))
        print('Matched English / direct scripts',seed,flush=True)
    key='text17' if version=='1.7' else 'text'
    save(key+'.csv',output)
    result={k:sum(x[k] for x in output) for k in ('writes','queries',*errors)}
    (OUT/(key+'.json')).write_text(json.dumps(result,indent=2)+'\n')
    return result

def diffuse(x):
    """Same synchronous operator as Session.tick, vectorized across target fields."""
    north=[i-4 if i>=4 else max(0,i-1) for i in range(16)]
    west=[i-1 if i%4 else max(0,i-4) for i in range(16)]
    return .8*x+.1*(x[...,north,:,:]+x[...,west,:,:])

def branches(h):
    n,d,mask=h['n'],h['delay'],h['mask']
    g=np.zeros((16,8,2))
    g[:,:n,0]=1
    def case(tag,grid,label=1,truth=0):
        # truth indexes old, new, Unknown, Conflict or -1 when no unique endpoint is scored.
        return dict(id=h['id'],r=h['r'],n=n,tag=tag,evidence=label,truth=truth),grid.copy()
    yield case('agreement',g)
    yield case('empty',g*0,0,2)
    yield case('erased',g*0)
    w=g.copy()
    w[:,n-1]=0
    yield case('withdraw',w,1 if n>1 else 0,0 if n>1 else 2)
    a=h['alpha']
    x=g.copy()
    x[0,:n]=[1-a,a]
    yield case('shared',x,1,-1)
    # Clone the exact mixture at read tick 28 and hold it fixed without a clamp.
    for _ in range(28):x=diffuse(x)
    yield case('clone',np.broadcast_to(x[-1],g.shape),1,-1)
    x=g.copy()
    x[1:]=0
    yield case('lost',x)
    x=g.copy()
    for j in range(n):
        if j:
            for _ in range(d):x=diffuse(x)
        x[0,j]=[1-a,a]
    yield case('staggered',x,1,-1)
    # Ordinary corrections are full diagonal writes, ending in a pure new state.
    yield case('corrected',g[...,::-1],1,1)
    if n==1:return
    for k in sorted({1,n-1}):
        y=g.copy()
        y[:,n-k:n]=[0,1]
        if k==1:
            yield case('dissent',y,2,3)
            z=y.copy()
            z[1:]=0
            yield case('both_lost',z,2,3)
        y[mask,:n-k]*=h['intact']
        z=y.copy()
        z[mask,n-k:n]*=h['weak']
        suffix='one' if k==1 else 'many'
        yield case('unequal_'+suffix,z,2,3)
        for _ in range(d):y=diffuse(y)
        y[mask,n-k:n]*=h['weak']
        yield case('delayed_'+suffix,y,2,3)

def simulate(histories):
    meta,grids=zip(*(entry for h in histories for entry in branches(h)))
    x=np.stack(grids)
    # Full source-resolved observation at the reader and the upstream input.
    path=np.empty((len(meta),392,8,2),np.float32)
    upstream=np.empty((len(meta),65,8,2),np.float32)
    for t in range(392):
        path[:,t]=x[:,15]
        if 7<=t<72:upstream[:,t-7]=x[:,0]
        x=diffuse(x)
    return list(meta),path,upstream

def oracle(path):
    """All future accesses are confined to this function, evaluated only for labelling."""
    n=len(path)
    labels=np.empty((n,65,len(EPS)),np.int8)
    delays=np.empty_like(labels,dtype=np.int16)
    # Evaluate against each frame's own t+256 reference through t+320 inclusive.
    for w in range(65):
        segment=path[:,w+7:w+328]
        dif=np.max(np.abs(segment-segment[:,256:257]),axis=(2,3))
        for j,eps in enumerate(EPS):
            outside=dif>eps
            censored=outside[:,256:].any(1)
            last=321-outside[:,::-1].argmax(1)
            delays[:,w,j]=np.where(censored,-1,np.where(outside.any(1),last,0))
            labels[:,w,j]=np.where(censored,-1,outside.any(1))
    return labels,delays

if __name__=='__main__':
    print(text_audit(manifest('test'),'1.7'))
