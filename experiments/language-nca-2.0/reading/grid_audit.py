"""One-hop ablation of the actual trained cells. CPU only. Never uses labels to rank facts."""
import argparse,json,hashlib,random,gzip,subprocess,time,platform
from pathlib import Path
from collections import Counter,defaultdict
import numpy as np
import torch
from .schema import ROOT,RUN,DATA,read,write,sha,features,row_key,stream
from .model import Reader
from .train import load_pt

TICKS=(0,1,2,4,8)
BATCH=64
MODES=('intact','without_support','without_other','shuffled')
BRIDGE=r"""
const r=require('./viewer/reader.js'), fs=require('node:fs');
const inputs=JSON.parse(fs.readFileSync(0,'utf8'));
const start=process.hrtime.bigint();
for(const x of inputs){
 const doc=r.read(x.text);
 const result={facts:doc.facts.map(f=>({id:f.id,relation:f.relation,subjectName:f.subjectName,
    value:f.value,status:f.status,span:f.source.span,source:f.source.sentence,
    subjectSpan:f.subjectSpan,objectSpan:f.objectSpan})),
    bytes:Buffer.byteLength(JSON.stringify(doc)),turns:[]};
 for(const [i,q] of x.questions.entries()){
   const p=r.plan(doc,{},q);
   if(!p.subjectId||p.reason!=='ready'||p.path.length!==1||p.inverse||p.referenceSource!=='explicit')continue;
   const row={i,subject:p.subject,relation:p.relation};
   for(const reader of ['plain','graph']){
     const t=process.hrtime.bigint();
     const a=r.resolve(doc,p,{reader});
     row[reader]={action:a.action,value:a.value,evidence:a.evidence};
     row[reader+'Ns']=Number(process.hrtime.bigint()-t);
   }
   result.turns.push(row);
 }
 process.stdout.write(JSON.stringify(result)+'\n');
}
"""
def tag(f):
    return (f['subjectName'],f['relation'],str(f['value']),f['status'],
            tuple(f.get('span') or f['source']['span']),tuple(f['subjectSpan']),tuple(f['objectSpan']))

def extract(split,limit):
    # Input to the common JS engine is only raw text and standalone questions.
    ps=[(w['panel'],p) for w in stream(split) for p in w['passages']]
    payload=[dict(text=p['text'],questions=[t['question'] for t in p['turns']]) for _,p in ps]
    tick=time.perf_counter()
    raw=subprocess.run(['node','-e',BRIDGE],input=json.dumps(payload).encode(),stdout=subprocess.PIPE,cwd=ROOT,check=True)
    bridge_seconds=time.perf_counter()-tick
    rng=random.Random(2001)
    panels=defaultdict(list)
    by_doc={}
    meta=Counter()
    for line,(panel,p) in zip(raw.stdout.splitlines(),ps,strict=True):
        doc=json.loads(line)
        fs=doc['facts'][:256]
        meta['passages']+=1
        meta['documentBytes']+=doc['bytes']
        meta['facts']+=len(fs)
        meta['overflow']+=max(0,len(doc['facts'])-256)
        meta['duplicateFacts']+=len(fs)-len(set(map(tag,fs)))
        enc=[tuple(features(f['subjectName'],f['relation'],f['value'],f['status'])) for f in fs]
        meta['duplicateEncodings']+=len(enc)-len(set(enc))
        names={f['subjectName'] for f in fs}
        meta['subjectHashCollisions']+=len(names)-len(set(map(row_key,names)))
        meta['explicit']+=len(doc['turns'])
        slots=rng.sample(range(256),len(fs))
        by_doc[p['id']]=(fs,enc,slots)
        for j in doc['turns']:
            # No action, expected path, reference labels or expected facts are used in selection.
            if len(j['graph']['evidence'])>1:continue
            panels[panel].append((j,p))
    cases=[]
    for panel,examples in sorted(panels.items()):
        rng.shuffle(examples)
        for j,p in examples[:limit or None]:
            fs,enc,slots=by_doc[p['id']]
            subject=j['subject'];rel=j['relation']
            # Mask conditions use the predicted, typed index and preserve original order.
            hits=[i for i,f in enumerate(fs) if accepts(f,subject,rel)]
            remove=hits[0] if len(hits)==1 and j['graph']['action']=='ANSWER' else None
            distractor=next((i for i in range(len(fs)) if i not in hits),None)
            query=features(subject,rel,'','asserted')
            t=p['turns'][j['i']]
            gold=[tag(f) for f in p['facts'] if f['id'] in t['evidence']]
            ids=[i for i,f in enumerate(fs) if tag(f) in gold]
            cases.append(dict(panel=panel,pid=p['id'],tid=t['id'],facts=fs,enc=enc,slots=slots,query=query,
                hits=hits,remove=remove,other=distractor,baseline=j,target=t['action'],value=t['value'],ids=ids))
            meta['unavailableSupport']+=int(t['action']=='ANSWER' and not ids)
    return cases,dict(meta,extractionSeconds=bridge_seconds,eligibleByPanel={k:len(v) for k,v in panels.items()})

def accepts(f,subject,rel):
    return (f['subjectName']==subject and f['relation']==rel and
            (f['status']=='asserted' or rel=='possible_move' and f['status']=='possible'))

def pack(rows,mode):
    b=len(rows)
    x=np.zeros((b,256,64),dtype=np.float32)
    q=np.zeros((b,64),dtype=np.float32)
    mask=np.zeros((b,256),dtype=np.bool_)
    inv=np.full((b,256),-1,dtype=np.int32)
    for i,r in enumerate(rows):
        q[i,r['query']]=1.
        n=len(r['facts'])
        if not n:continue
        slots=np.asarray(r['slots'] if mode=='shuffled' else range(n))
        inv[i,slots]=np.arange(n)
        x[i,slots[:,None],np.asarray(r['enc'])]=1.
        mask[i,slots]=True
        remove=r['remove'] if mode=='without_support' else r['other'] if mode=='without_other' else None
        if remove is not None:
            mask[i,slots[remove]]=False
            x[i,slots[remove]]=0.
    return torch.from_numpy(x),torch.from_numpy(q),torch.from_numpy(mask),inv

def baseline(cases):
    results={}
    for mode in ('plain','graph'):
        c=Counter();times=[]
        for r in cases:
            p=r['baseline'][mode]
            times.append(r['baseline'][mode+'Ns']*1e-6)
            ok=p['action']==r['target'] and p['value']==r['value']
            if r['target']=='ANSWER':
                ok=ok and len(p['evidence'])==1 and any(r['facts'][i]['id'] in p['evidence'] for i in r['ids'])
            c.update(n=1,exact=int(ok),answered=int(p['action']=='ANSWER'),falseAssertions=int(not ok and p['action']=='ANSWER'))
        results[mode]=dict(c,medianMs=float(np.median(times)),p95Ms=float(np.percentile(times,95)))
    return results

def assess(c,r,selected,mode):
    # The grid has already committed to one cell. No rescan, alternate answer
    # or gold label can rescue a rejected readout.
    good=selected>=0 and accepts(r['facts'][selected],r['baseline']['subject'],r['baseline']['relation'])
    intervention=mode=='without_support'
    expected='UNKNOWN' if intervention else r['target']
    supported=good and expected=='ANSWER' and selected in r['ids']
    ok=supported or (not good and expected=='UNKNOWN')
    c.update(n=1,rawTop1=int(selected in r['ids'] and not intervention),answerable=int(expected=='ANSWER'),
             exact=int(ok),answered=int(good),falseAssertions=int(good and not supported),abstain=int(not good))
    return 'ANSWER' if good else 'UNKNOWN'

def summarise(cells,cases):
    tally=defaultdict(lambda:defaultdict(Counter))
    traces=[]
    active={m:[r for r in cases if (m!='without_support' or r['remove'] is not None)
               and (m!='without_other' or (r['other'] is not None and r['remove'] is not None))] for m in MODES}
    times={}
    for mode in MODES:
        rows=active[mode]
        batchMs=defaultdict(list)
        for off in range(0,len(rows),BATCH):
            batch=rows[off:off+BATCH]
            x,q,mask,inv=pack(batch,mode)
            record=[dict(tid=r['tid'],mode=mode,grid=[],hybrid=[],slots=r['slots'] if mode=='shuffled' else None,
                         graphCandidates=r['hits']) for r in batch]
            for ticks in TICKS:
                start=time.perf_counter_ns()
                logits=cells(x,q,mask,ticks)
                selected=logits.argmax(1).numpy()
                ms=(time.perf_counter_ns()-start)*1e-6/len(batch)
                batchMs[ticks].append(ms)
                cell=logits.numpy()
                for i,(r,slot) in enumerate(zip(batch,selected)):
                    pos=int(inv[i,slot]) if mask[i,slot] else -1
                    label=assess(tally[mode][str(ticks)],r,pos,mode)
                    record[i]['grid'].append([pos,label])
                    # Explicit hybrid. Only the typed graph candidates are re-ranked.
                    allowed=[k for k in r['hits'] if not(mode=='without_support' and k==r['remove'])]
                    def at(k):return r['slots'][k] if mode=='shuffled' else k
                    choice=max(allowed,key=lambda k:cell[i,at(k)],default=-1)
                    hybrid=assess(tally['hybrid_'+mode][str(ticks)],r,choice,mode)
                    record[i]['hybrid'].append([choice,hybrid])
            traces.extend(record)
        times[mode]={k:dict(medianBatchMsPerQuery=float(np.median(v)),p95BatchMsPerQuery=float(np.percentile(v,95)))
                     for k,v in batchMs.items()}
    return tally,traces,times

@torch.inference_mode()
def run(split='dev',size='5m',seed=11,limit=512):
    torch.set_num_threads(2)
    assert split in ('dev','test') and limit>=0
    base=RUN/'main'/f'{size}-{seed}'
    weights=base/'final.pt'
    assert read(base/'done.json')['sha']==sha(weights)
    model=Reader(size);model.load_state_dict(load_pt(weights));model.eval()
    cases,meta=extract(split,limit)
    if not cases:raise ValueError('No explicit one-step questions were parsed.')
    x,q,mask,_=pack(cases[:BATCH],'intact')
    for _ in range(3):model.cells(x,q,mask,2)
    start=time.perf_counter()
    counts,traces,timing=summarise(model.cells,cases)
    seconds=time.perf_counter()-start
    records=[dict(turn=r['tid'],document=r['pid'],panel=r['panel'],target=r['target'],acceptedIds=r['ids'],
                  facts=[f['id'] for f in r['facts']],removedSupport=r['remove'],removedOther=r['other']) for r in cases]
    out=ROOT/'results';out.mkdir(parents=True,exist_ok=True)
    trace=out/f'grid-{split}.json.gz'
    trace.write_bytes(gzip.compress(json.dumps(dict(records=records,traces=traces),separators=(',',':')).encode(),mtime=0))
    result=dict(schema='grid-2.0',size=size,seed=seed,split=split,perPanelLimit=limit,selected=len(cases),
                ticks=TICKS,counts=counts,timing=timing,gridSeconds=seconds,diagnostics=meta,baselines=baseline(cases),
                tensorBytesPerQuery=dict(rows=256*64*4,query=64*4,mask=256,readout=256*4),
                cellularParameters=sum(p.numel() for p in model.cells.parameters()),
                weightSha256=sha(weights),sourceSha256=sha(DATA/(split+'.jsonl')),
                readerSha256=sha(ROOT/'viewer/reader.js'),traceSha256=sha(trace),script=sha(Path(__file__)),
                device='CPU',threads=torch.get_num_threads(),platform=platform.platform(),torch=str(torch.__version__),
                note='Top-1 before validation, exact action after a single typed check. Graph and plain latency measured per query. Grid latency excludes packing and result validation and divides batch time by batch length.')
    for k in TICKS:
        t=counts['without_support'][str(k)]
        assert t['n']==t['abstain']
    write(out/f'grid-{split}.json',result)
    return result

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--split',choices=('dev','test'),default='dev')
    p.add_argument('--size',default='5m')
    p.add_argument('--seed',type=int,default=11)
    p.add_argument('--per-panel',type=int,default=512,help='0 evaluates every eligible input.')
    a=p.parse_args()
    r=run(a.split,a.size,a.seed,a.per_panel)
    print(r['selected'],'queries',r['gridSeconds'],'seconds',r['baselines'])
    for mode,c in r['counts'].items():print(mode,[v['exact'] for v in c.values()],next(iter(c.values()))['n'])
