"""Paired open conversation experiment. Gold statements are only used by the scorer and oracle."""
import csv,json,hashlib
from collections import Counter
import numpy as np
from dialogue import Session,prior,Reader,REL
from export import ROOT

RESULT=ROOT/'results'
MODELS=['1.9','anchor','recent','input','1.10','oracle']
PANELS=['previous/previous/'+x for x in ['baseline/base/heldout','baseline/base/finalpanel','baseline/panel','baseline/replication','sealed','validation']]+['previous/blind','previous/final','holdout']
ISOLATED=PANELS[-3:]
LABELLED=PANELS[-5:]
FINAL_HASHES={'dialogues.txt':'81f87bfcfcb0d43d3d43af7e961bdc1f8a1d25b0f088fd38f5eb69bacf9c186f',
              'facts.json':'07b5a84c8a7e83b5ab118b4c0bfff669f976560ae497acdd24560aca94dda46f'}

def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def manifest():
    files=['comparison.py','dialogue.py','route.js','reference.js','export.py','viewer/engine.js','evaluate.py']
    files+=[p.relative_to(ROOT).as_posix() for sub in ['previous'] for p in sorted((ROOT/sub).rglob('*')) if p.is_file() and '__pycache__' not in p.parts]
    return {name:digest(ROOT/name) for name in files}
def check():
    assert json.loads((ROOT/'freeze.json').read_text())==manifest(),'Changed model or evaluation code'
    assert {name:digest(ROOT/'holdout'/name) for name in FINAL_HASHES}==FINAL_HASHES

def write(file,records):
    RESULT.mkdir(exist_ok=True)
    with (RESULT/file).open('w',encoding='utf8',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=list(records[0]));writer.writeheader();writer.writerows(records)

def script(path):
    for row in (ROOT/path/'dialogues.txt').read_text(encoding='utf8').splitlines():
        if not row.strip():continue
        if row.startswith('#'):
            _,group,code=row.split()
            statement=question=0
            yield 'start',(group,code)
        elif row.startswith('? '):
            question+=1
            answer,q=row[2:].split(' | ')
            yield 'ask',(question,q,answer)
        else:
            statement+=1
            yield 'report',(statement,row)

def triple(source,x):
    p,r,v=x
    return (source,'report' if v is not None else 'withdraw',p,r,v or '')

def encode(rows):return json.dumps(rows,ensure_ascii=False,separators=(',',':'))
def oracle_feed(grid,gold):
    rows=[]
    for s,act,p,r,v in gold:
        line=dict(source=s,act=act,person=p,relation=r,value=v,error='',correction=False,reason='Oracle',text='',inverse=False)
        line=grid.put(line)
        if not line['error']:grid.focus(line)
        rows.append(line)
    return rows

def replay(path,model,reader,gold):
    questions=[];facts=[];decisions=[]
    for kind,args in script(path):
        if kind=='start':
            group,code=args
            g=prior.Session(reader) if model=='1.9' else Session(reader,comparison=model if model in ('anchor','recent','input') else 'routed')
            key=dict(panel=path.split('/')[-1],model=model,seed=reader.seed,group=group,script=code)
        elif kind=='ask':
            n,q,answer=args
            # New probes read an isolated copy. Historical panels retain their original protocol.
            isolated=path in ISOLATED
            try:result=(g.copy() if isolated else g).ask(q)[0]
            except ValueError:result='Rejected'
            if isolated:g.wait(7)
            questions.append(dict(**key,question_id=n,question=q,expected=answer,answer=result,correct=int(answer==result)))
        else:
            n,utterance=args
            s=utterance.split(':',1)[0]
            expected=[triple(s,x) for x in gold[code][n-1]] if path in LABELLED else []
            records=oracle_feed(g,expected) if model=='oracle' else g.feed(utterance)
            actual=[tuple(l[k] for k in ('source','act','person','relation','value')) for l in records if l['act'] in ('report','withdraw') and not l['error']]
            for line in records:
                decisions.append(dict(**key,turn=n,original=utterance,**{k:line.get(k,'') for k in ('text','split','anchor','targetField','destinationField','recipient','status','evidence','pointer','inherited','fromTurn','scopeScore','act','source','person','relation','value','error')}))
            if path not in LABELLED:continue
            # Match multiplicity. Order only matters for repeated edits at the same address.
            E=Counter(expected);A=Counter(actual)
            def state(items):
                return {(s,p,r):(act,v) for s,act,p,r,v in items}
            facts.append(dict(**key,turn=n,original=utterance,gold=encode(expected),written=encode(actual),
                    required=len(expected),emitted=len(actual),matched=sum((E&A).values()),exact=int(E==A and state(expected)==state(actual)),
                    missing=encode(list((E-A).elements())),extra=encode(list((A-E).elements()))))
    return questions,facts,decisions

def summarize(rows,field,n):
    assert len(rows)==5*n
    per_seed=[sum(x[field] for x in rows if x['seed']==s) for s in range(1,6)]
    groups={k:[sum(x[field] for x in rows if x['group']==k),sum(x['group']==k for x in rows)] for k in sorted({x['group'] for x in rows})}
    return dict(correct=sum(per_seed),total=len(rows),by_seed=per_seed,groups=groups)

def paired(rows,field,a,b):
    names=sorted({r['script'] for r in rows})
    assert len(names)==16
    def blocks(model):return np.array([np.mean([r[field] for r in rows if r['model']==model and r['script']==name]) for name in names])
    delta=(blocks(a)-blocks(b))*100
    sim=np.random.default_rng(18027).choice(delta,size=(10000,len(delta))).mean(1)
    return dict(delta_pp=round(float(delta.mean()),3),interval_pp=np.percentile(sim,[2.5,97.5]).round(3).tolist())

def run():
    check()
    gold={k:json.loads((ROOT/k/'facts.json').read_text(encoding='utf8')) for k in LABELLED}
    assert all(len(g)==16 and all(len(rows)==4 for rows in g.values()) for g in gold.values())
    qa=[];facts=[];decisions=[]
    for seed in range(1,6):
        net=Reader(seed)
        for path in PANELS:
            for m in MODELS if path=='holdout' else ('1.9','1.10'):
                q,f,d=replay(path,m,net,gold.get(path))
                qa.extend(q);facts.extend(f);decisions.extend(d)
        print('checkpoint',seed,flush=True)
    write('answers.csv',qa);write('sentences.csv',facts);write('decisions.csv',decisions)
    score={}
    fresh=[r for r in qa if r['panel']=='holdout']
    facts=[r for r in facts if r['panel']=='holdout']
    for model in MODELS:
        answers=[r for r in fresh if r['model']==model]
        rows=[r for r in facts if r['model']==model]
        q=summarize(answers,'correct',96)
        f=summarize(rows,'exact',64)
        counts={k:sum(x[k] for x in rows) for k in ('required','emitted','matched')}
        f.update(counts)
        f.update(recall=f['matched']/f['required'],precision=f['matched']/max(1,f['emitted']))
        score[model]=dict(questions=q,statements=f)
        if model in ('1.9','1.10'):
            score[model]['previous']={k.split('/')[-1]:summarize([r for r in qa if r['panel']==k.split('/')[-1] and r['model']==model],'correct',96 if k in LABELLED else 60) for k in PANELS[:-1]}
        print(model,q['correct'],f['correct'],counts,flush=True)
    score['paired']={m:{'questions':paired(fresh,'correct','1.10',m),'sentences':paired(facts,'exact','1.10',m)} for m in ('1.9','anchor','recent','input')}
    (RESULT/'scores.json').write_text(json.dumps(score,indent=2)+'\n')
if __name__=='__main__':run()
