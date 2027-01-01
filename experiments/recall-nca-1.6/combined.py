"""Run the English parser, live 1.5 grid and two-bank transition diagnostic together."""
import json
import numpy as np
from dialogue import Session,Reader,ROOT,REL,VAL,old
from evaluate import write

NAMES="Ainsley Brisa Céline Devon Elsie Farah Giselle Hadley Isobel Juno Kian Léon Marisol Nessa Otis Poppy".split()
SPEAKERS=('Sasha','Teun','Remi')
QUESTIONS=['What colour does {} like?', 'Where does {} live?', 'What does {} do for work?', 'Who does {} trust?']
SKIPS=('none','correction','transplant','disagreement','damage','questions','reuse')
EVIDENCE=['Confirmed','Conflict','Unknown']


def setup(net):
    g=Session(net)
    expected=np.full((16,6),'Unknown',dtype=object)
    for r in (0,2,3,1):
        for i,p in enumerate(NAMES):
            value=VAL[r][i%4] if r<3 else NAMES[(i+1)%16]
            phrase=['likes','works as a','trusts','lives in'][(0,3,1,2)[r]]
            for s in ((0,1) if r==3 else ((0,2,1)[r],)):
                record=g.tell(f'{SPEAKERS[s]}: {p} {phrase} {value}.')
                assert not record['error'],record
            expected[i,r]=value
    assert g.people==NAMES and g.sources==list(SPEAKERS)
    g.wait(6)
    return g,expected


def diagnostic(w,h,source,upstream):
    z=h[-1]
    mass=z.sum(1)
    norm=z/np.maximum(1e-12,mass[:,None])
    features=[mass.min(),mass.max(),np.abs(norm[0]-norm[1]).sum()/2,(mass-z.max(1)).max()]
    for comparison in (h[-2],h[-5],source,upstream):
        features.append(np.log1p(100*min(1,np.max(np.abs(z-comparison))))/np.log(101))
    a,b,c,d=map(np.array,w)
    logit=c@np.tanh(a@features+b)+d
    return EVIDENCE[int(logit[:3].argmax())],float(1/(1+np.exp(-logit[3])))


def sweep(g,seed,weights):
    # Keep the value reader untouched. The diagnostic sees only the first
    # two speaker rows in this constructed case with exactly two sources.
    branch=g.copy()
    history=[]
    rows=[]
    for t in range(72):
        if t:branch.tick()
        z=branch.bank[:,4,3,:2].astype(float)
        history.append(z[-1])
        if t<7:continue
        status,prob=diagnostic(weights,history,z[0],(z[11]+z[14])/2)
        pred=branch.net.read(branch.bank[-1,4,3])
        value=branch.labels[pred.argmax()]
        if t in (7,28,71):
            check=g.copy();check.wait(t-7)
            direct,probs=check.ask('Who does Elsie trust?')
            assert value==direct and np.max(abs(pred-probs))<1e-5
        rows.append(dict(seed=seed,wait=t-7,tick=t,original=value,conflict_probability=pred[-1],
            bank_difference=float(abs(z[-1,0]-z[-1,1]).max()),new_mass=z[-1,0,18],
            evidence=status,unsettled_probability=prob,unsettled=int(prob>=.5)))
    return rows


def integrated(seed,weights):
    net=Reader(seed);base,truth=setup(net)
    donor=base.copy()
    for source in SPEAKERS[:2]:donor.tell(source+': Elsie trusts Giselle.')
    donor.wait(6)
    stages=[];trace=[]
    for omit in SKIPS:
        g=base.copy();expected=truth.copy()
        def check(stage):
            actual=g.board()
            errors=[(str(g.people[i]),REL[r],str(expected[i,r]),str(actual[i,r])) for i,r in np.argwhere(actual!=expected)]
            stages.append(dict(seed=seed,omitted=omit,stage=stage,ticks=g.ticks,correct=int((actual==expected).sum()),
                total=expected.size,errors=json.dumps(errors,ensure_ascii=False)))
        check('initial')
        if omit!='correction':
            g.tell('Remi: Actually, make that Sydney.')
            expected[15,1]='Sydney'
        else:g.wait(1)
        g.wait(6)
        check('elliptical_update')
        if omit!='transplant':
            for source in SPEAKERS[:2]:g.transplant(donor,'Elsie','trusts',source,[0])
            expected[4,3]='Giselle'
        if omit=='none':trace=sweep(g,seed,weights)
        g.wait(64)
        check('settled')
        if omit!='disagreement':
            g.tell('Teun: Elsie trusts Kian.')
            expected[4,3]='Conflict'
        else:g.wait(1)
        check('opposition')
        if omit!='disagreement':
            g.tell('Teun: Scratch that.')
            expected[4,3]=truth[4,3] if omit=='transplant' else 'Giselle'
        else:g.wait(1)
        g.wait(6);check('withdrawal')
        if omit!='damage':g.damage([10,11,14,15])
        g.wait(64)
        check('patch_recovery')
        if omit!='questions':
            errors=[]
            for j in range(128):
                p,r=j%16,(j//16)%4
                question=QUESTIONS[r].format(NAMES[p])
                predicted=g.ask(question)[0]
                if expected[p,r]!=predicted:errors.append([question,expected[p,r],predicted])
            stages.append(dict(seed=seed,omitted=omit,stage='128_live',ticks=g.ticks,
                               correct=128-len(errors),total=128,errors=json.dumps(errors,ensure_ascii=False)))
        else:g.wait(128*7)
        check('after_questions')
        if omit!='reuse':
            g.reuse('Brisa','Uma')
            g.tell('Remi: Uma lives in Hobart.')
            expected[expected=='Brisa']='Unknown'
            expected[1]='Unknown';expected[1,1]='Hobart'
            assert g.copy().ask('Where does Brisa live?')[0]=='Unknown'
        else:g.wait(7)
        check('after_reuse')
    return stages,trace


if __name__=='__main__':
    heads=json.loads((ROOT/'transition/heads.json').read_text())['models']
    stages=[];traces=[]
    for k in range(1,6):
        s,t=integrated(k,heads[str(k)]['upstream'])
        stages+=s;traces+=t
        print(k,sum(q['correct']!=q['total'] for q in s),t[21]['original'],t[21]['evidence'],t[21]['unsettled'])
    write('combined.csv',stages)
    write('combined_trace.csv',traces)
