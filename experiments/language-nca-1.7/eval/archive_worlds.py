"""Private generator and answer key. No dependency from lnca to this package."""
import random
# Archived Language NCA 1.0 fresh-1 test settings, kept independent of the current scorer.
PROTOCOL={'testSeed':591837, 'testPerDepth':100,
          'variants':['original','edited','erased','disputed','distractor']}
def worlds(split):
    r=random.Random(PROTOCOL[split+'Seed'])
    for depth in range(1,7):
        for j in range(PROTOCOL[split+'PerDepth']):
            # Every graph receives a fresh random injection. No slot encodes its position.
            pool=('Véréa Ylno Rèmi Táya Jiro Åsa Lupo Neša Ðari Juna Ivar Udo' if split=='validation'
                  else 'Maël Èva Yuto Kōra Āri Leyla Otso Zoë Inès Seán Béo Néo').split()
            r.shuffle(pool)
            registry=dict(zip(pool,r.sample([f'P{i}' for i in range(12)],12)))
            p=[registry[k] for k in pool]
            rels=r.choices(['trusts','follows','helps'],k=depth-1)
            edges=[('WRITE',f'S{r.randrange(4)}',p[i],f,p[i+1]) for i,f in enumerate(rels)]
            source=r.randrange(4)
            old,new,decoy=r.sample(['Hobart','Sydney','Perth','Darwin'],3)
            def city(v,s=source,k=depth-1):
                return 'WRITE','S'+str(s),p[k],'city',v
            # Keep order fixed across worlds except when inserting a new claim.
            order=list(range(depth))
            r.shuffle(order)
            subject=pool[0]
            for f in rels:subject='the person '+subject+' '+f
            q='Where does '+subject+' live?'
            if j%4==1:q='By the way, '+q
            if j%4==2:q='Where does '+subject+' live now?'
            if j%4==3:q='Which city does '+subject+' live in?'
            for variant,result in zip(PROTOCOL['variants'],[old,new,'Unknown','Conflict',old]):
                sequence=edges+[city(new if variant=='edited' else old)]
                events=[sequence[k] for k in order if not (k==depth-1 and variant=='erased')]
                if variant=='disputed':events.append(city(new,(source+1)%4))
                if variant=='distractor':events.append(city(decoy,k=depth+1))
                inv={v:k for k,v in registry.items()}
                texts=[]
                for op,s,a,f,b in events:
                    if f!='city':text=inv[a]+' '+f+' '+inv[b]+'.'
                    elif j%5==4:text=inv[a]+' now lives in '+b+'.'
                    elif j%5==3:text=b+' is where '+inv[a]+' lives.'
                    else:text=inv[a]+' lives in '+b+'.'
                    texts.append((s,text,registry))
                yield dict(world=f'{split}-{depth}-{j:03}',depth=depth,variant=variant,texts=texts,
                           q=('S0',q,registry),plan=(p[0],rels+['city']),events=events,
                           path=[(a,f,b) for op,s,a,f,b in edges]+[(p[depth-1],'city',result)],
                           answer=result)
def reference(events,plan):
    facts={}
    for op,s,p,f,v in events:
        scoped=facts.setdefault((p,f),{})
        if op=='WRITE':scoped[s]=v
        elif op=='RETRACT':scoped.pop(s,None)
        else:raise ValueError(op)
    if not plan:return []
    p,fs=plan
    out=[]
    for f in fs:
        values=set(facts.get((p,f),{}).values())
        v=next(iter(values)) if len(values)==1 else 'Conflict' if values else 'Unknown'
        out.append((p,f,v))
        if v in ('Unknown','Conflict'):break
        p=v
    return out
