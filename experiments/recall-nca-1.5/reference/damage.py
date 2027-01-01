"""Compare one-time erasure with persistent clamping on balanced 16-person worlds."""
from frozen import Frozen,fixtures,prob,ROOT,np,I,ROWS,reset,DIST
from run import save
from itertools import combinations
import random

TIMES=[0,1,4,8,16,32,64,128]
SEED=442190


def masks():
    rng=random.Random(SEED)
    yield "intact",()
    yield "all",tuple(range(16))
    yield "source_only_survives",tuple(range(1,16))
    for cell in range(16):yield f"cell_{cell}",(cell,)
    for d in range(7):yield f"diagonal_{d}",tuple(np.flatnonzero(DIST==d))
    for c in (0,1,2,4,5,6,8,9,10):yield f"patch_{c}",(c,c+1,c+4,c+5)
    for size in (1,2,4,8,12,15,16):
        for src in (0,1):
            pool=list(combinations(range(1,16),size-src))
            for i,tail in enumerate(rng.sample(pool,min(len(pool),32))):
                yield f"random_{size}_{src}_{i}",((0,) if src else ())+tail


def sweep(family):
    net=Frozen(family)
    x,y,_=fixtures()
    y=y.reshape(24,16)
    bank=net.encode(x)[1]
    # The same silent matrix acts on every identity and value channel.
    flattened=bank.transpose(1,0,2,3).reshape(16,-1)
    gram=flattened@flattened.T
    def norm(op):
        return np.sqrt(np.maximum(0,((op@gram)*op).sum(-1)))
    initial=net.u@bank
    rows=[];samples=[];preds=[];projection=[];labels=[];examples=[]
    for tag,ids in masks():
        gone=np.isin(I,ids)
        d=ROWS*(~gone)[:,None]
        for mode in ("once","clamp","frozen"):
            if mode=="frozen" and tag.startswith("random_"):continue
            clamp=mode=="clamp"
            p=ROWS if mode=="frozen" else net.p
            step=d@p if clamp else p
            row,bias=net.transfer(no_mix=mode=="frozen",clamp=gone if clamp else None)
            ops=np.array([np.linalg.matrix_power(step,t)@d for t in TIMES])
            intact=np.array([np.linalg.matrix_power(p,t) for t in TIMES])
            relative=norm(ops-intact)/np.maximum(1e-12,norm(intact))
            projection.append(relative)
            labels.append(tag+"/"+mode)
            # Final score after the same nine token/relay steps in every trial.
            after=(row@ops)@initial.transpose(1,0,2,3).reshape(16,-1)
            result=prob((after.reshape(len(TIMES),24,16,8)+bias)@net.reader.T)
            if tag in ("cell_0","cell_15","source_only_survives","all"):
                examples.append(tag+"/"+mode)
                samples.append(result)
                # A literal query loop independently checks the clamp, including
                # the final tick, on both a delayed and immediate probe.
                for j in (0,5):
                    m=bank[:1].copy()
                    m[:,gone]=0
                    state=reset(m)
                    for word in [None]*TIMES[j]+[0,20]+[None]*7:
                        state=net.step(state,word,no_mix=mode=="frozen")
                        if clamp:state[1][:,gone]=0
                    k,m,_=state
                    direct=prob((k[0,15]@m[0,15])@net.reader.T)
                    np.testing.assert_allclose(direct,result[j,0,0],atol=1e-11,rtol=0)
            pred=result.argmax(-1)
            preds.append(pred.astype(np.uint8))
            good=pred==y
            lost=~good[0]
            for j,t in enumerate(TIMES):
                stable=good[j:].all(0)&lost
                rows.append(dict(family=family,tag=tag,mode=mode,mask=sum(1<<int(i) for i in ids),
                                 size=len(ids),source=int(gone[0]),wait=t,correct=int(good[j].sum()),
                                 total=y.size,whole=int(good[j].all(1).sum()),histories=len(y),
                                 missing_at_zero=int(lost.sum()),recovered=int((good[j]&lost).sum()),
                                 stable=int(stable.sum()),stable_fraction=float(stable.sum()/lost.sum()) if lost.any() else "",
                                 newly_lost=int((~good[j]&~lost).sum()),
                                 reader_error=float(relative[j,15]),mean_error=float(relative[j].mean())))
    np.savez_compressed(ROOT/f"damage_{family}.npz",predictions=np.array(preds),truth=y,
                        labels=labels,errors=np.array(projection),examples=examples,
                        example_probability=np.array(samples),waits=TIMES)
    return rows


if __name__=="__main__":
    rows=[]
    for model in ("primary","retention","isolated"):
        entries=sweep(model)
        rows.extend(entries)
        for r in entries:
            if r["tag"] in ("cell_15","cell_0","source_only_survives","all") and r["mode"]=="once" and r["wait"] in (0,64,128):
                print(model,r["tag"],r["wait"],r["correct"],round(r["reader_error"],4))
    save("damage.csv",rows)
