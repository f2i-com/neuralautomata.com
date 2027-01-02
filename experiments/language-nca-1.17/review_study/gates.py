"""Post-study comparison. Hold the real 1.15 proposal generator fixed."""
import gzip,json,torch
from collections import defaultdict,Counter
from lnca.io import write
from revision.writer import Writer115
from review115 import reviewed
from .benchmark import REG,SAVED,TARGET,DIR
from eval.continuity114 import proposal

def run():
    torch.set_num_threads(2)
    with gzip.open(DIR/'traces.jsonl.gz') as f:rows=[json.loads(s) for s in f]
    rows=[r for r in rows if r['panel'] in ('blind','reported','punctuation')]
    ds=Writer115().details([(r['turns'],REG,'S0',2018,[SAVED]) for r in rows])
    def allows(d):
        return any(a['op']==TARGET and a['seq']==1 and a['mode']!='check' and a['status'] in ('ASK','REVIEW') for a in proposal(d))
    stats=defaultdict(lambda:defaultdict(Counter))
    examples=[]
    for r,d in zip(rows,ds,strict=True):
        raw=allows(d);legacy=allows(reviewed(d,REG));learned=raw and r['scores']['11']>=.5
        assert legacy==r['predictions']['1.15']
        if r['panel']=='reported':
            rt=d['routes'][0]
            examples.append(dict(turns=r['turns'],raw=raw,legacy=legacy,learned=learned,
                first=rt.get('interpretation'),direction=rt.get('direction'),
                final_role=d['routes'][-1]['raw'],role_scores=d['routes'][-1]['scores'],
                message=reviewed(d,REG)['reason']))
        for key,pred in [('raw',raw),('legacy',legacy),('learned',learned),('both',legacy and learned)]:
            stats[r['panel']][key].update(n=1,exact=int(pred==r['gold']),correct=int(pred and r['gold']),
                vetoes=int(raw and not pred),false_accept=int(pred and not r['gold']),missed=int(not pred and r['gold']))
    return dict(examples=examples,stats=stats)
if __name__=='__main__':
    report=run();write(DIR/'gates.json',report)
    print(report['stats']['blind'])
    print(report['examples'][2])
    print(report['examples'][4])
