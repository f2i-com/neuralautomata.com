"""Post-hoc overlap audit across the available supervised streams."""
import json,re
from collections import Counter
from lnca.io import ROOT,write
from variety import varied
from tasks14 import annotated,mixed_stream,NAMES
from clauses import stream
from contrast import examples
from freeze import check

def read(path):return json.loads((ROOT/path).read_bytes())

def normalize(q,name):
    return tuple('@' if w.casefold()==name.casefold() else w.casefold() for w in re.findall(r'[^\W_]+',q))

def main():
    check()
    tests={}
    for k,group in [('fresh','panel'),('unsupported','unsupported')]:
        tests[k]=[(r['id'],normalize(r['question'],r['start'])) for r in read('challenge/'+group+'.json')]
    search={q for rows in tests.values() for _,q in rows}
    sources={}
    def collect(key,rows):
        hits=set()
        for q,reg,*_ in rows:
            t=normalize(q,next(iter(reg)))
            if t in search:hits.add(t)
        sources[key]=hits
    collect('roles13',varied(11,105600))
    collect('support14',mixed_stream(11,76800))
    def operations():
        for labels in annotated(11,9000,5):
            name=next(w for w,k,n in labels if w in NAMES)
            yield ' '.join(w for w,k,n in labels),{name:True}
    collect('order14',operations())
    collect('roles15',stream(11,76800))
    collect('support15',(row for block,_ in examples(11,76800) for row in block))
    old=['fresh','unsupported','round2-panel','round2-unsupported','v13/panel','v13/unsupported',
         'v14/challenge-panel','v14/challenge-unsupported','v14/replication-panel','v14/replication-unsupported','blind']
    collect('old_panels',((r['question'],{r['start']:True}) for g in old for r in read(f'fixtures/{g}.json')))
    results={}
    for k,rows in tests.items():
        data=read('results/'+k+'.json')
        counts=Counter()
        matches=[]
        clean=[]
        for (i,t),r in zip(rows,data,strict=True):
            assert r['id']==i
            overlap=[key for key,subset in sources.items() if t in subset]
            if overlap:
                matches.append(dict(id=i,matched=overlap))
                continue
            clean.append(r)
            counts['n']+=1
            for m in ('1.4','1.5'):counts[m]+=r['plans'][m]==r['gold']
        results[k]=dict(unmatched=counts,matches=matches)
        if k=='unsupported':
            pairs=Counter(r['pair'] for r in clean)
            complete=[r for r in clean if pairs[r['pair']]==2]
            from eval.score import pairs_report
            results[k]['clean_pairs']={m:pairs_report(complete,m)['total'] for m in ('1.4','1.5')}
        print(k,counts,len(matches),flush=True)
    write(ROOT/'results/overlap.json',results)

if __name__=='__main__':main()
