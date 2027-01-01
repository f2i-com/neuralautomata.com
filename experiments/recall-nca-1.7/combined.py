"""Synchronized 1.7 integration check. Run python -B combined.py from this checkout."""
import csv
import hashlib
import json
from pathlib import Path

import numpy as np
from dialogue import Session, prior, REL, VAL
from readers.detector import observable, predict
from readers.fixtures import ASK, PROPS, WITHDRAW
from readers.pool import MODES, read

ROOT=Path(__file__).resolve().parent
OUT=ROOT/'results'
PEOPLE='Léonie Anton Eleri Minh Sanjay Pía Akari Birgit Yara Mads Célia Kiril Zofia Selim Frida Jolene'.split()
SOURCES='Ida Einar Farah Jiho Ulrik Pranav Elin Rocco'.split()
NEW='Tomas'
TARGET=(0,5)
CITY=(1,1)
BEFORE,AFTER=PEOPLE[6],PEOPLE[10]
OMIT=('none','correction','transplant','detector','damage','questions','reuse')
STABLE=('filled','edited','dispute','recovered','withdrawn','live','retired','replacement')
STATUS=('Unknown','Confirmed','Conflict')


def compact(x):
    return json.dumps(x,ensure_ascii=False,separators=(',',':'))


def save(name,rows):
    with (OUT/f'combined-{name}.csv').open('w',newline='',encoding='utf8') as f:
        w=csv.DictWriter(f,fieldnames=rows[0],lineterminator='\n')
        w.writeheader()
        w.writerows(rows)


def send(g,speaker,person,r,value):
    """Check the parsed record against the planned write before using its state."""
    phrase=(person+' '+PROPS[r].format(value) if value else
            'I retract my claim about '+WITHDRAW[r].format(person))
    out=g.tell(f'{speaker}: {phrase}.')
    expected=(speaker,person,REL[r],value or '','report' if value else 'withdraw','')
    assert tuple(out[k] for k in ('source','person','relation','value','act','error'))==expected,out


def setup(seed):
    net=prior.Reader(seed)
    g=Session(net,capacity=17)
    # The score oracle is the scripted ledger, independent of the model's writes.
    ledger=np.full((16,6,8),'',dtype=object)
    for r in (0,2,1,3,4,5):
        for i,person in enumerate(PEOPLE):
            v=VAL[r][(3*i+r)%4] if r<3 else PEOPLE[(i+r+1)%16]
            for j,s in enumerate(SOURCES):
                send(g,s,person,r,v)
                ledger[i,r,j]=v
    g.wait(6)
    assert g.people==PEOPLE and g.sources==SOURCES
    assert np.all(g.bank[:,:16].sum(-1)>.999)
    assert (ledger[TARGET]==BEFORE).all() and (ledger[CITY]=='Sydney').all()
    # Both donor registries are independently allocated in reverse.
    donor=Session(net,capacity=17)
    for person in reversed(PEOPLE):send(donor,SOURCES[-1],person,0,'blue')
    for s in reversed(SOURCES):send(donor,s,PEOPLE[0],TARGET[1],AFTER)
    donor.wait(6)
    assert donor.people==PEOPLE[::-1] and donor.sources==SOURCES[::-1]
    assert donor.copy().ask(ASK[5].format(PEOPLE[0]))[0]==AFTER
    return g,donor,ledger


def oracle(ledger):
    answer=np.empty((16,6),dtype=object)
    for key in np.ndindex(answer.shape):
        values=set(ledger[key])-{''}
        answer[key]='Unknown' if not values else next(iter(values)) if len(values)==1 else 'Conflict'
    return answer


def digest(g):
    """A diagnostic cannot modify the bank, registry, or clock."""
    h=hashlib.sha256(g.bank.tobytes())
    h.update(compact([g.ticks,g.people,g.sources]).encode('utf8'))
    return h.hexdigest()


class Arm:
    def __init__(self,seed,omit,base,ledger,state):
        self.g=base.copy()
        self.ledger=ledger.copy()
        self.seed=seed
        self.omit=omit
        self.state=None if omit=='detector' else state
        self.slots=list(range(16))
        self.generations=[0]*17
        self.stages=[]
        self.traces=[]
        self.live=[]
        self.keys=[]
        if omit=='reuse':
            # Reserve immediately, but keep the active board at exactly 16 people.
            self.g.people.append(NEW)

    def probe(self,stage,wave=False):
        """Each sampled board is a disposable read at wait + 7. Questions have
        no write/erase gate, so one timed branch supplies 96 parallel readouts."""
        g=self.g
        wanted=oracle(self.ledger)
        labels=np.array(g.labels)
        count=65 if wave else 1
        branch=g.copy()
        projections=[]
        past=[]
        initial=[]
        before=digest(g)
        for t in range(count+7):
            if 3<=t<count+3:past.append(branch.bank[-1][TARGET].copy())
            if t>=7:
                projections.append(branch.bank[-1,self.slots].copy())
                initial.append(branch.bank[0][TARGET].copy())
            if t<count+6:branch.tick()
        x=np.stack(projections)
        target=x[:,TARGET[0],TARGET[1]]
        # Confirm the parallel optimization using an actual English question.
        for wait in ((0,21,64) if wave else (0,)):
            b=g.copy()
            b.wait(wait)
            _,p=b.ask(ASK[TARGET[1]].format(PEOPLE[TARGET[0]]))
            assert np.array_equal(b.bank[-1,self.slots],x[wait])
            assert np.allclose(p,read(g.net,target[wait]),rtol=0,atol=1e-12)
        # A diagnostic is observational only. The oracle never enters this call.
        if self.state is not None:
            features=observable(target,np.stack(past),np.stack(initial))
            evidence,moving=predict(self.state,features)
        individual=labels[read(g.net,target[...,None,:]).argmax(-1)]
        predicted={}
        collateral={}
        for m in MODES:
            probs=read(g.net,x,m)
            answers=labels[probs.argmax(-1)]
            predicted[m]=(answers,probs[:,TARGET[0],TARGET[1]])
            wrong=answers!=wanted
            wrong[:,TARGET[0],TARGET[1]]=False
            collateral[m]=wrong
        for w in range(count):
            row=dict(seed=self.seed,omit=self.omit,stage=stage,wait=w,
                     start=g.ticks+w,read_tick=g.ticks+w+7,subject=PEOPLE[TARGET[0]],
                     relation=REL[TARGET[1]],intended=wanted[TARGET],
                     source_truth=compact(self.ledger[TARGET].tolist()),
                     source_top=compact(individual[w].tolist()),
                     rows=compact(target[w][:,[12+6,12+10]].astype(float).round(8).tolist()),
                     evidence=STATUS[int(evidence[w])] if self.state is not None else '',
                     moving=int(moving[w]) if self.state is not None else '')
            for m in MODES:
                answers,prob=predicted[m]
                row[m]=answers[w][TARGET]
                row[m+'_p']=compact(prob[w,[12+6,12+10,-2,-1]].round(8).tolist())
                row[m+'_others']=95-int(collateral[m][w].sum())
                row[m+'_errors']=compact([[g.people[self.slots[i]],REL[r],wanted[i,r],answers[w,i,r]]
                                          for i,r in np.argwhere(collateral[m][w])])
            if wave:self.traces.append(row)
            if w in (0,count-1):
                name={'edit':'edited','damage':'recovered'}[stage] if w==64 else stage
                # Keep source-resolved forecasts, including the silent and retired rows.
                # A singleton source has the same probabilities for all pooling rules.
                pred=read(g.net,x[w,...,None,:]).argmax(-1)
                source_expected=np.where(self.ledger=='','Unknown',self.ledger)
                source_wrong=labels[pred]!=source_expected
                slot_generations=[self.generations[i] for i in self.slots]
                self.keys.append(dict(slots=self.slots.copy(),generations=slot_generations,
                    people=[g.people[i] for i in self.slots],source_top=labels[pred],
                    source_truth=source_expected,answers=np.stack([predicted[m][0][w] for m in MODES]),
                    truth=wanted))
                summary=dict(row,stage=name,stable=int(name in STABLE),slot=self.slots[-1],
                             generation=self.generations[self.slots[-1]],active_name=g.people[self.slots[-1]],
                             wrong_sources=int(source_wrong.sum()),
                             correction=wanted[CITY],board_sha256=hashlib.sha256(x[w].tobytes()).hexdigest())
                for m in MODES:
                    # A moving mixture has no required handover time.
                    summary[m+'_correct']=None if name=='edit' else summary[m+'_others']+int(summary[m]==wanted[TARGET])
                self.stages.append(summary)
        assert digest(g)==before
        if wave:g.wait(64)

    def run(self,donor):
        g=self.g
        self.probe('filled')
        # Last of eight ordinary corrections and the eight-row transplant share an edge.
        if self.omit=='correction':g.wait(8)
        else:
            for s in SOURCES:send(g,s,PEOPLE[CITY[0]],CITY[1],'Darwin')
            self.ledger[CITY]='Darwin'
        clock=g.ticks
        if self.omit!='transplant':
            for s in SOURCES:g.transplant(donor,PEOPLE[TARGET[0]],REL[TARGET[1]],s,[0])
            self.ledger[TARGET]=AFTER
        assert g.ticks==clock
        self.probe('edit',wave=True)
        # Keep the dissent real when the transplant is omitted.
        other=AFTER if self.omit=='transplant' else BEFORE
        for s in SOURCES[1:]:send(g,s,PEOPLE[0],TARGET[1],other)
        self.ledger[TARGET][1:]=other
        g.wait(6)
        self.probe('dispute')
        if self.omit!='damage':
            g.bank[1:,TARGET[0],TARGET[1],1:]=0
            g.dirty.add(TARGET)
        self.probe('damage',wave=True)
        for s in SOURCES[1:]:send(g,s,PEOPLE[0],TARGET[1],None)
        self.ledger[TARGET][1:]=''
        g.wait(6)
        self.probe('withdrawn')
        wanted=oracle(self.ledger)
        if self.omit=='questions':g.wait(128*7)
        else:
            for j in range(128):
                i,r=(j*17%96)//6,(j*17%96)%6
                msg=ASK[r].format(PEOPLE[i])
                answer,prob=g.ask(msg)
                x=g.bank[-1,i,r]
                row=dict(seed=self.seed,omit=self.omit,question=j+1,tick=g.ticks,text=msg,
                         generation=self.generations[i],expected=wanted[i,r])
                for mode in MODES:
                    p=read(g.net,x,mode)
                    row[mode]=g.labels[int(p.argmax())]
                    if mode=='sum':
                        assert answer==row[mode] and np.allclose(prob,p)
                self.live.append(row)
        self.probe('live')
        if self.omit=='reuse':
            g.wait(6)
            self.slots[-1]=16
        else:
            g.reuse(PEOPLE[-1],NEW)
            self.ledger[self.ledger==PEOPLE[-1]]=''
            self.generations[15]+=1
        self.ledger[-1]=''
        self.probe('retired')
        send(g,SOURCES[0],NEW,0,'red')
        self.ledger[-1,0,0]='red'
        g.wait(6)
        self.probe('replacement')
        assert g.people[self.slots[-1]]==NEW
        return self

    def result(self):
        rows=[row for row in self.stages if row['stable']]
        assert [row['stage'] for row in rows]==list(STABLE)
        out=dict(seed=self.seed,omit=self.omit,end_tick=self.g.ticks,stable_fields=len(rows)*96,
                 stable_sources=len(rows)*96*8,source_errors=sum(row['wrong_sources'] for row in rows),
                 live=len(self.live),wave_frames=len(self.traces),board=digest(self.g))
        for m in MODES:
            shared=[row for row in self.traces if row['stage']=='edit']
            damage=[row for row in self.traces if row['stage']=='damage']
            out[m+'_stable']=sum(row[m+'_correct'] for row in rows)
            out[m+'_live']=sum(row[m]==row['expected'] for row in self.live)
            out[m+'_false_conflict']=sum(row[m]=='Conflict' for row in shared)
            out[m+'_recovery_wait']=max([-1]+[row['wait'] for row in damage if row[m]!='Conflict'])+1
            out[m+'_missed_conflict']=sum(row[m]!='Conflict' for row in damage)
            out[m+'_wave_others']=sum(row[m+'_others'] for row in self.traces)
        return out


def run():
    models=json.loads((ROOT/'readers/results/models.json').read_text())
    state=models[models['chosen']]['state']
    sessions,stages,traces,live,keys=[],[],[],[],[]
    for seed in range(1,6):
        base,donor,ledger=setup(seed)
        reference=None
        for omit in OMIT:
            arm=Arm(seed,omit,base,ledger,state).run(donor)
            record=arm.result()
            if omit=='none':reference=arm
            assert [(r['stage'],r['read_tick']) for r in reference.stages]==[
                (r['stage'],r['read_tick']) for r in arm.stages]
            if omit in ('questions','detector'):
                assert record['board']==reference.result()['board']
            if omit=='detector':
                assert all(a['board_sha256']==b['board_sha256'] for a,b in zip(arm.stages,reference.stages))
            sessions.append(record)
            stages.extend(arm.stages)
            traces.extend(arm.traces)
            live.extend(arm.live)
            keys.extend(arm.keys)
        print('Combined seed',seed,flush=True)
    assert len(set(r['end_tick'] for r in sessions))==1
    OUT.mkdir(exist_ok=True)
    for name,data in [('sessions',sessions),('stages',stages),('traces',traces),('live',live)]:
        save(name,data)
    # Array 0 on each axis follows the CSV order. No pickles or platform-specific objects.
    np.savez_compressed(OUT/'combined-keys.npz',**{
        field:np.asarray([s[field] for s in keys],dtype='u1' if field in ('slots','generations') else str)
        for field in keys[0]})
    result=dict(people=PEOPLE,sources=SOURCES,replacement=NEW,columns=[BEFORE,AFTER],
                question_ticks=7,capacity=17,detector=models['chosen'],sessions=len(sessions),
                boards=len(stages),wave_frames=len(traces),live_questions=len(live),clock=sessions[0]['end_tick'],
                stable_sources=sum(r['stable_sources'] for r in sessions),
                source_errors=sum(r['source_errors'] for r in sessions))
    for m in MODES:
        result[m]={}
        for arm in OMIT:
            selected=[r for r in sessions if r['omit']==arm]
            result[m][arm]={k:sum(r[k] for r in selected) for k in
                ('stable_fields','live','wave_frames',m+'_stable',m+'_live',m+'_false_conflict',
                 m+'_missed_conflict',m+'_wave_others')}
            result[m][arm]['recovery_waits']=[r[m+'_recovery_wait'] for r in selected]
    (OUT/'combined.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
    print({k:result[k]['none'] for k in MODES})


if __name__=='__main__':run()
