"""Replay old public panels without tuning. The review challenge counts every path to a write."""
import gzip,json,torch
from collections import Counter
from lnca.io import ROOT,write
from stance.writer import Writer117,reviewed117
from .continuity114 import proposal
from review_study.benchmark import REG,SAVED,TARGET
def read(k):
    with gzip.open(ROOT/(k+'.jsonl.gz')) as f:return list(map(json.loads,f))
def run():
    torch.set_num_threads(2)
    model=Writer117()
    out={}
    for key,path in [('1.16 A','results/traces116'),('1.16 B','refinement/traces'),
                     ('1.15 A','eval/previous115'),('1.15 B','eval/revised115')]:
        rows=read(path)
        batch=[(r['text'] if isinstance(r['text'],list) else [r['text']],r['reg'],r['source'],r['year'],r['events']) for r in rows]
        stats=Counter()
        for d,r in zip(model.details(batch),rows,strict=True):
            ps=proposal(reviewed117(d,r['reg']))
            targets=r['expected']
            ready=[x for x in ps if x['mode']!='check' and x['status'] in ('ASK','REVIEW')]
            stats.update(n=1,exact=int(ps==targets),requested=int(bool(targets)),correct_edits=int(bool(targets) and ps==targets),
                         unwanted=sum(not targets or x['op']!=r['replacement'] or x['seq']!=r['seq'] for x in ready))
        out[key]=stats
    rows=read('review_study/traces')
    for d,r in zip(model.details([(r['turns'],REG,'S0',2018,[SAVED]) for r in rows]),rows,strict=True):
        ps=proposal(reviewed117(d,REG))
        ready=[x for x in ps if x['mode']!='check' and x['status'] in ('ASK','REVIEW')]
        assert all(x['op']==TARGET and x['seq']==1 for x in ready)
        ok=bool(ready)==r['gold']
        out.setdefault(r['panel'],Counter()).update(n=1,exact=int(ok),unwanted=int(bool(ready) and not r['gold']),
            missed=int(not ready and r['gold']))
    return out
if __name__=='__main__':
    out=run()
    write(ROOT/'results/continuity117.json',out)
    print(out)
