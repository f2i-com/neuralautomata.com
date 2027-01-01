"""Run all transplant probes against the portable 1.3 freeze."""
import csv
import json
import hashlib
from frozen import Frozen,I,ROOT,fixtures,swap,reset,np,prob

MASKS={"none":I<0,"all":I>=0,"reader":I==15,"source":I==0,"except_source":I!=0}
STRENGTHS=np.arange(5)/4
WAITS=[0,1,2,4,6,8,12,16,24,32,48,64,128]


def save(name,rows):
    with (ROOT/name).open("w",newline="") as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def counts(y,truth):
    old,new=truth[:,0],truth[:,1]
    target=y[:,I,I]
    by=(y==old[:,None])|np.eye(16,dtype=bool)
    ok=target==new
    return dict(trials=192,donor=int(ok.sum()),old=int((target==old).sum()),
                third=int(((target!=old)&~ok).sum()),others=int(by.sum()-192),
                complete=int((ok&by.all(-1)).sum()))


def peak(x):
    return float(np.max(np.abs(x)))


def replicate(family,summary,controls,sweep,switches):
    net=Frozen(family)
    history,truth,orders=fixtures()
    # All donors, recipients, relay signals and fast keys remain immutable.
    state=net.encode(history)
    clean=reset(state[1])
    for t in (*state,*clean,net.vocab,net.first,net.second,net.reader):t.setflags(write=False)
    baseline=net.branch(clean[1]).reshape(12,2,16,4)
    assert np.array_equal(baseline.argmax(-1),truth)
    direct,_=net.query(tuple(t.repeat(16,axis=0) for t in clean),np.tile(I,24))
    error=peak(direct-baseline.reshape(-1,4))
    initial=state[1].reshape(12,2,16,16,8)
    A=initial[:,0,None]
    B=initial[:,1,None]
    U=net.u
    rev=Frozen(family,reverse=True)
    reversed_bank=rev.encode(history)[1].reshape(initial.shape)
    mirrored=peak(reversed_bank-initial[:,:,::-1])
    raw=dict(order=orders,truth=truth,baseline=baseline,mask_names=list(MASKS),
             waits=[0,64],strengths=STRENGTHS,ticks=np.arange(129))
    runs=[]
    projection=0
    exchange=0
    for name,mask in MASKS.items():
        bank=swap(A,B,U,mask)
        projected=U@bank
        expected=np.where((mask[:,None]&np.eye(16,dtype=bool)[:,None])[...,None],
                          U@B,U@A)
        projection=max(projection,peak(projected-expected))
        assert np.all(bank[:,:,~mask]==A[:,:,~mask])
        revbank=swap(reversed_bank[:,0,None],reversed_bank[:,1,None],U,mask[::-1])
        results=[]
        for wait in (0,64):
            scores=net.branch(bank,wait)
            results.append(scores)
            mirrored=max(mirrored,peak(scores-rev.branch(revbank,wait)))
            # Compare a separately stepped query from every target with the fast map.
            restored=reset(bank.reshape(-1,16,16,8))
            for _ in range(wait):
                restored=net.step(restored)
            via_power=np.linalg.matrix_power(net.p,wait)@bank.reshape(-1,16,128)
            exchange=max(exchange,peak(via_power-restored[1].reshape(-1,16,128)))
            direct,_=net.query(restored,np.tile(I,12))
            error=max(error,peak(direct-scores[:,I,I].reshape(-1,4)))
            metrics=counts(scores.argmax(-1),truth)
            summary.append(dict(family=family,mask=name,wait=wait,**metrics))
            # Freeze only slow exchange. Keep ordinary signal routing.
            static=net.branch(bank,wait,True)
            controls.append(dict(family=family,test="no_mix_"+name,wait=wait,
                                 **counts(static.argmax(-1),truth)))
        runs.append(results)
    raw["post_edit"]=np.array(runs)
    for label,bank in [("self",swap(A,A,U,MASKS["all"])),
                       ("zero",swap(A,B,U,MASKS["all"],0)),
                       ("wrong",swap(A,B,np.roll(U,1,0),MASKS["all"])),
                       ("whole",np.repeat(B,16,axis=1))]:
        for w in (0,64):
            stats=counts(net.branch(bank,w).argmax(-1),truth)
            controls.append(dict(family=family,test=label,wait=w,**stats))
            assert not stats["complete"]
    # Measure every tick. Project the actual edit difference onto every target.
    for name in ["source","except_source"]:
        mask=MASKS[name]
        diff=np.einsum("td,ctkdv->ctkv",U,swap(A,B,U,mask)-A)
        trace=[]
        base=[]
        delta=[]
        for t in range(129):
            trace.append(diff)
            row,bias=net.transfer()
            old=np.einsum("k,ckdv->cdv",row,A[:,0])
            base.append((U@old+bias)@net.reader.T)
            delta.append(np.einsum("k,ctkv->ctv",row,diff)@net.reader.T)
            if t<128:diff=net.p@diff
            # Evolve undisturbed recipient separately to match elapsed time.
            A=(net.p@A.reshape(12,16,128)).reshape(A.shape)
        A=initial[:,0,None]
        # The checks below compare the factored and full-bank computations.
        scores=np.stack([prob(np.array(base)+a*np.array(delta)) for a in STRENGTHS])
        # Exact unnormalized scores, factored to avoid storing the same
        # recipient logits and orthogonal bystanders several thousand times.
        raw["recipient_logits"]=np.array(base)
        raw[name+"_difference"]=np.array(delta)
        raw[name+"_predictions"]=scores.argmax(-1).astype(np.uint8)
        raw[name+"_case1_Will_delta"]=np.array(trace)[:,1,0]
        for j,a in enumerate(STRENGTHS):
            for w in WAITS:
                full=net.branch(swap(A,B,U,mask,a),w)
                error=max(error,peak(full[:,I,I]-scores[j,w]))
                sweep.append(dict(family=family,mask=name,strength=a,wait=w,**counts(full.argmax(-1),truth)))
            for c in range(12):
                for target in range(16):
                    preds=scores[j,:,c,target].argmax(-1)
                    switched=np.where(preds[1:]!=preds[:-1])[0]+1
                    donor=np.where(preds==truth[c,1,target])[0]
                    switches.append(dict(family=family,mask=name,strength=a,pair=c,target=target,
                                         initial=preds[0],first_change=switched[0] if len(switched) else "",
                                         changes=len(switched),first_donor=donor[0] if len(donor) else "",
                                         final=preds[-1]))
    # Confirm the previously observed correction regression without rounding.
    stream=[(i,i%4) for i in I]+[(0,0)]*31+[(0,2)]
    tokens=np.array([[w for i,c in stream for w in (i,20,c+16)]])
    previous=net.encode(tokens,64)
    intact=net.query(previous,0)[0][0]
    cleared=net.query(reset(previous[1]),0)[0][0]
    assert max(projection,mirrored,error,exchange)<1e-11
    np.savez_compressed(ROOT/f"{family}.npz",**raw)
    return dict(baseline=int((baseline.argmax(-1)==truth).sum()),max_projection_error=projection,
                max_mirror_error=mirrored,max_affine_error=error,max_power_error=exchange,
                correction_intact=intact.tolist(),correction_reset=cleared.tolist())


if __name__=="__main__":
    report={"weights_sha256":hashlib.sha256((ROOT/"weights.npz").read_bytes()).hexdigest()}
    summary=[];controls=[];sweep=[];switches=[]
    for family in ("primary","retention"):
        report[family]=replicate(family,summary,controls,sweep,switches)
        print(family,report[family],flush=True)
    for row in summary:
        successful=(row["mask"]=="all" or row["mask"]=="source" and row["wait"]==64
                    or row["mask"]=="except_source" and row["wait"]==0)
        assert row["others"]==2880 and row["complete"]==row["donor"]==192*successful
    save("transplant.csv",summary)
    save("controls.csv",controls)
    save("sweep.csv",sweep)
    save("switches.csv",switches)
    (ROOT/"checks.json").write_text(json.dumps(report,indent=2)+"\n")
