"""Read-only 1.21 comparisons with no reference names or labels supplied to the writer."""
import argparse,re,sys,time
from collections import Counter,defaultdict
from pathlib import Path
import torch
from .schema import ROOT,RUN,DATA,sha,read,write,stream

PRIOR=ROOT.parent/'language-nca-1.21'
DEFAULT={'Alice':'P2','Lance':'P7','Dana':'P9','Orla':'P10','Rafi':'P4','Edda':'P11',
         'Vera':'P5','Mara':'P0','Ivo':'P1','Ada':'P3','Otis':'P8','Zoe':'P6'}
MODES=('whole','split','gold_sentences','auto_register')
FIELD={'city':'lives_in','trusts':'trusts','colour':'colour'}
def segments(t):
    groups=[]
    end=0
    for m in re.finditer(r'[.?!](?:["”»])?(?=\s|$)|\Z',t):
        part=t[end:m.end()]
        if part.strip():groups.append((end+len(part)-len(part.lstrip()),part.strip()))
        end=m.end()
    return groups

def automatic_names(text):
    reject={'Last','She','He','They','I','We','It','The','A','An','There','In','On','From','With',
            'After','Yesterday','Before','Today','Later','Several','No','Two','Nobody','Correction',
            'September','April','March','Friday','Thursday','Tuesday','Sunday','Monday','Saturday',
            'Wednesday','Save','Sydney','Perth','Darwin','Hobart'}
    names=dict.fromkeys(w for w in re.findall(r'[^\W\d_]+',text) if w[0].isupper() and w not in reject)
    return {name:'P'+str(i) for i,name in enumerate(list(names)[:12])} or DEFAULT.copy()

def requests(p,mode):
    t=p['text']
    if mode=='whole':return [(0,t)]
    if mode=='gold_sentences':return [(s['span'][0],s['text']) for s in p['sentences']]
    return segments(t)

def run(split,limit=None):
    if not (PRIOR/'referent/writer.py').is_file():
        raise FileNotFoundError('Please provide the 1.21 folder alongside 2.0 for this baseline.')
    sys.path.insert(0,str(PRIOR))
    from referent.writer import Writer121,reviewed121
    from writer112 import message,WHY
    from referent.freeze import verify
    torch.set_num_threads(2)
    verify()
    writer=Writer121()
    manifests=read(DATA/'manifest.json')
    assert sha(DATA/(split+'.jsonl'))==manifests['splits'][split]['sha256']
    records=[(w['panel'],p) for w in stream(split,limit) for p in w['passages']]
    jobs={};parts={}
    for panel,p in records:
        for mode in MODES:
            reg=automatic_names(p['text']) if mode=='auto_register' else DEFAULT
            row=[]
            chunks=requests(p,mode)
            for j in range(0,len(chunks),12):
                batch=chunks[j:j+12]
                turns=tuple(t for offset,t in batch)
                key=turns,tuple(reg.items())
                jobs.setdefault(key,None)
                row.append((key,batch))
            parts[p['id'],mode]=row
    queue=[]
    for key in jobs:
        try:
            for t in key[0]:message(t)
        except ValueError as ex:
            if str(ex)!=WHY['bounds']:raise
            jobs[key]=dict(bounds=True,claims=[])
        else:queue.append(key)
    # Preserve the unmodified writer's bounds, including the single-line limit.
    start=time.perf_counter()
    for i in range(0,len(queue),64):
        keys=queue[i:i+64]
        inputs=[(list(turns),dict(reg),'S0',2018,[]) for turns,reg in keys]
        batch=writer.details(inputs)
        for key,d in zip(keys,batch,strict=True):
            reg=dict(key[1])
            rev={v:k for k,v in reg.items()}
            claims=[]
            for c in reviewed121(d,reg)['claims']:
                if c['status']!='REVIEW' or not c['candidate'] or c['candidate'][0]!='WRITE':continue
                _,_,person,rel,val=c['candidate']
                ti=c['turn']
                names=(rev.get(person,person),FIELD.get(rel,rel),rev.get(val,val))
                claims.append((ti,names,c['spans']))
            jobs[key]=dict(bounds=False,claims=claims)
        if i%512==0:print('1.21 drafts',i+len(keys),'of',len(queue),flush=True)
    elapsed=time.perf_counter()-start
    stats=defaultdict(lambda:defaultdict(Counter))
    traces=[]
    for panel,p in records:
        gold={(f['subjectName'],f['relation'],f['value']) for f in p['facts'] if f['status']=='asserted'}
        score={'id':p['id'],'panel':panel,'modes':{}}
        for mode in MODES:
            predictions=[];bounds=0
            for key,chunks in parts[p['id'],mode]:
                d=jobs[key]
                bounds+=int(d['bounds'])
                for ti,triple,spans in d['claims']:
                    start,text=chunks[ti]
                    lo=sum(len(t)+1 for _,t in chunks[:ti])
                    aligned={k:[start+v[0]-lo,start+v[1]-lo] if v else None for k,v in spans.items()}
                    predictions.append(dict(fact=triple,spans=aligned))
            found={v['fact'] for v in predictions}
            intersection=len(found&gold)
            vals=dict(passages=1,exact=int(found==gold),bounded=int(bool(bounds)),
                      gold=len(gold),predicted=len(found),matched=intersection,
                      missed=len(gold-found),added=len(found-gold),any_match=int(bool(intersection)))
            for name in [panel,'all']:stats[name][mode].update(vals)
            score['modes'][mode]=dict(predictions=predictions,bounds=bounds,exact=bool(vals['exact']))
        traces.append(score)
    tables={}
    for panel,rows in stats.items():
        tables[panel]={}
        for mode,c in rows.items():
            tables[panel][mode]=dict(c,passage_accuracy=c['exact']/c['passages'],
                 relation_f1=2*c['matched']/max(1,c['gold']+c['predicted']))
    return dict(version='1.21',split=split,limit=limit,data_sha=manifests['splits'][split]['sha256'],
                baseline_sha=sha(PRIOR/'referent/locked.json'),scored='asserted surface triples from REVIEW candidates',
                modes=list(MODES),summary=tables,unique_drafts=len(jobs),model_drafts=len(queue),
                seconds=round(elapsed,3),traces=traces)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--split',choices=['dev','test'],default='dev')
    p.add_argument('--limit',type=int)
    p.add_argument('--output',type=Path)
    a=p.parse_args()
    name='legacy' if a.split=='test' else 'legacy-dev'
    if a.limit:name+="-sample"
    results=run(a.split,a.limit)
    write(a.output or RUN/(name+'.json'),results)
    print(results['summary']['all'])
