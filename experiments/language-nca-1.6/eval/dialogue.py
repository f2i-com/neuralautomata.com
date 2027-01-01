"""Focused direction and continuity probes. Frames are intentionally familiar."""
import random,torch
from chat import Session,execute,DEMO
from lnca.io import ROOT,write
from lnca.tokens import PERSON
from lnca.cells import Grid
from lnca.planner import EDGES
from .worlds import registry,NAMES

def run():
    torch.set_num_threads(2)
    rng=random.Random(120704)
    session=Session()
    examples=[]
    for statement in DEMO:
        examples.append(dict(text=statement,reply=session.send(statement),path=session.last_trace))
    rows=[]
    past={'trusts':'trusted','helps':'helped','follows':'followed'}
    for f in EDGES:
        for _ in range(100):
            start=rng.choice(NAMES)
            reg=registry(rng,start)
            p=reg[start]
            a,b,c,d=rng.sample([x for x in PERSON if x!=p],4)
            g=Grid()
            g.write('S0',p,f,a)
            g.write('S0',b,f,p)
            g.write('S1',c,f,p)
            g.write('S2',d,f,b)
            questions=[f'Who does {start} {f[:-1]}?',f'Who is {past[f]} by {start}?',f'Who {f} {start}?']
            preds=[x[0] for x in session.planner.infer([(s,reg) for s in questions])]
            reads=[execute(g,q,reg.values()) if q else [] for q in preds]
            right=[p==want for p,want in zip(preds,[(p,[f]),(p,[f]),(p,['inverse:'+f])])]
            initial=all(right) and [t[-1]['value'] for t in reads[:2]]==[a,a] and set(reads[2][-1]['value'])=={b,c}
            inverse=preds[-1]
            g.write('S3',c,f,d)
            conflict=execute(g,inverse,reg.values()) if inverse else []
            g.retract('S3',c,f)
            g.write('S0',b,f,d)
            edit=execute(g,inverse,reg.values()) if inverse else []
            g.retract('S1',c,f)
            missing=execute(g,inverse,reg.values()) if inverse else []
            correct=initial and conflict[-1]['value']==[b] and edit[-1]['value']==[c] and missing[-1]['value']=='Unknown'
            rows.append(dict(field=f,questions=questions,registry=reg,people=[p,a,b,c,d],plans=preds,reads=reads,
                             correct_plans=right,initial=initial,all_phases=correct))
    turns=[]
    for j in range(60):
        session.reset()
        x,y=rng.sample(list(session.registry),2)
        old,new,other=rng.sample(['Perth','Hobart','Sydney','Darwin'],3)
        dialogue=[(f'Mia: {x} lives in {old}.',None),('Where does she live?',old),
            (f'Mia: Actually, {new}.',None),('What city does she call home?',new),
            (f'Jin: {y} lives in {other}.',None),(f'How about {y}?',other),
            (f'And {x}?',new),(f'Jin: {x} lives in {other}.',None),
            (f'Where does {x} live?','Conflict'),(f'Jin: I retract that {x} lives in {other}.',None),
            ('Where does she live?',new)]
        history=[]
        for line,expected in dialogue:
            reply=session.send(line)
            observed=session.last_trace[-1]['value'] if session.last_trace else None
            history.append(dict(text=line,expected=expected,observed=observed,reply=reply))
        turns.append(history)
    counts=dict(worlds=len(rows),by_question=[sum(r['correct_plans'][j] for r in rows) for j in range(3)],
                three_answers=sum(r['initial'] for r in rows),all_phases=sum(r['all_phases'] for r in rows),
                dialogues=len(turns),all_correct=sum(all(t['expected']==t['observed'] for t in turn) for turn in turns),
                queries=sum(t['expected'] is not None for turn in turns for t in turn),
                correct=sum(t['expected'] is not None and t['expected']==t['observed'] for turn in turns for t in turn))
    print(counts)
    write(ROOT/'results/dialogue.json',dict(summary=counts,illustration=examples,direction=rows,turns=turns))
if __name__=='__main__':run()
