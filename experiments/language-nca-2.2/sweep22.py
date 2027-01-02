"""Verify the earlier capacity experiments and replay their exports in the 2.2 CPU runtime."""
from __future__ import annotations
import argparse, hashlib, json, math, os, statistics, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OLD = ROOT.parent / 'language-nca-2.0'
PREV = ROOT.parent / 'language-nca-2.1'
RUN = OLD / 'runs'
CACHE = ROOT / 'runs/capacity'
ARCHIVE = ROOT / 'results/capacity.json'
REPLAY = ROOT / 'results/capacity-replay.json'
SIZES = ('5m','10m','25m','50m')
BITS = ('fp32','int8','int4')
SEEDS = (11,23,47)
SKILLS = ('extraction','context','semantic','reasoning','response')

def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()

def read(path):
    return json.loads(path.read_bytes())

def save(path,value):
    path.parent.mkdir(parents=True,exist_ok=True)
    tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(value,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf8',newline='\n')
    tmp.replace(path)

def check(path,digest):
    assert sha(path)==digest,path

def subset(row,keys):
    return {key:row[key] for key in keys}

def close(a,b):
    if isinstance(a,dict):
        assert set(a)==set(b),(list(a),list(b))
        for k in a:close(a[k],b[k])
    elif isinstance(a,(list,tuple)):
        for x,y in zip(a,b,strict=True):close(x,y)
    elif isinstance(a,float):
        assert math.isclose(a,b,abs_tol=1e-11,rel_tol=1e-11),(a,b)
    else:
        assert a==b,(a,b)

def archive():
    """Read-only verification, including individual endpoint weights and paired family intervals."""
    sys.dont_write_bytecode=True
    sys.path.insert(0,str(OLD))
    from reading.summarize import bootstrap, stats
    from reading.train import indices
    if Path(sys.modules['reading.summarize'].__file__).resolve()!=OLD/'reading/summarize.py':
        raise RuntimeError('Wrong historical evaluator')
    inputs={}
    def load(name,root=OLD):
        p=root/'results'/(name+'.json')
        inputs[p.relative_to(ROOT.parent).as_posix()]=sha(p)
        return read(p)

    manifest,lock,score,strict=map(load,['manifest','selection','summary','strict'])
    splits,smoke,pilot,parity=map(load,['splits','smoke','pilot','parity'])
    assert read(RUN/'manifest.json')==manifest and read(RUN/'selection.json')==lock
    assert tuple(manifest['sizes'])==SIZES and tuple(manifest['seeds'])==SEEDS
    assert smoke['resume_exact'] and smoke['export_exact']
    assert lock['selection']==score['strictChoice']==score['selection']=='5m'
    assert lock['seed']==11 and lock['unauthorised_writes']==0
    assert splits==read(RUN/'data/manifest.json')
    for name,digest in splits['sources'].items():
        check(OLD/('configs/study.yaml' if name=='config' else 'reading/'+name),digest)
    for key,v in splits['splits'].items():
        check(RUN/'data'/(key+'.jsonl'),v['sha256'])
    assert [splits['splits'][k]['worlds'] for k in ('train','dev','test')]==[20000,1000,1000]
    for mapping in (manifest['source'],lock['files'],lock['safety']):
        for k,v in mapping.items():
            check(OLD/('viewer/worker.frozen.js' if k=='viewer/worker.js' else k),v)
    for p in ('reading/select.py','reading/summarize.py','viewer/rescore.cjs','reading/verify.py'):
        inputs['language-nca-2.0/'+p]=sha(OLD/p)
    assert pilot==read(RUN/'pilot/10m-11/done.json')
    assert pilot['steps']==256 and pilot['sha']==manifest['pilot']
    check(RUN/'pilot/10m-11/final.pt',manifest['pilot'])
    assert manifest['steps']==1536 and manifest['batch']==88 and manifest['precision']=='fp32'
    sampler={}
    for seed in SEEDS:
        stream=indices(20000,seed,8192,88).numpy()
        sampler[seed]={t:hashlib.sha256(stream[:t].tobytes()).hexdigest() for t in [256,1536,8192]}
    assert sampler[11][256]==pilot['sampler']
    assert len(lock['models'])==13 and len(score['training'])==12
    runs={}
    for key,checkpoint in lock['models'].items():
        folder=RUN/key
        size,seed=folder.name.split('-')
        seed=int(seed)
        d=read(folder/'done.json')
        assert d['seed']==seed and d['steps']==1536 and d['batch']==88
        assert d['inputs']==manifest['source'] and d['sampler']==sampler[seed][1536]
        c=d['counts']
        assert c==manifest['counts'][size] and sum(c['modules'].values())==c['total']==c['trainable']
        assert abs(c['total']/(1e6*int(size[:-1]))-1)<=.02
        assert d['sha']==checkpoint
        check(folder/'final.pt',checkpoint)
        check(folder/'best.pt',d['best_sha'])
        check(folder/'dev.json',lock['dev'][key])
        if key.startswith('main/'):
            for k,v in score['training'][folder.name].items(): assert d[k]==v,k
        fingerprints={}
        for split in ('dev','test'):
            assert read(folder/(split+'-hash.json'))=={'model':checkpoint,'files':lock['files']}
            check(folder/(split+'.jsonl.gz'),strict[split][key]['trace'])
            fingerprints[split]=dict(trace=strict[split][key]['trace'],strict=sha(folder/(split+'-strict.json')))
        runs[key]={**subset(d,['seed','steps','batch','precision','contrast','sampler','torch','device',
                               'tokens','seconds','gpu_hours','peak_bytes','throughput','sha','best_sha']),
                   'scores':fingerprints}
    for seed in SEEDS:
        assert len({runs[f'main/{size}-{seed}']['tokens'] for size in SIZES})==1
    assert not runs['control/10m-11']['contrast']

    # Recompute the five skill means from the per-family scores. Use exactly the archived
    # pairing order and seed for 10,000 resamples, averaging the matched training seeds first.
    rows=[stats(size,'test',strict=True) for size in SIZES]
    close(bootstrap(rows),score['paired'])
    close([stats(size,'dev',strict=True) for size in SIZES],score['strictDevelopment'])
    for row,stored in zip(rows,score['rows'],strict=True):
        close(row,subset(stored,row))
        assert row['counts']['turns']==3*32206
        for seed in row['seeds']:
            t=strict['test'][f"main/{row['size']}-{seed['seed']}"]
            close(subset(seed,SKILLS),subset(t,SKILLS))
    for label,scope in [('regular','main'),('without','control')]:
        close(stats('10m','test',[RUN/scope/'10m-11'],strict=True),score['contrast'][label])

    browser=load('sizes-browser')
    assert len(parity['rows'])==12
    for b in parity['rows']:
        size,prec=b['size'],b['precision']
        path=RUN/'main'/f'{size}-11'
        check(path/(prec+'.bin'),b['sha256'])
        assert read(path/'exports.json')[prec]['sha']==b['sha256']
        assert b['turns']==50 and not b['numeric_vs_matching_weights']['outside_tolerance']
        if prec=='int8':
            row=next(x for x in score['rows'] if x['size']==size)
            timing=browser[size]
            assert timing['sha256']==b['sha256'] and row['download_bytes']==b['offline_bytes']
            assert timing['p95_ms']==row['p95_ms'] and timing['warmup']==10 and timing['n']==100
    offline={}
    for engine in ('chromium','firefox','webkit'):
        b=load('browser-'+engine)
        check(OLD/'viewer/Language NCA 2.0.html',b['standalone_sha256'])
        assert b['transfer_bytes']==0 and b['n']==100 and b['warmup']==10
        offline[engine]=b
    rules,grid,legacy=map(load,['rules-test','grid-test','legacy'])
    check(OLD/'results/rules-test.jsonl.gz',rules['trace']['sha256'])
    check(OLD/'results/grid-test.json.gz',grid['traceSha256'])
    assert grid['weightSha256']==lock['models']['main/5m-11']
    assert grid['ticks']==[0,1,2,4,8]
    for row in grid['counts']['without_support'].values(): assert row['abstain']==row['n']

    longer=load('scaling',PREV)
    assert not longer['pending']
    check(PREV/'independent/panel.json',longer['sourceSha256'])
    for k,v in longer['files'].items():
        check(PREV/k if k=='scaling.cjs' else OLD/'viewer'/k,v)
    extended={}
    for size in SIZES:
        details=load('duration-'+size,PREV)
        assert details['short']==read(RUN/f'main/{size}-11/done.json')
        d=details['long']
        assert d['inputs']==manifest['source'] and d['sampler']==sampler[11][8192]
        assert d['steps']==8192 and d['batch']==88 and d['seed']==11
        assert d['counts']==manifest['counts'][size] and d['history'][2]['tokens']==details['short']['tokens']
        check(PREV/'runs/long'/f'{size}-11/final.pt',d['sha'])
        counts={}
        for duration,key in [('short','short'),('extended','long')]:
            k=f'{duration}-{size}-graph'
            z=longer['runs'][k]
            assert z['digest']==details[key+'_export']['sha'] and z['turns']==300
            check(PREV/z['file'],z['digest'])
            check(PREV/'results/scaling'/(k+'.jsonl.gz'),z['traceSha256'])
            counts[duration]=subset(z,['training','digest','traceSha256','exact','answered','correctAnswers','completeDialogue','turns'])
        counts['difference']=next(x for x in longer['paired'] if x['comparison']==f'extended-{size}-graph')
        extended[size]=counts
    tests=['viewer/reader.test.cjs','xdb/permission.cjs','xdb/test.cjs']
    out=subprocess.run(['node','--test','--test-reporter=tap',*tests],cwd=OLD,check=True,stdout=subprocess.PIPE).stdout.decode('utf8')
    count=int(next(line.split()[-1] for line in out.splitlines() if line.startswith('# pass ')))
    assert count>0 and '# fail 0' in out
    data=dict(schema='capacity-audit-2.2',scope='Historical 2.0 FP32 endpoint and 2.1 duration controls. No 2.2 scores here.',
              runsVerified=12,seedCount=3,sizes=SIZES,sources=inputs,manifest=manifest,selection=lock,
              pilot=pilot,smoke=smoke,splits=splits,streams=load('streams'),runs=runs,rows=score['rows'],
              strictDevelopment=score['strictDevelopment'],paired=score['paired'],contrast=score['contrast'],
              bootstrap=dict(draws=10000,seed=20270102,familiesPerPanel=250,panels=4),
              browser=browser,offline=offline,permissions=dict(files=tests,testsPassed=count),
              parity=subset(parity,['atol','rtol','rows','node','sample']),rules=subset(rules,['controls','systems','trace']),
              grid=grid,legacy=legacy['summary'],probes=load('probes'),duration=extended)
    save(ARCHIVE,data)
    print('Matched all 12 main checkpoints, dev and test traces, three seeds, 12 exports, paired intervals, four extended runs and',count,'Node tests.')

# Input to the inference process contains only the immutable checkpoint path,
# requested format, unlabelled documents and strings for the questions.
NODE = r"""
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const input=JSON.parse(fs.readFileSync(0,'utf8'));
const now=()=>performance.now(), bytes=x=>Buffer.byteLength(JSON.stringify(x));
async function run(){
 const start=now(), runtime=require('./viewer/runtime.cjs');
 const dispatch=await runtime.start({model:input.path});
 const ready=await dispatch({type:'init'});
 assert.ok(ready.model.endsWith(input.size.toUpperCase()),ready.model);
 assert.equal(ready.precision.toLowerCase(),input.precision);
 const loadMs=now()-start;
 const components=[RouteWeights,MotionWeights,MeaningWeights].map(t=>Object.values(t.weights).reduce((n,v)=>n+v.length,0));
 const ask=async question=>{
   const at=now();
   const {answer:a,state}=await dispatch({type:'ask',question,reader:'graph',mode:'decoder'});
   return {a,state,ms:now()-at};
 };
 const index=async text=>{
   const at=now();
   const {doc}=await dispatch({type:'read',text});
   return {doc,ms:now()-at};
 };
 const [seed,first]=input.stories[0];
 const init=await index(seed);
 const firstCall=await ask(first[0]);
 const sample={source:bytes(seed),document:bytes(init.doc),stateAfterFirst:bytes(firstCall.state)};
 for(let i=0;i<10;i++)await ask(first[i%first.length]);
 const latencies=[],indexMs=[],probabilities=[];
 let ref;
 for(let pass=0;pass<2;pass++){
   const turns=[];
   for(const [text,questions] of input.stories){
     const {doc,ms}=await index(text);
     indexMs.push(ms);
     for(const question of questions){
       const {a,ms}=await ask(question);
       latencies.push(ms);
       assert.equal(a.validated,a.text);
       assert.equal(typeof a.text,'string');
       assert.equal(typeof a.draft,'string');
       const spans=a.evidence.map(id=>{
         const f=doc.facts.find(x=>x.id===id);
         assert.ok(f);
         const {sentence,span}=f.source;
         assert.equal([...text].slice(...span).join(''),doc.sentences[sentence-1].text);
         return [sentence,span,f.subjectSpan,f.objectSpan];
       });
       const q=a.neural||{};
       turns.push({action:a.action,relation:a.relation,value:a.value,ids:[a.subjectId,a.answerEntity,a.evidence],
        candidates:a.candidates,spans,draft:a.draft,final:a.text,fallback:a.fallback||'',
        modelLabels:[q.relation,q.action,q.reference]});
       if(!pass)for(const p of [q.score,q.support,...(q.types||[])]){
         if(p===undefined)continue;
         assert.ok(Number.isFinite(p));
         probabilities.push(p);
       }
     }
   }
   if(pass)assert.deepStrictEqual(turns,ref);
   else ref=turns;
 }
 const os=require('node:os');
 return {ready,components,node:process.version,arch:process.arch,platform:process.platform,loadMs,
       os:os.release(),cpu:os.cpus()[0].model,threads:os.cpus().length,
       firstIndexMs:init.ms,firstMs:firstCall.ms,warmup:10,indexMs,latencies,probabilities,
       maxRSSKiB:process.resourceUsage().maxRSS,sample,outputs:ref};
}
run().then(v=>process.stdout.write(JSON.stringify(v))).catch(e=>{console.error(e);process.exitCode=1});
"""

def fixtures():
    published=read(OLD/'results/parity.json')['stories']
    assert sum(len(t) for _,_,t in published)==50
    deep=next(q for k,_,qs in published if k=='three' for q in qs if q['action']=='UNSUPPORTED')
    assert deep['question']=='Where does the person the person the person Uma trusts trusts trusts live?'
    deep.update(action='ANSWER',value='Sydney')
    prompts=[[story,[row['question'] for row in qs]] for _,story,qs in published]
    labels=[dict(id=key+'/'+str(i+1),**t) for key,_,qs in published for i,t in enumerate(qs)]
    return prompts,labels

def fingerprint():
    files=sorted(p for p in (ROOT/'viewer').glob('*') if p.suffix in {'.js','.wasm','.cjs'} and
                 p.name!='app.js' and '.test.' not in p.name)
    return {p.relative_to(ROOT).as_posix():sha(p) for p in files}

def token(obj):
    return hashlib.sha256(json.dumps(obj,sort_keys=True,ensure_ascii=False).encode()).hexdigest()

def time_summary(ms):
    assert len(ms)==100 and all(math.isfinite(x) and x>0 for x in ms)
    return dict(n=len(ms),medianMs=statistics.median(ms),p95Ms=sorted(ms)[94])

def compare(a,b,labels):
    fields=('action','relation','value','ids','candidates','spans','draft','final','fallback','modelLabels')
    wrong=[t['id'] for t,ans in zip(labels,b['outputs'],strict=True) if
           any(t[k]!=ans[k] for k in ('action','value'))]
    changes=[]
    for row,baseline,v in zip(labels,a['outputs'],b['outputs'],strict=True):
        diff={k:v.get(k) for k in fields if baseline.get(k)!=v.get(k)}
        if diff:changes.append({'id':row['id'],'changed':diff})
    delta=[abs(x-y) for x,y in zip(a['probabilities'],b['probabilities'],strict=True)]
    return dict(turns=len(labels),correct=len(labels)-len(wrong),incorrect=wrong,
                disagreements={field:sum(field in d['changed'] for d in changes) for field in fields},
                fallbacks=sum(bool(row['fallback']) for row in b['outputs']),changes=changes,
                queryProbabilities=len(delta),maxAbsDelta=max(delta) if delta else None,
                meanAbsDelta=statistics.mean(delta) if delta else None,
                outputDigest=token(b['outputs']),numericDigest=token(b['probabilities']))

def replay(resume):
    """Use an isolated dispatch process per size and precision. No training or network."""
    capacity=read(ARCHIVE)
    check(OLD/'results/parity.json',capacity['sources']['language-nca-2.0/results/parity.json'])
    node=subprocess.check_output(['node','-v'],text=True).strip()
    prompts,labels=fixtures()
    files=fingerprint()
    output=dict(archiveSha256=sha(ARCHIVE),schema='worker-parity-2.2',scope='Node dispatch, WebAssembly CPU, graph and decoder, seed 11',
                changesToLabels={'three/2':'2.2 accepts the four-step question. Expected Sydney.'},
                endpoint='action and value only',files=files,node=node,runner=sha(Path(__file__)),
                prompts=prompts,labels=labels,precisionReference='fp32',rows=[],references={})
    for size in SIZES:
        ref=None
        for precision in BITS:
            name=size+'-'+precision
            path=RUN/'main'/f'{size}-11'/(precision+'.bin')
            meta=next(r for r in capacity['parity']['rows'] if (r['size'],r['precision'])==(size,precision))
            check(path,meta['sha256'])
            signature=token([files,meta['sha256'],node,prompts,output['runner']])
            cache=CACHE/(name+'.json')
            cached=read(cache) if resume and cache.exists() else {}
            if cached.get('signature')==signature and cached.get('digest')==token(cached.get('data')):
                data=cached['data']
            else:
                request=dict(size=size,precision=precision,path=str(path),stories=prompts)
                raw=subprocess.run(['node','-e',NODE],cwd=ROOT,input=json.dumps(request).encode(),
                                  stdout=subprocess.PIPE,check=True).stdout
                data=json.loads(raw)
                assert data['node']==node and data['ready']['bytes']==meta['wasm_bytes']
                assert fingerprint()==files, 'Worker changed during the run'
                check(path,meta['sha256'])
                save(cache,dict(signature=signature,digest=token(data),data=data))
            if precision=='fp32':
                ref=data
                output['references'][size]=data['outputs']
            stats=compare(ref,data,labels)
            if precision=='fp32':baseCorrect=stats['correct']
            row=dict(size=size,precision=precision,bytes=path.stat().st_size,sha256=meta['sha256'],
                     **subset(data,['ready','arch','platform','os','cpu','threads','loadMs','firstIndexMs','firstMs','warmup',
                                    'maxRSSKiB','sample','latencies','indexMs']),
                     **time_summary(data['latencies']),**stats,
                     delta_pp=100*(stats['correct']-baseCorrect)/len(labels))
            base=capacity['manifest']['counts'][size]
            extra=dict(zip(['question','motion','semantic'],data['components'],strict=True))
            row['parameters']=dict(base=base['total'],components=extra,total=base['total']+sum(extra.values()),
                                   graphInventory=base['graph']+sum(extra.values()))
            assert abs(row['parameters']['total']/(int(size[:-1])*1e6)-1)<.02
            output['rows'].append(row)
            print(name,row['correct'],'/',len(labels),'p95',round(row['p95Ms'],2),
                  'ms, final wording changes',row['disagreements']['final'],flush=True)
    assert fingerprint()==files
    save(REPLAY,output)

def verify():
    """Validate the portable data and reconstruct per-export outputs with no legacy runs."""
    report,trial=read(ARCHIVE),read(REPLAY)
    check(ARCHIVE,trial['archiveSha256'])
    assert len(report['rows'])==4 and report['runsVerified']==12 and len(trial['rows'])==12
    assert trial['files']==fingerprint() and trial['runner']==sha(Path(__file__))
    labels=trial['labels']
    assert len(labels)==50 and len({t['id'] for t in labels})==50
    for item in report['rows']:
        assert item['n']==3 and abs(item['mean']-statistics.mean(item[k] for k in SKILLS))<1e-10
        assert item['interval'][0]<=item['mean']<=item['interval'][1]
        for k in (*SKILLS,'mean','dialogue'):
            close(item[k],statistics.mean(v[k] for v in item['seeds']))
        for seed in SEEDS:
            name=f"main/{item['size']}-{seed}"
            assert report['runs'][name]['sha']==report['selection']['models'][name]
        for bits in BITS:
            row,=[x for x in trial['rows'] if x['size']==item['size'] and x['precision']==bits]
            model,=[x for x in report['parity']['rows'] if x['size']==item['size'] and x['precision']==bits]
            assert model['sha256']==row['sha256'] and model['packed_bytes']==row['bytes']
            assert row['warmup']==10 and row['queryProbabilities']==len(labels)*18
            assert row['ready']['bytes']==model['wasm_bytes']
            assert row['ready']['precision'].lower()==bits and row['ready']['model'].endswith(item['size'].upper())
            params=row['parameters']
            assert item['parameters']==params['base']
            assert params['total']==params['base']+sum(params['components'].values())
            assert params['total']-params['graphInventory']==report['manifest']['counts'][item['size']]['modules']['cells']
            baselineRow=next(x for x in trial['rows'] if x['size']==row['size'] and x['precision']=='fp32')
            close(row['delta_pp'],100*(row['correct']-baselineRow['correct'])/len(labels))
            assert row['maxAbsDelta']>=row['meanAbsDelta']>=0
            close(time_summary(row['latencies']),subset(row,['n','medianMs','p95Ms']))
            baseline=trial['references'][item['size']]
            changes={d['id']:d['changed'] for d in row['changes']}
            outputs=[dict(x,**changes.get(t['id'],{})) for x,t in zip(baseline,labels,strict=True)]
            z=compare(dict(outputs=baseline,probabilities=[]),dict(outputs=outputs,probabilities=[]),labels)
            for k in ('changes','disagreements','turns','correct','incorrect','fallbacks','outputDigest'):
                assert z[k]==row[k],(k,item['size'],bits)
    print('Verified 12 legacy seed summaries and 12 local CPU replays including all output digests.')

def main():
    if not __debug__:raise RuntimeError('Run without Python optimization to enable verification')
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('task',choices=['archive','replay','verify','all'])
    p.add_argument('--resume',action='store_true',help='Reuse only hash-matched 2.2 timing runs')
    args=p.parse_args()
    if args.task in ('archive','all'):archive()
    if args.task in ('replay','all'):replay(args.resume)
    if args.task in ('verify','all'):verify()

if __name__=='__main__':main()
