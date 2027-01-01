"""Replay the historical six-person damage and four-person live-query tests."""
from frozen import Frozen,reset,np,ROOT
from run import save
import random


def six_person():
    # Independent replay of 1.3 challenge.py, six_revise at scenario index four.
    rng=random.Random(20604)
    histories=[];queries=[];answers=[]
    for _ in range(24):
        names=[0,1]+rng.sample(range(2,6),4)
        rng.shuffle(names)
        values={p:rng.randrange(4) for p in names}
        events=list(values.items())
        for _ in range(12):
            p=rng.choice(names)
            values[p]=(values[p]+rng.randint(1,3))%4
            events.append((p,values[p]))
        for rotation in range(4):
            histories.append([w for p,c in events for w in (p,20,16+(c+rotation)%4)])
            queries.append(names)
            answers.append([(values[p]+rotation)%4 for p in names])
    return np.array(histories),np.array(queries),np.array(answers)


def reader_damage():
    x,q,y=six_person()
    rows=[]
    for family in ("primary","retention","isolated"):
        for seed in range(1,6):
            net=Frozen(family,seed)
            for mode in ("mixed","no_exchange"):
                _,bank,_=net.encode(x,no_mix=mode=="no_exchange")
                bank[:,-1]=0
                scores=net.branch(bank,no_mix=mode=="no_exchange")
                guesses=np.take_along_axis(scores.argmax(-1),q,axis=-1)
                correct=(guesses==y)
                rows.append(dict(family=family,seed=seed,mode=mode,correct=correct.sum(),
                                 total=y.size,perfect=correct.all(1).sum(),episodes=len(x)))
    save("reader_damage.csv",rows)
    for model,want in [("primary",2858),("retention",2880),("isolated",720)]:
        for mode in ("mixed","no_exchange"):
            found=sum(r["correct"] for r in rows if r["family"]==model and r["mode"]==mode)
            print(model,mode,found,"/ 2880",flush=True)
            assert found==(want if mode=="mixed" else 720)


def dialogue():
    names=np.tile(np.repeat([[0,1,2,3],[6,7,8,9]],4,axis=0),(3,1))
    n=len(names)
    rows=[]
    for family in ("primary","retention"):
        for seed in range(1,6):
            net=Frozen(family,seed)
            y=np.tile((np.arange(4)[:,None]+np.arange(4))%4,(6,1))
            x=np.stack((names,np.full_like(names,20),16+y),-1).reshape(n,12)
            live=branch=net.encode(x,wait=0)
            correct=[]
            for turn in range(128):
                if turn and turn%8==0:
                    # Only the final group gets the 15 subsequent corrections.
                    who=(turn//8-1)%4
                    y[16:,who]=(y[16:,who]+1)%4
                    def revise(state):
                        tail=tuple(s[16:] for s in state)
                        for w in (names[16:,who],20,16+y[16:,who]):
                            tail=net.step(tail,w)
                        return tuple(np.concatenate((s[:16],t)) for s,t in zip(state,tail))
                    live,branch=revise(live),revise(branch)
                pos=np.full(n,turn%4)
                pos[:8]=0
                q=names[np.arange(n),pos]
                truth=y[np.arange(n),pos]
                joint=tuple(np.concatenate((a,b)) for a,b in zip(live,branch))
                scores,revised=net.query(joint,np.tile(q,2))
                live=tuple(s[:n] for s in revised)
                # Nine quiet ticks on the permanent state of the copy reader.
                for _ in range(9):branch=net.step(branch)
                ok=(scores.argmax(-1).reshape(2,n)==truth).reshape(2,3,2,4)
                correct.append(ok)
                if turn+1 in (1,4,16,64,128):
                    result=np.array(correct)
                    for i,mode in enumerate(("live","copy")):
                        for j,label in enumerate(("repeat","cycle","cycle_edits")):
                            for g,cohort in enumerate(("familiar","new")):
                                passed=result[:,i,j,g]
                                rows.append(dict(family=family,seed=seed,task=label,mode=mode,
                                                 cohort=cohort,turns=turn+1,correct=passed.sum(),
                                                 total=passed.size,perfect=passed.all(0).sum()))
            print(family,seed,"dialogue done",flush=True)
    save("dialogue.csv",rows)
    for mode in ("live","copy"):
        group=[r for r in rows if r["task"]=="cycle" and r["mode"]==mode
               and r["family"]=="primary" and r["turns"]==128]
        correct=sum(r["correct"] for r in group)
        total=sum(r["total"] for r in group)
        print(mode,correct,total,correct/total)
        assert correct==(1424 if mode=="live" else 5120)


if __name__=="__main__":
    reader_damage()
    dialogue()
