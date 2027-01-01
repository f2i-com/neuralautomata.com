"""Post-run comparisons. The first prototype and the released experiment share the learned weights."""
import csv,json,hashlib
from collections import Counter
import numpy as np
from first.dialogue import Session as Early
from evaluate import RESULT, ROOT, prior, replay, write

def main():
    for k,digest in json.loads((ROOT/'first/frozen.json').read_text()).items():
        if k=='viewer/engine.js':continue # the JS is regenerated from the archived sources
        path=ROOT/'first'/k if (ROOT/'first'/k).exists() else ROOT/k
        assert hashlib.sha256(path.read_bytes()).hexdigest()==digest,k
    rows=list(csv.DictReader((RESULT/'questions.csv').open(encoding='utf8')))
    out={}
    early=[]
    for panel in ('panel','replication'):
        for seed in range(1,6):
            scored,_=replay(ROOT/panel/'dialogues.txt',prior.Reader(seed),Early)
            early+=scored
        series=[]
        keys=None
        values={}
        models=('base.dialogue','first.dialogue','dialogue')
        for model in models:
            subset=[x for x in rows+early if x['panel']==panel and x['model']==model]
            labels=[(str(x['seed']),x['group'],x['script'],str(x['index']),x['gold'],x['question']) for x in subset]
            assert len(set(labels))==300 and (keys is None or keys==labels)
            keys=labels
            counts=Counter('correct' if int(x['correct']) else 'missing' if x['result']=='Unknown' else
                           'rejected' if x['result']=='Rejected' else 'false conflict' if x['result']=='Conflict' else 'other incorrect' for x in subset)
            values[model]=dict(counts)
            series.append(np.array([int(x['correct']) for x in subset]).reshape(5,12,5))
        rng=np.random.default_rng(17017)
        # Sample complete dialogue blocks with replacement, keeping paired models,
        # all questions and all training seeds in the same replicate.
        reps=rng.integers(0,12,(10000,12))
        for a,b in [(1,0),(2,0),(2,1)]:
            differences=(series[a]-series[b]).mean(axis=(0,2))*100
            lo,hi=np.percentile(differences[reps].mean(1),[2.5,97.5])
            values[models[a]+' minus '+models[b]]={'difference_pp':round(differences.mean(),3),
                'bootstrap95_pp':[round(lo,3),round(hi,3)]}
        out[panel]=values
    write('first-panel-comparison.csv',early)
    print(out)
    (RESULT/'comparison.json').write_text(json.dumps(out,indent=2)+'\n')

if __name__=='__main__':main()
