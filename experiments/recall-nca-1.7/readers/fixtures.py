"""Historical 1.5 checks and paired transfer/damage probes on the actual Session."""
import csv
import json
import random
from pathlib import Path
import numpy as np
from base.frozen.language import NAMES,SPEAKERS
from base.frozen.recall import Network,Session,REL,VAL
from .pool import read, MODES, gain

OUT=Path(__file__).resolve().parent/'results'
PEOPLE=[n.replace('’',"'") for n in NAMES[2]]
SRC=SPEAKERS[2]
ORDER=[SRC[3],*SRC[:3],*SRC[4:]]
PROPS=['likes {}','lives in {}','works as a {}','trusts {}','helps {}','follows {}']
ASK=['What colour does {} like?','Where does {} live?','What does {} do for work?',
     'Who does {} trust?','Who does {} help?','Who does {} follow?']
WITHDRAW=["{}'s favourite colour",'where {} lives',"{}'s job",'who {} trusts','who {} helps','who {} follows']

def save(name,rows):
    OUT.mkdir(exist_ok=True)
    with (OUT/name).open('w',encoding='utf8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=rows[0],lineterminator='\n')
        w.writeheader()
        w.writerows(rows)

def tell(g,s,p,r,v):
    msg=f"{s}: {p} "+PROPS[r].format(v)+'.' if v else f"{s}: I retract my claim about "+WITHDRAW[r].format(p)+'.'
    out=g.tell(msg)
    assert not out['error'],out

def board(net,people):
    g=Session(net)
    truth=np.empty((16,6),object)
    for r in range(6):
        for i,p in enumerate(people):
            truth[i,r]=VAL[r][(i*3+r)%4] if r<3 else people[(i+r+1)%16]
            tell(g,SRC[r],p,r,truth[i,r])
    g.wait(6)
    assert g.people==people and np.array_equal(g.board(),truth)
    return g,truth

def scores(g,x):
    y=np.array(g.labels)
    return {mode:y[read(g.net,x,mode).argmax(-1)] for mode in MODES}

def original(net,seed):
    original_rows=[]
    for n in (3,4,6,8):
        for i in range(12):
            g=Session(net)
            order=SRC[:n]
            random.Random(199+i).shuffle(order)
            p,r=PEOPLE[i],i%6
            vals=VAL[r] if r<3 else PEOPLE
            old,new=vals[i%len(vals)],vals[(i+1)%len(vals)]
            def probe(stage,truth):
                got,_=g.ask(ASK[r].format(p))
                x=g.bank[-1,g.people.index(p),r] if p in g.people else np.zeros((8,28))
                answers=scores(g,x)
                assert all(a==truth==got for a in answers.values())
                original_rows.append(dict(seed=seed,n=n,case=i,stage=stage,subject=p,relation=REL[r],
                                          expected=truth,**answers))
            probe('missing','Unknown')
            for s in order:tell(g,s,p,r,old)
            probe('agree',old)
            tell(g,order[0],p,r,new)
            probe('lone_dissent','Conflict')
            for j in range(12):
                assert not g.tell(f"{order[j%n]}: Maybe {p} "+PROPS[r].format(new)+'.')['error']
            probe('after_asides','Conflict')
            tell(g,order[0],p,r,None)
            probe('withdraw_dissent',old)
            tell(g,order[-1],p,r,new)
            for s in order[1:-1]:tell(g,s,p,r,None)
            probe('one_left',new)
            tell(g,order[-1],p,r,None)
            probe('empty','Unknown')
    base,truth=board(net,PEOPLE)
    donor=Session(net)
    for i in reversed(range(16)):tell(donor,SRC[0],PEOPLE[i],0,VAL[0][(i*3+2)%4])
    donor.wait(6)
    edit_rows=[]
    for i,p in enumerate(PEOPLE):
        for mask,cells in dict(none=[],all=range(16),input=[0],reader=[15],inverse=range(1,16)).items():
            g=base.copy()
            g.transplant(donor,p,REL[0],SRC[0],cells)
            for w in (0,64):
                g.wait(w)
                b=g.copy()
                b.wait(7)
                want=truth.copy()
                if mask=='all' or (mask=='inverse' and w==0) or (mask=='input' and w==64):
                    want[i,0]=VAL[0][(i*3+2)%4]
                got=scores(g,b.bank[-1])
                assert all(np.array_equal(a,want) for a in got.values())
                edit_rows.append(dict(seed=seed,target=p,mask=mask,wait=w,expected=want[i,0],
                                      **{m:a[i,0] for m,a in got.items()}))
    return original_rows,edit_rows

def setup(base,truth,n,mode,k):
    g=base.copy()
    truth=truth.copy()
    for s in ORDER[:n]:tell(g,s,'Will',3,'Maya')
    if k:
        for s in ORDER[n-k:n]:tell(g,s,'Will',3,'Bill')
    g.wait(6)
    target=(g.people.index('Will'),3)
    truth[target]='Conflict' if k else 'Maya'
    for got in scores(g,g.bank[-1]).values():assert np.array_equal(got,truth)
    idx=[g.sources.index(s) for s in ORDER[:n]]
    if mode=='shared':
        donor=Session(g.net)
        for p in reversed(g.people):tell(donor,ORDER[n-1],p,0,'blue')
        for s in reversed(ORDER[:n]):tell(donor,s,'Will',3,'Bill')
        donor.wait(6)
        assert donor.people==g.people[::-1] and donor.sources==ORDER[:n][::-1]
        clock=g.ticks
        for s in ORDER[:n]:g.transplant(donor,'Will','trusts',s,[0])
        assert g.ticks==clock
    elif mode=='partial':
        g.bank[1:,target[0],3,idx[-k:]]=0
        g.dirty.add(target)
    else:
        g.damage(range(1,16))
    return g,truth,target,idx

def trajectory(base,truth,seed,n,mode,k):
    g,truth,target,idx=setup(base,truth,n,mode,k)
    p,r=target
    snapshots=[]
    for wait in range(65):
        branch=g.copy()
        guess,prob=branch.ask('Who does Will trust?')
        x=branch.bank[-1]
        assert np.array_equal(prob,g.net.read(x[p,r]))
        if mode=='shared':
            assert np.all(x[p,r,idx]==x[p,r,idx[0]])
            assert not np.any(np.delete(x[p,r],idx,axis=0))
        snapshots.append(x.copy())
        g.tick()
    x=np.stack(snapshots)
    y=x[:,p,r]
    result=[]
    for w in range(65):
        pairs=y[w,idx][:,[12,27]]
        result.append(dict(seed=seed,mode=mode,speakers=n,k=k,wait=w,tick=w+7,
                           rows=json.dumps(pairs.tolist(),separators=(',',':')),gain=float(gain(y[w])[0])))
    for m in MODES:
        probs=read(g.net,x,m)
        got=np.array(g.labels)[probs.argmax(-1)]
        wrong=got!=truth
        wrong[:,p,r]=False
        if mode!='full':assert not wrong.any()
        for w,row in enumerate(result):
            row[m]=got[w,p,r]
            row[m+'_p']=json.dumps(probs[w,p,r,[12,27,28,29]].round(9).tolist(),separators=(',',':'))
            row[m+'_others']=95-int(wrong[w].sum())
    return result

def stable_wait(rows,mode,want):
    return max([-1]+[row['wait'] for row in rows if row[mode]!=want])+1

def run():
    speakers,edits,traces=[],[],[]
    recovery=[]
    nets={s:Network(s) for s in range(1,6)}
    for seed,net in nets.items():
        src,mask=original(net,seed)
        speakers.extend(src)
        edits.extend(mask)
    save('speakers.csv',speakers)
    save('masks.csv',edits)
    for seed,net in nets.items():
        base,truth=board(net,['Maya']+PEOPLE[1:])
        for mode,n,k in ([('shared',n,0) for n in range(1,9)]+
                         [('partial',8,k) for k in range(1,8)]+[('full',8,0),('full',8,1)]):
            rows=trajectory(base,truth,seed,n,mode,k)
            traces.extend(rows)
            if mode!='shared':
                want='Conflict' if k else 'Maya'
                recovery.append(dict(seed=seed,mode=mode,k=k,**{m:stable_wait(rows,m,want) for m in MODES}))
        print('Replay',seed,flush=True)
    save('fixtures.csv',traces)
    save('recovery.csv',recovery)
    summary=dict(original=len(speakers),masks=len(edits))
    for mode in ('shared','partial'):
        group=[r for r in traces if r['mode']==mode]
        errors={m:sum((r[m]=='Conflict')==(mode=='shared') for r in group) for m in MODES}
        summary[mode]=dict(probes=len(group),errors=errors,others=95*len(group))
    assert list(summary['shared']['errors'].values())==[1004,0,0],summary
    assert list(summary['partial']['errors'].values())==[402,665,665],summary
    for item in recovery:
        expected={('full',0):[9,25,9],('full',1):[19,25,9],('partial',7):[8,19,19]}.get((item['mode'],item['k']))
        if expected:assert [item[m] for m in MODES]==expected,item
    print(summary)
    (OUT/'fixtures.json').write_text(json.dumps(summary,indent=2)+'\n')

if __name__=='__main__':run()
