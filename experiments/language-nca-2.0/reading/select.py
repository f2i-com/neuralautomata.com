"""Fixed development qualification, matched by family and seed."""
from .evaluate import *
from collections import Counter
import numpy as np
SKILLS=['extraction','context','semantic','reasoning','response']
READERS=['passage','plain','graph','grid','hybrid']
METRICS=SKILLS+['mean','dialogue']+READERS
def divide(a,b):return a/b if b else None
def reduce_score(scores):
    return {k:float(np.mean([r[k] for r in scores])) for k in METRICS}
def combine(records):
    panels=sorted({r['panel'] for r in records})
    assert len(panels)==4
    groups={p:[r for r in records if r['panel']==p] for p in panels}
    assert {len(g) for g in groups.values()}=={len(records)//4}
    return {p:reduce_score(g) for p,g in groups.items()}
def aggregates(counts):
    den=counts['answered']+counts['falseAnswers']-(counts['answered']-(counts['correctHop1']+counts['correctHop2']+counts['correctHop3']))
    asserted=counts['quoteAvailable']
    assert den==asserted
    return dict(support=divide(asserted-counts['falseAnswers'],asserted),
                false_assertions=divide(counts['falseAnswers'],asserted),
                abstentions=divide(counts['correctAbstention'],counts['abstainExpected']),
                coverage=divide(counts['answered'],counts['answerable']),
                successful_coverage=divide(asserted-counts['falseAnswers'],counts['answerable']),
                **{k+'_f1':divide(2*counts[k+'Matched'],counts[k+'Predicted']+counts[k+'Gold']) for k in ['relation','evidence','mention']})
def stats(size,split,folders=None,strict=False):
    seeds=[];worlds=[];counts=Counter()
    for f in folders or [f for _,_,f in jobs([size],SEEDS)]:
        r=read(f/(split+('-strict.json' if strict else '.json')))
        assert read(f/(split+'-hash.json'))==dict(files=files(),model=sha(f/'final.pt'))
        assert len(r['worlds'])==len({w['family'] for w in r['worlds']})==1000
        g=r['readers']['graph']
        counts.update(g);worlds+=r['worlds']
        seeds.append(dict(seed=int(f.name.split('-')[1]),**reduce_score(r['worlds']),**aggregates(g),errors=r['firstErrors']))
    panels=combine(worlds);m=reduce_score(list(panels.values()))
    return dict(size=size,n=len(seeds),**m,readers={k:m[k] for k in READERS},seeds=seeds,panels=panels,counts=counts,
                seed_sd=float(np.std([r['mean'] for r in seeds],ddof=1)) if len(seeds)>1 else None,**aggregates(counts))
def lock():
    path=RUN/'selection.json'
    if path.exists():
        assert files()==read(path)['files'];print('Already locked',read(path)['selection']);return
    safety=['viewer/reader.test.cjs','xdb/permission.cjs','xdb/test.cjs']
    subprocess.run(['node','--test',*safety],cwd=ROOT,check=True)
    assert not list((RUN/'main').glob('*/test.json'))
    for s in ['train','dev','test']:assert read(DATA/'manifest.json')['splits'][s]['sha256']==sha(DATA/(s+'.jsonl'))
    rows=[stats(s,'dev') for s in SIZE]
    ok=[r for r in rows if (r['support'] or 0)>=.95 and (r['coverage'] or 0)>=.8]
    best=max(ok,key=lambda r:r['mean']) if ok else None
    choice=next((r['size'] for r in ok if r['mean']>=best['mean']-.02 and all(r[k]>=best[k]-.05 for k in SKILLS)),None)
    folders=[f for _,_,f in jobs(SIZE,SEEDS)]+[RUN/'control/10m-11']
    def checksums(filename):return {f.relative_to(RUN).as_posix():sha(f/filename) for f in folders}
    write(path,dict(selection=choice,qualified=[s['size'] for s in ok],seed=11,
        created=datetime.now(timezone.utc).isoformat(),files=files(),models=checksums('final.pt'),dev=checksums('dev.json'),
        safety={k:sha(ROOT/k) for k in safety+['viewer/saved.js','viewer/worker.js']},unauthorised_writes=0,
        rows=rows,policy='Support and answerable coverage pooled across seeds. Means equally weight families, then panels. INT8 seed 11 is the offline replay. Primary endpoint is FP32 graph.'))
    for r in rows:print(r['size'],r['mean'],r['support'],r['coverage'])
    print('Locked',choice)
if __name__=='__main__':lock()
