"""Check the current application on four earlier panels. These are regression results."""
import gzip,json,torch
from collections import Counter
from lnca.io import ROOT,write
from eval.continuity114 import proposal
from .application import Final116,final_review

def replay():
    torch.set_num_threads(2)
    writer=Final116()
    result={}
    for key,path in [('1.16 A','results/traces116'),('1.16 B','refinement/traces'),
                     ('1.15 A','eval/previous115'),('1.15 B','eval/revised115')]:
        with gzip.open(ROOT/(path+'.jsonl.gz')) as f:rows=list(map(json.loads,f))
        batch=[(r['text'] if isinstance(r['text'],list) else [r['text']],r['reg'],r['source'],r['year'],r['events']) for r in rows]
        stats=Counter()
        for d,r in zip(writer.details(batch),rows,strict=True):
            ps=proposal(final_review(d,r['reg']))
            targets=r['expected']
            ready=[x for x in ps if x['mode']!='check' and x['status'] in ('ASK','REVIEW')]
            stats.update(n=1,exact=int(ps==targets),requested=int(bool(targets)),correct_edits=int(bool(targets) and ps==targets),
                         unwanted=sum(not targets or x['op']!=r['replacement'] or x['seq']!=r['seq'] for x in ready))
        result[key]=stats
    return result

if __name__=='__main__':
    d=replay()
    write(ROOT/'review_study/replay.json',d)
    print(d)
