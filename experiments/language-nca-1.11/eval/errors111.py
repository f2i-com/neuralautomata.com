"""Post-score diagnosis. Separate input rejection from wrong certainty judgments."""
import json,gzip
from collections import defaultdict,Counter
from lnca.io import ROOT,write

def run(rows):
    overlap=Counter()
    decisions=Counter()
    sets=defaultdict(list)
    rejected=Counter()
    failures=[]
    for r in rows:
        preds=r['predictions']
        versions=['1.10','1.11']
        parsed={m:[op for s,op in preds[m]]==r['ops'] for m in versions}
        exact={m:parsed[m] and [s for s,op in preds[m]]==r['expected'] for m in versions}
        sets[r['id']].append(exact['1.11'])
        if all(parsed.values()):
            overlap.update(n=1,**{m:int(exact[m]) for m in versions})
        if r['decision']['reason']:rejected[r['decision']['reason']]+=1
        for (s,op),gold,t in zip(preds['1.11'],r['ops'],r['expected']):
            decisions.update(rejected=int(op is None),proposed_wrong=int(op!=gold and op is not None),
                             denied_by_model=int(s=='HOLD' and op is not None))
        if r['source']=='S0' and not exact['1.11']:
            failures.append(dict(id=r['id'],kind=r['kind'],facts=r['facts'],later=r['followup'],
                    expected=r['expected'],actual=[s for s,op in preds['1.11']],reason=r['decision']['reason']))
    return dict(both_parsed=overlap,decisions=decisions,perfect_sets=sum(all(v) for v in sets.values()),
                rejected=rejected,first_source_errors=failures)
if __name__=='__main__':
    with gzip.open(ROOT/'results/traces111.jsonl.gz') as f:report=run(list(map(json.loads,f)))
    write(ROOT/'results/errors111.json',report)
    print({k:v for k,v in report.items() if k!='first_source_errors'})
