"""Only published prompts participate in model development."""
import torch,json
from reader15 import Reader15
from syntax13 import Lexicon
from eval.score import sample
from eval.worlds import paired,middle,blind
from lnca.io import ROOT

def old():
    proto=json.loads((ROOT/'eval/protocol.json').read_bytes())
    a=sample('fixtures/v14/challenge-panel.json',140981)
    return dict(first=a,reorder=[r for r in a if r['category']=='reorder'],
        second=sample('fixtures/v14/replication-panel.json',141723),
        neg=sample('fixtures/v14/challenge-unsupported.json',140982),
        neg2=sample('fixtures/v14/replication-unsupported.json',141724),
        v13=sample('fixtures/v13/panel.json',130981),
        early=sample('fixtures/fresh.json',121478),late=sample('fixtures/round2-panel.json',75231),
        prior=list(blind(proto)),pairs=list(paired(proto)),middle=list(middle())[:135])

def main():
    torch.set_num_threads(2)
    lex=Lexicon()
    groups=old()
    cases=sum(groups.values(),[])
    items=[(r['question'],r['registry']) for r in cases]
    print('roles gate',list(groups))
    for a,b in [('baseline','baseline'),('local-11','baseline'),('context-11','baseline'),
        ('local-11','pair-11'),('context-11','pair-11'),('context-11','plain-11'),
        ('context-23','pair-23'),('context-47','pair-47')]:
        rd=Reader15(a,b,features=lex)
        it=rd.details(items,explain=False)
        results=[]
        for group,rows in groups.items():
            results.append(sum(next(it)['plan']==r['gold'] for r in rows))
        print(a,b,results,flush=True)
if __name__=='__main__':main()
