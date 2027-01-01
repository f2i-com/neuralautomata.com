"""Development controls on known wording, longer buffers, competing references and initial holds."""
from collections import Counter
import random
import torch
from lnca.io import ROOT,write
from dialogue111 import sample,REG,ORD
from writer110 import description
from writer111 import Writer111
from .attachment110 import pairs,LABELS

def stat(d,ops,statuses):
    return [(c['status'],c['candidate']) for c in d['claims']]==list(zip(statuses,ops))

def earlier(model):
    tests=[row for row in pairs() if row[0] in ('ordinal','ordinal_contrast','field_contrast','field_swapped')]
    old=[];new=[]
    for kind,reg,source,ops,texts in tests:
        facts=[description(op,reg) for op in ops]
        for text in texts:
            old.append((text,reg,source,2021))
            new.append(([x+'.' for x in facts],text.split('. ',1)[1],reg,source,2021))
    results={}
    for key,outputs in [('1.10',model.initial.details(old)),('1.11',model.details(new))]:
        scores={}
        for i,(kind,_,_,ops,_) in enumerate(tests):
            a,b=outputs[2*i:2*i+2]
            correct=stat(a,ops,['ASK','REVIEW']) and stat(b,ops,['REVIEW','ASK'])
            scores.setdefault(kind,Counter()).update(pairs=1,correct=int(correct))
        results[key]=scores
    return results

def longer(model):
    rng=random.Random(111619)
    tests=[]
    for n in [2,3,4,6]:
        for _ in range(48):
            ops=sample(rng,n)
            facts=[description(op,REG)+'.' for op in ops]
            j=rng.randrange(n)
            name={v:k for k,v in REG.items()}
            _,_,p,f,v=ops[j]
            filler=['Give me a moment.','Anyway, thanks.','Sorry about that.','Just checking my notes.']
            for kind,ref in [('field','the '+LABELS[f]+' claim'),('position','the '+ORD[j]+' statement'),
                             ('person','what I said about '+name[p]),('value','the part about '+name.get(v,v))]:
                for order,indices in [('normal',list(range(n))),('reversed',list(reversed(range(n))))]:
                    target=j if kind=='position' else indices.index(j)
                    turns=[facts[i] for i in indices]+filler
                    message='On second thought, I am unsure about '+ref+'.'
                    tests.append(((turns,message,REG,'S0',2018),[ops[i] for i in indices],kind,order,target))
    result={}
    predictions=model.details([x[0] for x in tests])
    for i,((_,ops,kind,order,j),d) in enumerate(zip(tests,predictions)):
        n=len(ops);correct=stat(d,ops,['ASK' if k==j else 'REVIEW' for k in range(n)])
        for group in ('all',kind):
            count=result.setdefault(str(n),{}).setdefault(group,Counter())
            count.update(n=1,exact=int(correct))
            if order=='normal':
                count.update(pairs=1,paired=int(correct and stat(predictions[i+1],tests[i+1][1],
                    ['ASK' if k==tests[i+1][-1] else 'REVIEW' for k in range(n)])))
    return result

def difficult(model):
    examples=[
       (['Ada lives in Perth.','Bea lives in Hobart.'],'I am unsure about the city.',['ASK','ASK']),
       (['Ada lives in Perth.','Bea lives in Hobart.'],'I am unsure about the city for Bea.',['REVIEW','ASK']),
       (['Ada lives in Perth.','Ada likes red.'],'I am unsure about Ada.',['ASK','ASK']),
       (['Ada lives in Perth.','Ada likes red.'],'I am unsure about Ada’s colour.',['REVIEW','ASK']),
       (['Ada trusts Bea.','Bea helps Cara.'],'I am unsure about the claim involving Bea.',['ASK','ASK']),
       (['Ada trusts Bea.','Bea helps Cara.'],'I am unsure about who Bea helps.',['REVIEW','ASK']),
       (['Ada lives in Perth.','Bea likes red.'],'One of the claims might be wrong.',['ASK','ASK']),
       (['Ada lives in Perth.','Bea likes red.'],'I am unsure about the time.',['REVIEW','REVIEW']),
       (['Ada lives in Perth.','Bea likes red.'],'I am not convinced about the field trip.',['REVIEW','REVIEW']),
       (['Ada lives in Perth.','Bea likes red.'],'The first claim is false.',['HOLD','REVIEW']),
       (['Maybe Ada lives in Perth.','Bea likes red.'],'The second claim is correct.',['ASK','REVIEW']),
       (['It is false that Ada lives in Perth.','Bea likes red.'],'I am sure about both facts.',['HOLD','REVIEW'])]
    cases=model.details([(a,b,REG,'S0',2018) for a,b,_ in examples])
    return [dict(earlier=a,later=b,expected=e,actual=[c['status'] for c in d['claims']],reason=d['reason'])
            for (a,b,e),d in zip(examples,cases)]

def run():
    torch.set_num_threads(2)
    w=Writer111()
    return dict(known=earlier(w),longer=longer(w),examples=difficult(w))
if __name__=='__main__':
    report=run();write(ROOT/'results/probes111.json',report)
    print(report['known'])
    print({k:v['all'] for k,v in report['longer'].items()})
    print([(e['later'],e['actual']) for e in report['examples'] if e['actual']!=e['expected']])
