"""Paired action comparisons. A family retains both endings, all gaps and all seeds."""
from pathlib import Path
import random,json,sys
root=Path(__file__).resolve().parent/'results'
def read(f):
    return json.loads((root/f).read_bytes())
def paired(rows,treatment,control):
    scores={}
    for r,t,c in zip(rows,treatment,control,strict=True):
        scores.setdefault(r['family'],[]).append(int(r['gold']==t)-int(r['gold']==c))
    d=[sum(v) for v in scores.values()]
    assert len({len(v) for v in scores.values()})==1
    rng=random.Random(2601)
    dist=sorted(round(sum(rng.choices(d,k=len(d)))*100/len(rows),2) for _ in range(10000))
    return dict(n=len(rows),families=len(d),gains=sum(v.count(1) for v in scores.values()),
                losses=sum(v.count(-1) for v in scores.values()),points=round(sum(d)*100/len(rows),2),
                interval=[dist[249],dist[9749]])
def main():
    benchmark=read('benchmark.json')
    labels='greet celebrate clarify empathise advise answer abstain acknowledge close correct teach joke'.split()
    data=read('policies.json')
    rows=read('challenge.json')
    def outputs(name):
        return [labels[p] for seed in (11,23,47) for p in data[name+str(seed)]['predictions']]
    result={'raw_grid_vs_'+k:paired(rows*3,outputs('grid'),outputs(k)) for k in ['last','context','local']}
    for panel in ['synthetic','independent']:
        source=benchmark['grid'][panel]['rows']
        for control in ['rules','local','last']:
            other=benchmark[control][panel]['rows']
            result[panel+'_grid_app_vs_'+control]=paired(source,[r['primary'] for r in source],[r['primary'] for r in other])
    target=root/'paired.json'
    if '--verify' in sys.argv:assert result==read(target.name)
    else:target.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8',newline='\n')
    print('Cell communication vs independent cells',result['raw_grid_vs_local'])
if __name__=='__main__':main()
