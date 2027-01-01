"""Reproduce the 1.4 transition and normal-conversation controls."""
from frozen import *
WINS=[(18,25),(12,33),(13,31),(14,30),(16,27)]
PROB=[.7766,.9936,.9877,.9821,.8936]
def ordinary(net,seed):
    # A and B are 0 and 1, withdrawals 2 and 3, Maybe 4, Asks 5, Jokes 6, Chat 7.
    turns=[(0,1,2),(0,0,17),(1,5,5),(4,1,3),(0,2,4),(1,1,1)]
    distract=[(4,1,3),(0,3,14),(5,1,20),(7,31,13),(1,56,17),(6,1,13),(0,2,9),(1,23,10)]
    rows=[]
    for name,tail,truth in [('preset',None,21),('with_noise',[],21),('withdraw_B',[(3,1,20)],2),
                            ('withdraw_A',[(2,1,20)],1),('withdraw_both',[(2,1,20),(3,1,20)],20)]:
        seq=turns if tail is None else turns+distract+tail
        s=net.run(seq,drain=0)
        answers={1:truth,0:17,2:4 if tail is None else 9,5:5}
        if tail is not None:answers[3]=14
        for key,want in answers.items():
            p=net.query(s,key)
            assert p.argmax()==want
            rows.append(dict(seed=seed,case=name,key=key,truth=VALUES[want],answer=VALUES[p.argmax()],prob=p.max()))
    for name,seq,want in [('one_report',[(0,1,1)],21),('both_reports',[(0,1,1),(1,1,1)],1)]:
        s=net.run(seq,net.run(world(0)[0]),drain=0)
        y=net.query(s,1)
        assert y.argmax()==want
        rows.append(dict(seed=seed,case=name,key=1,truth=VALUES[want],answer=VALUES[y.argmax()],prob=y.max()))
    return rows

def reference(net,seed):
    histories=[world(d) for d in range(2)]
    states=[net.run(h) for h,y in histories]
    for (_,truth),s in zip(histories,states):
        assert all(net.query(s,k).argmax()==v for k,v in enumerate(truth))
    R,sig=states[0];D,_=states[1]
    assert np.all(histories[0][1]!=histories[1][1])
    for a in [R,D,sig,net.keys,*net.w.values()]:a.flags.writeable=False
    bound=dict(edit_error=0.,probe_error=0.,mix_error=0.,bank_gap=0.)
    rows=[];ret=[];windows=[]
    for bank,banks in [('both',(0,1)),('A',(0,)),('B',(1,))]:
        for mask,cells in list(MASKS.items())[:4]:
            m=edit(R,D,net.keys[1],cells,banks)
            assert np.array_equal(edit(R,D,net.keys[1],cells,banks,0),R)
            assert np.array_equal(edit(R,R,net.keys[1],cells,banks),R)
            for i in range(16):
                expected=net.project(R[i])
                if i in cells:
                    for b in banks:expected[1,b]=net.project(D[i])[1,b]
                err=abs(net.project(m[i])-expected).max()
                bound['edit_error']=max(float(err),bound['edit_error'])
            # A final in-flight report has arrived at the reader and leaves on tick one.
            s=(m,sig)
            for a in (2,3):
                seq=net.run([(a,1,20)],net.run([],s,drain=128))
                p=net.query(seq,1)
                expect=1 if 0 in cells and 3-a in banks else 2
                assert p.argmax()==expect
                ret.append(dict(seed=seed,mask=mask,bank=bank,withdraw='AB'[a-2],
                              answer=VALUES[p.argmax()],prob=p.max()))
            f=np.zeros(16);f[cells]=1
            current=[]
            for wait in range(65):
                # Every query has zero erase and zero object. Its row is the
                # same as seven silent steps, checked explicitly below.
                reader=(np.linalg.matrix_power(MIX,7)[15]@s[0].reshape(16,-1)).reshape(64,2,20)
                projected=net.project(reader)
                pp=net.read(projected)
                if bank=='both' and wait in (0,12,21,25,34,64):
                    for k in (1,0,5,63):
                        err=abs(net.query(s,k)-pp[k]).max()
                        bound['probe_error']=max(float(err),bound['probe_error'])
                z=projected[1]
                mass=np.linalg.matrix_power(MIX,7)[15]@f
                for b in banks:
                    bound['mix_error']=max(float(abs(z[b,1]-mass)),bound['mix_error'])
                if bank=='both':
                    bound['bank_gap']=max(float(abs(z[0]-z[1]).max()),bound['bank_gap'])
                other=np.delete(pp.argmax(1)==histories[0][1],1)
                assert other.all()
                y=pp[1]
                current.append(dict(seed=seed,bank=bank,mask=mask,wait=wait,tick=wait+7,
                         answer=VALUES[y.argmax()],maya=y[2],bill=y[1],conflict=y[21],unknown=y[20],
                         a_maya=z[0,2],a_bill=z[0,1],b_maya=z[1,2],b_bill=z[1,1],others=int(other.sum())))
                s=net.step(s);f=MIX@f
            if bank=='both':
                hits=[r['wait'] for r in current if r['answer']=='Conflict']
                peak=max(current,key=lambda r:r['conflict'])
                if mask in ('input','inverse'):
                    start,stop=WINS[seed-1]
                    assert hits==list(range(start,stop+1)) and peak['wait']==21
                    assert abs(peak['conflict']-PROB[seed-1])<.00005
                    expected=('Maya','Bill') if mask=='input' else ('Bill','Maya')
                    assert (current[0]['answer'],current[-1]['answer'])==expected
                else:
                    assert not hits and all(r['answer']==('Bill' if mask=='all' else 'Maya') for r in current)
                windows.append(dict(seed=seed,mask=mask,first=hits[0] if hits else '',last=hits[-1] if hits else '',
                   peak_wait=peak['wait'] if hits else '',peak_probability=peak['conflict'],
                   bystanders=sum(r['others'] for r in current)))
            rows.extend(current)
    assert max(bound.values())<1e-12
    return rows,windows,ret,bound

def mechanism(net,seed):
    rows=[]
    for depth in [3,6]:
        for rate in [0.,.1,.2,.4]:
            for alpha in [.25,.5,.75,1.]:
                # Exact line recurrence on equal-distance cells, not a fit.
                f=np.zeros(depth+1)
                f[0]=1
                mass=[]
                for _ in range(136):
                    mass.append(f[-1])
                    f[1:]=(1-rate)*f[1:]+rate*f[:-1]
                for inverse in [False,True]:
                    for clock in sorted(set([7,depth+1])):
                        bill=np.array(mass[clock:clock+129])
                        if inverse:bill=1-bill
                        z=np.zeros((129,2,20))
                        z[:,:,1]=alpha*bill[:,None]
                        z[:,:,2]=1-z[:,:,1]
                        p=net.read(z)
                        peak=int(p[:,21].argmax())
                        rows.append(dict(seed=seed,depth=depth,rate=rate,strength=alpha,mask='inverse' if inverse else 'input',
                            query_ticks=clock,horizon=128,peak_wait=peak if np.ptp(p[:,21])>1e-10 else '',
                            peak=p[peak,21],top_conflict=int((p.argmax(1)==21).sum()),
                            max_at_horizon=int(peak==128)))
    return rows


if __name__=='__main__':
    results=[];windows=[];ordinary_rows=[];after=[];errors=[];dynamics=[]
    for seed in range(1,6):
        model=Frozen(seed)
        ordinary_rows.extend(ordinary(model,seed))
        r,w,a,err=reference(model,seed)
        results.extend(r);windows.extend(w);after.extend(a);errors.append(err)
        dynamics.extend(mechanism(model,seed))
        print(seed,w[0],flush=True)
    save('reference.csv',results);save('windows.csv',windows)
    save('ordinary.csv',ordinary_rows);save('withdrawals.csv',after)
    dump('checks.json',errors);save('mechanism.csv',dynamics)
