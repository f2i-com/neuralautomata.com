"""Seeded storage experiment with no language-planning decisions."""
from random import Random
from pathlib import Path
import json
import subprocess
import statistics

HERE=Path(__file__).resolve().parent
NAMES='Mira Leo Nia Ivo Tess Rowan'.split()
FIELDS='friend mentor city job preference'.split()
WORDS=NAMES+' Perth Hobart Darwin Kyoto Lima Paris pilot mason artist baker nurse chef tea cinnamon pears sesame walnuts oranges'.split()
SEED=295017
WORLDS=48
UNKNOWN=24
assert len(WORDS)==UNKNOWN


def generate():
    r=Random(SEED)
    worlds=[]
    for _ in range(WORLDS):
        values={}
        def write(p,f):
            choices=[v+6*max(0,f-1) for v in range(6)]
            if (p,f) in values:
                choices.remove(values[p,f])
            v=values[p,f]=r.choice(choices)
            return [p,f,v]

        def ask(city):
            out=[]
            for d in range(1,6):
                for p in r.sample(range(6),2):
                    out.append([p,[r.randrange(2) for _ in range(d-1)]+[2 if city else r.randrange(2,5)]])
            return out
        def phase(name,writes,queries,reopen=False):
            return dict(name=name,writes=writes,queries=queries,reopen=reopen)

        other=[(p,f) for p in range(6) for f in range(5) if f!=2]
        r.shuffle(other)
        cq=ask(True)
        world=[phase('missing',[write(*key) for key in other],cq),
               phase('filled',[write(p,2) for p in r.sample(range(6),6)],cq),
               phase('corrected',[write(p,2) for p in r.sample(range(6),6)],cq),
               phase('reopened',[],cq,True)]
        oq=ask(False)
        world += [phase('overflow',[write(r.randrange(6),r.randrange(5)) for _ in range(84)],oq),
                  phase('reopened_long',[],oq,True)]
        worlds.append(world)
    return worlds


def peek(table,q):
    p,path=q
    result=[]
    for f in path:
        v=table.get((p,f),UNKNOWN)
        result.append(v)
        if v>=6:
            break
        p=v
    return result


def stream(worlds,k):
    """The unbounded log is visible only to the independent scoring key."""
    for i,world in enumerate(worlds):
        table={}
        log=[]
        current=[]
        saved=[]
        for phase in world:
            if phase['reopen']:
                current=[]
                # Explicitly persist and reload the non-neural record histories.
                saved=json.loads(json.dumps(saved))
                compact=json.loads(json.dumps([[p,f,v] for (p,f),v in table.items()]))
                table={(p,f):v for p,f,v in compact}
            for p,f,v in phase['writes']:
                table[p,f]=v
                current.append([p,f,v])
                saved.append([p,f,v])
                del current[:-k]
                del saved[:-k]
                log.append([p,f,v])
            latest=[[p,f,v] for (p,f),v in table.items()]
            for q in phase['queries']:
                yield i,phase['name'],q,log,current,saved,latest,table


def summarize(rows, engine):
    def metric(items):
        n=len(items)
        return dict(n=n,answer=sum(x['target'][-1]==x[engine][-1] for x in items),
                    trace=sum(x['target']==x[engine] for x in items),
                    wrong=sum(x['target'][-1]!=x[engine][-1] and x[engine][-1]!=UNKNOWN for x in items),
                    withheld=sum(x['target'][-1]!=UNKNOWN and x[engine][-1]==UNKNOWN for x in items))
    return dict(phases={key:metric([x for x in rows if x['phase']==key])
                        for key in dict.fromkeys(x['phase'] for x in rows)},
                byDepth={str(i):metric([x for x in rows if len(x['path'])==i and x['phase']!='missing'])
                         for i in range(1,6)})


def timing(values):
    return dict(n=len(values),medianMs=round(statistics.median(values),6),
                p95Ms=round(sorted(values)[int(.95*len(values))],6))


def cells(worlds,engine='cells'):
    assert engine in ('cells','grid')
    payload=dict(worlds=worlds,names=NAMES,fields=FIELDS,words=WORDS)
    data=subprocess.run(['node',str(HERE/(engine+'.mjs'))], input=json.dumps(payload),
                        check=True,text=True,stdout=subprocess.PIPE).stdout
    return json.loads(data)
