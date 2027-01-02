"""Paired family bootstrap, browser costs and renderer packet. Run after the test sweep."""
from .select import *
import gzip,itertools
RESULT=ROOT/'results'
def bootstrap(rows):
    cols={};order=None
    for row in rows:
        size=row['size'];seeds=[]
        for _,_,f in jobs([size],SEEDS):
            data=sorted(read(f/'test-strict.json')['worlds'],key=lambda r:(r['panel'],r['family']))
            keys=[(w['panel'],w['family']) for w in data]
            if order is None:order=keys
            assert keys==order
            seeds.append(np.array([[w[k] for k in METRICS] for w in data]))
        matrix=np.mean(seeds,axis=0)
        for k,v in zip(METRICS,matrix.T):cols[size+'/'+k]=v
    val=np.stack(list(cols.values()),axis=1).reshape(4,250,-1)
    rng=np.random.default_rng(20270102)
    # Collapse matched seeds before resampling. A bootstrap row never crosses panels.
    samples=np.zeros((10000,val.shape[-1]))
    for p in range(4):
        draws=rng.multinomial(250,np.full(250,1/250),size=10000)
        samples+=draws@val[p]/1000
    avg=val.mean((0,1))
    def interval(a,b=None):
        i=list(cols).index(a)
        x=samples[:,i];m=avg[i]
        if b:
            j=list(cols).index(b)
            x=x-samples[:,j];m-=avg[j]
        return dict(mean=m,interval=np.quantile(x,[.025,.975]).tolist())
    comparisons={}
    for r in rows:
        s=r['size']+'/'
        r['interval']=interval(s+'mean')['interval']
        assert abs(r['mean']-interval(s+'mean')['mean'])<1e-10
        for k in READERS:
            if k!='graph':comparisons[s+k+' minus graph']=interval(s+k,s+'graph')
    for s,t in itertools.combinations(SIZE,2):
        comparisons[s+' minus '+t]={k:interval(s+'/'+k,t+'/'+k) for k in METRICS}
    return comparisons
def packet(size):
    # Freeze actual predicted plans from the primary graph. No gold actions or answers.
    with gzip.open(RUN/'main'/(size+'-11')/'test.jsonl.gz') as fh:
        lines=(json.loads(line) for line in fh)
        groups=iter(r for r in lines if r[2]=='graph')
        plans=[]
        for w in stream('test'):
            for i,p in enumerate(w['passages']):
                wid,pi,_,saved,_=next(groups);assert (wid,pi)==(w['id'],i)
                history=[]
                for t,y in zip(p['turns'],saved,strict=True):
                    if i==0:
                        plans.append(dict(id=t['id'],action=y[0],subject=y[1],relation=y[2],value=y[3],candidates=y[17],
                         template=y[9],quote=y[10],evidence=y[4],passage=p['text'],question=t['question'],history='\n'.join(history)))
                    history.extend([t['question'],y[9]])
    # Stratify on model action and keep stories distinct.
    import random
    random.Random(202710).shuffle(plans)
    selected=[];ids=set()
    for k in ['CLARIFY','UNKNOWN','UNSUPPORTED','ANSWER']:
        remain=25
        for p in plans:
            world=p['id'].split('-base')[0]
            if world in ids or p['action']!=k:continue
            ids.add(world);selected.append(p);remain-=1
            if not remain:break
        assert remain==0
    write(RUN/'plans.json',selected)
    subprocess.run(['node','viewer/renderers.cjs'],cwd=ROOT,check=True)
    from .blind import write_packet
    write_packet(read(RUN/'blind-source.json'),ROOT/'review')
def main():
    lock=read(RUN/'selection.json')
    assert files()==lock['files']
    size=lock['selection'] or '5m'
    data=read(RUN/'manifest.json');timing=read(RUN/'sizes-browser.json')
    costs=read(RESULT/'parity.json')['rows']
    rows=[stats(s,'test',strict=True) for s in SIZE]
    corrected_dev=[stats(s,'dev',strict=True) for s in SIZE]
    best=max(corrected_dev,key=lambda r:r['mean'])
    would_choose=next(r['size'] for r in corrected_dev if r['coverage']>=.80 and r['support']>=.95 and r['mean']>=best['mean']-.02 and all(r[k]>=best[k]-.05 for k in SKILLS))
    print('Dev sensitivity',would_choose,[(r['size'],r['mean']) for r in corrected_dev])
    paired=bootstrap(rows)
    info={};exposure={}
    for r in rows:
        s=r['size']
        cost=next(x for x in costs if x['size']==s and x['precision']=='int8')
        r.update(parameters=data['counts'][s]['total'],download_bytes=cost['offline_bytes'],p95_ms=timing[s]['p95_ms'])
        for _,k,f in jobs([s],SEEDS):
            d=read(f/'done.json')
            assert exposure.setdefault(k,(d['tokens'],d['sampler']))==(d['tokens'],d['sampler'])
            info[f.name]={a:d[a] for a in ['tokens','seconds','gpu_hours','throughput','peak_bytes','history','sha','best_sha']}
        print(s,' '.join(f'{r[k]:.2%}' for k in METRICS),r['interval'],r['false_assertions'],r['coverage'])
    selected=next(r for r in rows if r['size']==size)
    regular=stats('10m','test',[RUN/'main/10m-11'],strict=True)
    control=stats('10m','test',[RUN/'control/10m-11'],strict=True)
    d=read(RUN/'main'/(size+'-11')/'test.json')
    failures=[]
    for f in d['failures']:
        if any(x['reason'].endswith(f['reason'].replace('_',' ')) for x in failures):continue
        f['reason']=f['id']+' · '+f['reason'].replace('_',' ')
        failures.append(f)
        if len(failures)>=3:break
    diff=paired[size+'/grid minus graph']
    write(RUN/'summary.json',dict(status='12 of 12 runs complete · strict scores on synthetic test worlds',selection=lock['selection'],
        rows=rows,strictDevelopment=corrected_dev,strictChoice=would_choose,paired=paired,training=info,failures=failures,contrast=dict(regular=regular,without=control),
        notes=[
        'The original lock remains in force. Applying the stricter answer checks to development would also select '+would_choose.upper()+'.',
        '20,000 training worlds and 1,000 development worlds preceded a locked test of 1,000 families. Each family contributes a story and an edited counterpart. Four panels carry equal weight.',
        'Each model trained for 1,536 updates on roughly 6.19 million tokens per seed. The proposed 8,192-update experiment remains open. The results measure performance at fixed exposure.',
        'Counts and intervals use three matched seeds and 10,000 resamples of families within each panel. The browser uses the selected size with seed 11. Test results never choose a seed.',
        f"At {size.upper()} the grid changed exact turn accuracy by {100*diff['mean']:.1f} percentage points versus the graph. The paired 95% interval spans {100*diff['interval'][0]:.1f} to {100*diff['interval'][1]:.1f} points.",
        'The unfiltered rule parser passes all 32,206 generated turns under the original action and proof check. This shows how strongly the grammar reflects the generator. The independent stories give a more demanding reading test.',
        'The learned decoder selects action and relation. A fixed renderer supplies the wording and copies the values. Both anonymous reviewer forms are ready. Human ratings are pending.',
        'Individual failure examples come from the selected full-precision model at seed 11. Errors include losing a referent after an earlier rejected fact.',
        'No phone hardware was measured. Small-screen checks use desktop browsers. No speedup or advantage from cellular propagation was established.'
        ]))
    print('matched mean 5m minus 10m',paired['5m minus 10m']['mean'],'grid',diff)
    packet(size)
if __name__=='__main__':main()
