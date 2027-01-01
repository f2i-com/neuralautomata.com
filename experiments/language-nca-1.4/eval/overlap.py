"""Post-hoc checks for wording shared with training or either earlier 1.4 set."""
import re,json
from collections import Counter
from lnca.io import ROOT,write
from tasks14 import annotated,mixed_stream
from variety import varied
from freeze import check

def normal(q,name):
    return tuple('@' if w.casefold()==name.casefold() else w.casefold() for w in re.findall(r'[^\W_]+',q))

def read(k):
    return json.loads((ROOT/k).read_bytes())

def main():
    check()
    tests={}
    for k,where in [('fresh','challenge/panel'),('unsupported','challenge/unsupported'),
                    ('replica','replication/panel'),('negatives','replication/unsupported')]:
        tests[k]=[(r['id'],normal(r['question'],r['start'])) for r in read(where+'.json')]
    search={q for rows in tests.values() for _,q in rows}
    sources={'role':set(),'order':set(),'gate':set(),'first':{q for k in ('fresh','unsupported') for _,q in tests[k]}}
    for records,kind in [(varied(11,105600),'role'),(mixed_stream(11,76800),'gate')]:
        for q,reg,*_ in records:
            t=normal(q,next(iter(reg)))
            if t in search:sources[kind].add(t)
    from tasks14 import NAMES
    for labels in annotated(11,9000,5):
        name=next(w for w,k,n in labels if w in NAMES)
        t=normal(' '.join(w for w,k,n in labels),name)
        if t in search:sources['order'].add(t)
    results={}
    for k,rows in tests.items():
        data=read('results/'+k+'.json')
        counts=Counter()
        matches=[]
        for (i,t),r in zip(rows,data,strict=True):
            assert r['id']==i
            overlap=[key for key,subset in sources.items() if t in subset and (key!='first' or k in ('replica','negatives'))]
            if overlap:
                matches.append(dict(id=i,matched=overlap))
                continue
            counts['n']+=1
            for m in ('1.3','1.4'):counts[m]+=r['plans'][m]==r['gold']
        results[k]=dict(unmatched=counts,matches=matches)
        print(k,counts,len(matches))
    write(ROOT/'results/overlap.json',results)

if __name__=='__main__':main()
