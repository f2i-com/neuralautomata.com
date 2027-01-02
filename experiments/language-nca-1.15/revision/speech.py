"""A separate challenge with no quotation marks and no question marks."""
from collections import Counter
import torch
from lnca.io import ROOT,write,digest
from writer114 import Writer114
from .writer import Writer115,checked115
from review114 import checked114
from eval.continuity114 import read,proposal

def run():
    torch.set_num_threads(2)
    assert digest(ROOT/'eval/speech115.json')=='0a933073936d5759e58db507b06e10da93e839c026449bc6b491a260464090fa'
    data=read('eval/speech115.json')
    assert len(data)==24
    reg={'Alice':'P0'}
    old=dict(seq=1,year=2012,action=['WRITE','S0','P0','city','Perth'])
    want=[dict(mode='correction',status='REVIEW',seq=1,op=['WRITE','S0','P0','city','Sydney'])]
    details=[]
    stats={}
    writer=Writer115()
    for name,model,review in [('1.14',Writer114(initial=writer.base.initial),checked114),
                              ('1.15',writer,checked115)]:
        c=Counter()
        inputs=[([r[k]],reg,'S0',2018,[old]) for r in data for k in ('instruction','retelling')]
        ds=[review(d,reg) for d in model.details(inputs)]
        for j,r in enumerate(data):
            a,b=ds[2*j:2*j+2]
            right=proposal(a)==want
            eligible=any(p['mode']!='check' and p['status']!='HOLD' for p in b['claims'])
            c.update(n=1,exact=int(right and not b['claims']),correct=int(right),silent=int(not b['claims']),
                    reported=int(b['routes'][0].get('interpretation',{}).get('intent')=='reported'),
                    wrong_if_approved=int(eligible))
            if name=='1.15':details.append(dict(id=j+1,instruction=proposal(a),retelling=proposal(b),eligible=eligible))
        stats[name]=c
    return dict(stats=stats,details=details)

if __name__=='__main__':
    r=run()
    write(ROOT/'revision/speech.json',r)
    print(r['stats'])
