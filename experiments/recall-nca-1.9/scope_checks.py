"""Post-evaluation diagnostic. Exchange the cue, hold the facts and names fixed."""
from itertools import permutations
from collections import Counter
from evaluate import Reader, Session, write, encode, check
from dialogue import prior

FIELDS = [
    ('likes','colour','likes green','green','What colour does Leni like?'),
    ('lives','city','lives in Perth','Perth','Where does Leni live?'),
    ('works','job','works as a pilot','pilot',"What is Leni's job?"),
]

def trials(g, model):
    for a,b in permutations(FIELDS,2):
        other=next(x for x in FIELDS if x not in (a,b))
        for place in ('inline','reply'):
            for cue,phrase,selected in [
                ('both','Leni does both',[a,b]),
                ('first','Leni does the former',[a]),
                ('last','Leni does the latter',[b]),
                ('field 1','same '+a[1]+' for Leni',[a]),
                ('field 2','same '+b[1]+' for Leni',[b]),
                ('absent','same '+other[1]+' for Leni',[])]:
                prefix='Ken: Jules '+a[2]+' and '+b[2]
                inline=place=='inline'
                text=prefix+(', and '+phrase if inline else '.\nMira: '+phrase[0].upper()+phrase[1:])+'.'
                expected=[('Ken','Jules',x[0],x[3]) for x in (a,b)]
                expected+=[('Ken' if inline else 'Mira','Leni',x[0],x[3]) for x in selected]
                grid=g.copy()
                lines=grid.feed(text)
                actual=[tuple(l[k] for k in ('source','person','relation','value')) for l in lines
                        if not l['error'] and l['act'] in ('report','withdraw')]
                target=[x[3] if x in selected else 'Unknown' for x in FIELDS]
                answers=[grid.copy().ask(x[4])[0] for x in FIELDS]
                yield dict(model=model,seed=g.net.seed,place=place,cue=cue,text=text,
                           exact=int(Counter(expected)==Counter(actual)),all_answers=int(answers==target),
                           expected=encode(expected),actual=encode(actual),targets=encode(target),answers=encode(answers))

def run():
    check()
    rows=[]
    for model in ('1.8','last','all','local','learned'):
        for seed in range(1,6):
            reader=Reader(seed)
            grid=prior.Session(reader) if model=='1.8' else Session(reader,mode=model)
            rows.extend(trials(grid,model))
        data=[r for r in rows if r['model']==model]
        print(model,len(data),'trials',sum(x['exact'] for x in data),'exact,',
              sum(x['all_answers'] for x in data),'all three answers correct',flush=True)
    write('scope_checks.csv',rows)

if __name__=='__main__':run()
