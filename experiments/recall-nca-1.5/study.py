"""Frozen held-out English and memory design, source counts, overload, and edits."""
import csv, hashlib, json, random, time, tempfile
from pathlib import Path
import numpy as np
from language import NAMES,SPEAKERS,examples,tokens,normalize
from recall import Network,Session,ROOT,REL,VAL,ACT,find

PEOPLE=[n.replace('’',"'") for n in NAMES[2]]
SRC=SPEAKERS[2]
PROPS=['likes {}','lives in {}','works as a {}','trusts {}','helps {}','follows {}']
ASK=['What colour does {} like?','Where does {} live?','What does {} do for work?',
     'Who does {} trust?','Who does {} help?','Who does {} follow?']
WITHDRAW=["{}'s favourite colour",'where {} lives',"{}'s job",'who {} trusts','who {} helps','who {} follows']
RESULT=ROOT/'results'


def save(name,rows):
    with (RESULT/name).open('w',encoding='utf8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)


def template_score(net):
    # Source, subject, object, predicate and act must all agree with the generator.
    matches=0; rejected=0
    for text,roles,a,r in examples(72003,2400,2):
        parts=tokens(text)
        s,p,v=[next((w for w,k in zip(parts,roles) if k==j),'') for j in [1,2,3]]
        example=net.parse(text)
        rejected+=bool(example['error'])
        matches+=tuple(example[k] for k in ('source','person','value','act','relation','error'))==(
            s,p or s,v,ACT[a],REL[r],'')
    return matches,rejected


def tell(g,s,p,r,v):
    text=f"{s}: {p} "+PROPS[r].format(v)+'.' if v else f"{s}: I retract my claim about "+WITHDRAW[r].format(p)+'.'
    return g.tell(text)


def expected(history,p,r):
    # The evaluation oracle only sees the intended utterances, never neural state.
    seen=set();values=set()
    for speaker,name,relation,value in reversed(history):
        if (name,relation)!=(p,r) or speaker in seen:continue
        seen.add(speaker)
        if value:values.add(value)
    return 'Unknown' if not values else next(iter(values)) if len(values)==1 else 'Conflict'


def participant_count(net,count,seed):
    rows=[]
    for t in range(12):
        g=Session(net)
        history=[]
        order=SRC[:count].copy()
        random.Random(199+t).shuffle(order)
        p=PEOPLE[t]
        r=t%6
        vals=VAL[r] if r<3 else PEOPLE
        i,j=vals[t%len(vals)],vals[(t+1)%len(vals)]
        def put(s,v):
            out=tell(g,s,p,r,v)
            history.append((s,p,r,v))
            if out['error']:raise AssertionError(out)
        def score(stage):
            truth=expected(history,p,r)
            guess,prob=g.ask(ASK[r].format(p))
            rows.append(dict(seed=seed,speakers=count,case=t,stage=stage,person=p,relation=REL[r],
                             truth=truth,guess=guess,prob=round(float(prob.max()),8),correct=int(truth==guess)))
        score('missing')
        for s in order:put(s,i)
        score('agree')
        put(order[0],j)
        score('lone_dissent')
        for k in range(12):
            aside=g.tell(f"{order[k%count]}: Maybe {p} "+PROPS[r].format(j)+'.')
            assert not aside['error']
        score('after_asides')
        put(order[0],None)
        score('withdraw_dissent')
        put(order[-1],j)
        for s in order[1:-1]:put(s,None)
        score('one_left')
        put(order[-1],None)
        score('empty')
    return rows


def seed_board(net):
    g=Session(net)
    truth=np.full((16,6),'Unknown',dtype=object)
    for r in range(6):
        for i,name in enumerate(PEOPLE):
            v=VAL[r][(i*3+r)%4] if r<3 else PEOPLE[(i+r+1)%16]
            out=tell(g,SRC[r],name,r,v)
            assert not out['error'],out
            truth[i,r]=v
    g.wait(6)
    assert g.people==PEOPLE
    return g,truth


def projection(net,seed,base,truth):
    res=[]
    donor=Session(net)
    for i in reversed(range(16)):
        tell(donor,SRC[0],PEOPLE[i],0,VAL[0][(i*3+2)%4])
    donor.wait(6)
    masks={'none':[],'all':range(16),'input':[0],'reader':[15],'inverse':range(1,16)}
    for i in range(16):
        for name,cells in masks.items():
            g=base.copy()
            g.transplant(donor,PEOPLE[i],REL[0],SRC[0],cells)
            want=truth.copy();want[i,0]=VAL[0][(i*3+2)%4]
            for wait in (0,64):
                g.wait(wait)
                got=g.board()
                wrong=got!=want;wrong[i,0]=False
                res.append(dict(seed=seed,target=PEOPLE[i],mask=name,wait=wait,donor=want[i,0],old=truth[i,0],
                                predicted=got[i,0],other_correct=95-int(wrong.sum()),
                                complete=int(np.all(got==want))))
    return res


def integrated(net,seed,base,answer):
    out=[]
    for skip in ['none','correction','transplant','damage','live','reuse']:
        g=base.copy()
        truth=answer.copy()
        def check(stage):
            pred=g.board()
            out.append(dict(seed=seed,omit=skip,stage=stage,correct=int((pred==truth).sum()),
                            total=truth.size,ticks=g.ticks,errors=json.dumps(np.argwhere(pred!=truth).tolist())))
        check('initial')
        if skip!='correction':
            tell(g,SRC[1],PEOPLE[0],1,'Darwin');truth[0,1]='Darwin'
        check('correction')
        g.wait(6)
        if skip!='transplant':
            donor=base.copy()
            tell(donor,SRC[2],PEOPLE[1],2,'teacher');donor.wait(6)
            g.transplant(donor,PEOPLE[1],'works',SRC[2],[0])
            truth[1,2]='teacher'
        g.wait(64);check('transplant')
        if skip!='damage':g.damage([10,11,14,15])
        g.wait(64);check('regenerated')
        if skip!='live':
            right=0
            for k in range(128):
                i,r=k%16,(k//16)%6
                right+=int(g.ask(ASK[r].format(PEOPLE[i]))[0]==truth[i,r])
            out.append(dict(seed=seed,omit=skip,stage='read_sequence',correct=right,total=128,ticks=g.ticks,errors=''))
        else:g.wait(128*7)
        check('after_reads')
        if skip!='reuse':
            g.reuse('Will','Téa')
            truth[truth=='Will']='Unknown'
            truth[14,:]='Unknown'
            tell(g,SRC[0],'Téa',0,'red');truth[14,0]='red'
            assert g.ask('What colour does Will like?')[0]=='Unknown'
        check('slot_reuse')
    return out


def dynamic(net,seed):
    rows=[]
    names=PEOPLE+['Person'+chr(97+j//26)+chr(97+j%26) for j in range(48)]
    for cap in (16,64):
        for n in (4,8,16,17,24,32,64):
            g=Session(net,capacity=cap)
            values=[VAL[0][(i*3+1)%4] for i in range(n)]
            refused=0
            for k,name in enumerate(names[:n]):refused+=int(bool(tell(g,SRC[0],name,0,values[k])['error']))
            hits=wrong=0
            for i in range(n):
                guess=g.ask(ASK[0].format(names[i]))[0]
                if i<cap:hits+=int(guess==values[i])
                else:wrong+=int(guess!='Unknown')
            missing=g.ask('Where does Tovi live?')[0]
            assert missing=='Unknown' and len(g.people)==min(n,cap)
            rows.append(dict(seed=seed,requested=n,slots=cap,accepted=len(g.people),refused=refused,
                             correct=hits,false_match=wrong,bank_bytes=g.bank.nbytes,
                             name_bytes=len(json.dumps([g.people,g.sources],ensure_ascii=False).encode())))
    return rows


def repeated(net,seed,base,truth):
    rows=[]
    for style in ('single','cycle','random','return'):
        for mode in ('live','copy','protected'):
            rng=random.Random(5622)
            g=base.copy();ref=truth.copy()
            shadow=base.copy()
            good=0;first=0;elapsed=0
            for t in range(1,513):
                if t<=128 and t>8 and t%8==1:
                    who=(t//8)%16
                    value=VAL[0][(who*3+t//8)%4]
                    for m in (g,shadow):tell(m,SRC[0],PEOPLE[who],0,value)
                    ref[who,0]=value
                k={'single':0,'cycle':(t-1)%96,'random':rng.randrange(96),
                   'return':0 if t%2 else rng.randrange(96)}[style]
                i,r=divmod(k,6)
                start=time.perf_counter_ns()
                y=g.query(PEOPLE[i],REL[r],mode)[0]
                elapsed+=time.perf_counter_ns()-start
                shadow.wait(7)
                good+=int(y==ref[i,r])
                if y!=ref[i,r] and not first:first=t
                if t in (1,4,16,64,128,512):
                    rows.append(dict(seed=seed,sequence=style,mode=mode,questions=t,correct=good,first_wrong=first or '',
                                 final_correct=int((g.board()==ref).sum()),drift=float(abs(g.bank-shadow.bank).max()),
                                 copied_bank_bytes=g.bank.nbytes*t if mode=='copy' else 0,us_per_read=elapsed/t/1000))
            tell(g,SRC[2],PEOPLE[2],2,'pilot')
            ref[2,2]='pilot'
            assert (g.board()==ref).all()
    return rows


def main():
    RESULT.mkdir(exist_ok=True)
    scores=[];voices=[];dynamic_rows=[];edits=[];combined=[];reads=[]
    for seed in range(1,6):
        net=Network(seed)
        good,rejected=template_score(net)
        scores.append(dict(seed=seed,exact=good,total=2400,rejected=rejected,sha256=hashlib.sha256(
            (ROOT/f'runs/seed-{seed}.json').read_bytes()).hexdigest()))
        for n in [3,4,6,8]:voices.extend(participant_count(net,n,seed))
        dynamic_rows.extend(dynamic(net,seed))
        base,truth=seed_board(net)
        edits.extend(projection(net,seed,base,truth))
        combined.extend(integrated(net,seed,base,truth))
        reads.extend(repeated(net,seed,base,truth))
        print(seed,good,sum(r['correct'] for r in voices if r['seed']==seed),flush=True)
    for name,rows in [('english',scores),('sources',voices),('capacity',dynamic_rows),
                      ('edits',edits),('integrated',combined),('retrieval',reads)]:
        save(name+'.csv',rows)
    print('Unsuccessful combined stages',sum(r['correct']!=r['total'] for r in combined))


if __name__=='__main__':main()
