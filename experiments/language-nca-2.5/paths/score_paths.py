"""Apply the original metrics to the reserve without pooling development runs."""
from pathlib import Path
import json,sys,gzip
here=Path(__file__).resolve().parent
root=here.parent
sys.path.insert(0,str(root))
from score import inspect,paired
def main(verify):
    summary={}
    for name in ('reserve','panel','stress'):
        rows=[json.loads(s) for s in gzip.open(here/(name+'.jsonl.gz'))]
        source=root/('reserve' if name=='reserve' else 'independent')/(name+'.json')
        labels=json.loads(source.read_text('utf8'))
        for x,(d,t) in zip(rows,[(d,t) for d in labels for t in d['turns']],strict=True):
            assert x['set']==name and all(x[k]==d[k] for k in ('text','family','id'))
            assert {'question':x['question'],'category':x['category'],**x['gold']}==t
            for r in x['timeline']+x['discourse']['turns']+x['discourse']['stances']:
                a=r['source']
                assert x['text'][slice(*a['span'])]==x['sentences'][a['sentence']-1]['text']
        keys=['current','previous','baseline','rules','learned'] if name=='reserve' else ['current']
        summary[name]=dict(exposed=name!='reserve',scores=inspect(rows,keys),
          categories={c:inspect([r for r in rows if r['category']==c],keys) for c in sorted(set(x['category'] for x in rows))},
          paired={k:paired(rows,'current',k) for k in keys if k!='current'})
        print(name,summary[name]['scores']['current'],summary[name]['paired'].get('previous'))
    dest=here/'summary.json'
    if verify:assert summary==json.loads(dest.read_text())
    else:dest.write_text(json.dumps(summary,indent=2)+'\n',encoding='utf8',newline='\n')
if __name__=='__main__':main('--verify' in sys.argv)
