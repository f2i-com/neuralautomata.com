"""Paired open conversation experiment. Gold statements are only used by the scorer and oracle."""
import csv,json,hashlib
from collections import Counter
import numpy as np
from dialogue import Session,prior,Reader,REL
from scope import ROOT

RESULT=ROOT/'results'
MODELS=['1.8','last','all','local','1.9','oracle']
PANELS=['previous/'+x for x in ['baseline/base/heldout','baseline/base/finalpanel','baseline/panel','baseline/replication','sealed','validation']]+['blind','final']
DEV_HASHES={'dialogues.txt':'a04596d4c6dacE2acbc094d719b2b2610ba6c2036e54de9e33970bc90737cdca'.lower(),
              'facts.json':'39a49bf84bc5a02a20550327a2c0fe3745068fde5893214f3735d3aa73fc03e8'}

FINAL_HASHES={'dialogues.txt':'091cff48aa7544e1fd4d3821cf4e6f226384c6e00e0db3fb20302d7b8354a024',
              'facts.json':'357b7890e6e86edd6137f035cdb01ae56075f1b065fabfc6340fbc25f8cb9f44'}

def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def manifest():
    files=['ellipsis.py','train.py','scope.py','dialogue.py','shared.js','memory.js','export.py','viewer/engine.js','evaluate.py']
    files+=[p.relative_to(ROOT).as_posix() for sub in ['runs','previous'] for p in sorted((ROOT/sub).rglob('*')) if p.is_file() and '__pycache__' not in p.parts]
    return {name:digest(ROOT/name) for name in files}
def check():
    assert json.loads((ROOT/'freeze.json').read_text())==manifest(),'Changed model or evaluation code'
    assert {name:digest(ROOT/'blind'/name) for name in DEV_HASHES}==DEV_HASHES
    assert {name:digest(ROOT/'final'/name) for name in FINAL_HASHES}==FINAL_HASHES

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
            g=prior.Session(reader) if model=='1.8' else Session(reader,mode=model if model in ('all','last','local') else 'learned')
            key=dict(panel=path.split('/')[-1],model=model,seed=reader.seed,group=group,script=code)
        elif kind=='ask':
            n,q,answer=args
            # New probes read an isolated copy. Historical panels retain their original protocol.
            isolated=path in ('blind','final')
            try:result=(g.copy() if isolated else g).ask(q)[0]
            except ValueError:result='Rejected'
            if isolated:g.wait(7)
            questions.append(dict(**key,question_id=n,question=q,expected=answer,answer=result,correct=int(answer==result)))
        else:
            n,utterance=args
            s=utterance.split(':',1)[0]
            expected=[triple(s,x) for x in gold[code][n-1]] if path in ('previous/sealed','previous/validation','blind','final') else []
            records=oracle_feed(g,expected) if model=='oracle' else g.feed(utterance)
            actual=[tuple(l[k] for k in ('source','act','person','relation','value')) for l in records if l['act'] in ('report','withdraw') and not l['error']]
            for line in records:
                decisions.append(dict(**key,turn=n,original=utterance,**{k:line.get(k,'') for k in ('text','split','pointer','inherited','fromTurn','scopeScore','act','source','person','relation','value','error')}))
            if path not in ('previous/sealed','previous/validation','blind','final'):continue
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
    gold={k:json.loads((ROOT/k/'facts.json').read_text(encoding='utf8')) for k in ('previous/sealed','previous/validation','blind','final')}
    assert all(len(g)==16 and all(len(rows)==4 for rows in g.values()) for g in gold.values())
    qa=[];facts=[];decisions=[]
    for seed in range(1,6):
        net=Reader(seed)
        for path in PANELS:
            for m in MODELS if path in ('blind','final') else ('1.8','1.9'):
                q,f,d=replay(path,m,net,gold.get(path))
                qa.extend(q);facts.extend(f);decisions.extend(d)
        print('checkpoint',seed,flush=True)
    write('answers.csv',qa);write('sentences.csv',facts);write('decisions.csv',decisions)
    score={}
    fresh=[r for r in qa if r['panel']=='final']
    facts=[r for r in facts if r['panel']=='final']
    for model in MODELS:
        answers=[r for r in fresh if r['model']==model]
        rows=[r for r in facts if r['model']==model]
        q=summarize(answers,'correct',96)
        f=summarize(rows,'exact',64)
        counts={k:sum(x[k] for x in rows) for k in ('required','emitted','matched')}
        f.update(counts)
        f.update(recall=f['matched']/f['required'],precision=f['matched']/max(1,f['emitted']))
        score[model]=dict(questions=q,statements=f)
        if model in ('1.8','1.9'):
            score[model]['previous']={k.split('/')[-1]:summarize([r for r in qa if r['panel']==k.split('/')[-1] and r['model']==model],'correct',96 if k in ('previous/sealed','previous/validation','blind') else 60) for k in PANELS[:-1]}
        print(model,q['correct'],f['correct'],counts,flush=True)
    score['paired']={m:{'questions':paired(fresh,'correct','1.9',m),'sentences':paired(facts,'exact','1.9',m)} for m in ('1.8','last','all','local')}
    (RESULT/'scores.json').write_text(json.dumps(score,indent=2)+'\n')
if __name__=='__main__':run()
