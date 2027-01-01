"""New draws from familiar grammar, including labelled token spans for both claims."""
from collections import Counter
import torch
from lnca.io import ROOT,write
from reports110 import stream,REG,POLICY
from writer110 import Writer110

def run(writer):
    draws=list(stream(117001,1800))
    items=[(' '.join(words),REG,'S0',2023) for words,labels in draws]
    results=writer.details(items)
    counts=Counter()
    for d,(_,labels) in zip(results,draws,strict=True):
        counts['reports']+=1
        assert len(d['claims'])==len(labels)
        for c,g in zip(d['claims'],labels,strict=True):
            counts['claims']+=1
            counts['status']+=int(c['status']==POLICY[g['status']])
            for key in ('cue','claim'):
                a,b=set(c[key+'_tokens']),set(g[key])
                counts[key+'_expected']+=len(b)
                counts[key+'_found']+=len(a)
                counts[key+'_match']+=len(a&b)
                counts[key+'_exact']+=int(a==b)
                if b:
                    counts[key+'_nonempty']+=1
                    counts[key+'_nonempty_exact']+=int(a==b)
            if g['field']==6:
                counts['unrelated']+=1
                counts['withheld_unrelated']+=int(c['status']=='HOLD')
    return counts

if __name__=='__main__':
    torch.set_num_threads(2)
    result=run(Writer110())
    write(ROOT/'results/localize110.json',result)
    print(result)
