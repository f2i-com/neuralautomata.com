"""Score script-level memory and language, paired with the frozen 1.6 baseline."""
import csv,json,hashlib
from collections import defaultdict,Counter
from roles import ROOT,examples
from dialogue import prior,Session,REL,VAL,old
from itertools import product

RESULT=ROOT/'results'
def write(name,records):
    RESULT.mkdir(exist_ok=True)
    with (RESULT/name).open('w',newline='',encoding='utf8') as f:
        w=csv.DictWriter(f,fieldnames=list(records[0]))
        w.writeheader();w.writerows(records)

def answer(g,text):
    try:return g.ask(text)[0]
    except ValueError:return 'Rejected'

def replay(path,net,cls):
    rows=[];writes=[]
    for line in path.read_text(encoding='utf8').splitlines():
        line=line.strip()
        if not line:continue
        if line.startswith('#'):
            _,group,key=line.split()
            g=cls(net)
            index=0
        elif line.startswith('? '):
            expected,q=line[2:].split(' | ')
            result=answer(g,q)
            index+=1
            rows.append(dict(panel=path.parent.name,model=cls.__module__,seed=net.seed,group=group,script=key,
                             index=index,question=q,gold=expected,result=result,correct=int(result==expected)))
        else:
            for record in (g.feed(line) if cls==Session else [g.tell(line)]):
                writes.append(dict(panel=path.parent.name,model=cls.__module__,seed=net.seed,group=group,script=key,
                                   input=line,**{k:record.get(k,'') for k in ('act','person','relation','source','value','reason','error')}))
    assert len(rows)==60
    return rows,writes

# Counterbalanced test. All names are arbitrary, including which name occurs first.
# These new surface forms were written by the model developer. Separate from blind scripts.
PAIRS=[('Åke','Oisín'),('Inès','Ruža'),('Vân','Núñez'),('Søren','Teo'),('Mei-Lin','Rémy'),('Nadège','Mārtiņš')]
PATTERNS=[
    ('forward','A V B'),('cleft','B is the one A V'),
    ('relative','A is the one who actually V B'),('passive','B is currently P by A'),
    ('focused','It is B whom A now V'),('embedded','The person A currently V is B'),
    ('topic','B, that is who A V'),('delayed','The one who actually V B is A')]
def trials():
    for n,(x,y) in enumerate(PAIRS):
        for r,(verb,part) in enumerate([('trusts','trusted'),('helps','helped'),('follows','followed')],3):
            for style,template in PATTERNS:
                for a,b in [(x,y),(y,x)]:
                    text=template.translate(str.maketrans({'V':verb,'P':part,'A':a,'B':b}))
                    yield style,'Neri: '+text+'.',a,b,r

def contrast(net,cls):
    rows=[];g=cls(net)
    for style,t,a,b,r in trials():
        grid=g.copy()
        line=grid.tell(t)
        decoded=int(not line['error'] and (line['act'],line['source'],line['person'],line['relation'],line['value'])==('report','Neri',a,REL[r],b))
        # Each read starts with the identical post-utterance memory.
        out=answer(grid.copy(),'Who does '+a+' '+REL[r][:-1]+'?')
        rev=answer(grid.copy(),'Who does '+b+' '+REL[r][:-1]+'?')
        inv=answer(grid.copy(),'Who '+REL[r]+' '+b+'?')
        rows.append(dict(model=cls.__module__,seed=net.seed,style=style,sentence=t,person=a,relation=REL[r],target=b,
                         parsed=line['person'],decoded=decoded,out=out,reverse=rev,inverse=inv,forward_ok=int(out==b),
                         reverse_ok=int(rev=='Unknown'),inverse_ok=int(inv==a),all_ok=int(out==b and rev=='Unknown' and inv==a)))
    return rows

def freeze():
    files=['roles.py','dialogue.py','conversation.py','train.py','english.js','evaluate.py','export.py','viewer/engine.js',*[f'runs/roles-{s}.json' for s in range(6)]]
    return {f:hashlib.sha256((ROOT/f).read_bytes()).hexdigest() for f in files}

def score(blind=False):
    files=[ROOT/'base'/p/'dialogues.txt' for p in ('heldout','finalpanel')]
    if blind:
        assert json.loads((ROOT/'frozen.json').read_text())==freeze()
        files.extend([ROOT/'panel/dialogues.txt',ROOT/'replication/dialogues.txt'])
    qa=[];writes=[];pairs=[]
    for seed in range(1,6):
        net=prior.Reader(seed)
        for cls in [prior.Session,Session]:
            for p in files:
                rows,log=replay(p,net,cls)
                qa.extend(rows);writes.extend(log)
            pairs.extend(contrast(net,cls))
    write('questions.csv',qa);write('interpretation.csv',writes);write('contrast.csv',pairs)
    summary={}
    for model in ('base.dialogue','dialogue'):
        q=[x for x in qa if x['model']==model]
        a=[x for x in pairs if x['model']==model]
        summary[model]={'scripts':{},'contrast':{}}
        for p in files:
            panel=p.parent.name
            rows=[x for x in q if x['panel']==panel]
            by_group={k:sum(x['correct'] for x in rows if x['group']==k) for k in sorted({x['group'] for x in rows})}
            by_seed=[sum(x['correct'] for x in rows if x['seed']==s) for s in range(1,6)]
            summary[model]['scripts'][panel]=dict(correct=sum(by_seed),total=len(rows),by_group=by_group,by_seed=by_seed)
        for pattern in ['total']+[x[0] for x in PATTERNS]:
            rows=[x for x in a if x['style']==pattern or pattern=='total']
            summary[model]['contrast'][pattern]=dict(n=len(rows),**{k:sum(x[k] for x in rows) for k in ('decoded','forward_ok','reverse_ok','inverse_ok','all_ok')})
        print(model,summary[model]['scripts'],summary[model]['contrast']['total'])
    (RESULT/'english.json').write_text(json.dumps(summary,indent=2)+'\n')
if __name__=='__main__':score(True)
