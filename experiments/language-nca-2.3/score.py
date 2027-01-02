"""Verify every recorded turn and compute paired family-level intervals without dependencies."""
from pathlib import Path
import random, json, gzip, collections, sys
ROOT=Path(__file__).resolve().parent

def clean(seq):
    import unicodedata
    return {unicodedata.normalize('NFC',str(v)).lower() for v in seq}

def inspect(data, keys):
    results={}
    for model in keys:
        for x in data:
            p=x[model]; g=x['gold']
            content=p['action']==g['action'] and clean(p['values'])==clean(g['values'])
            assert p['content']==content
            assert p['correct']==(content and clean(p['sentences'])==clean(g['sentences']))
            assert all(1<=s<=len(x['sentences']) for s in p['sentences'])
        groups=collections.defaultdict(list)
        for x in data:groups[x['id']].append(x[model]['correct'])
        results[model]=dict(n=len(data),correct=sum(x[model]['correct'] for x in data),stories=len(groups),
             full=sum(all(v) for v in groups.values()),
             wrong=sum(x[model]['action']=='ANSWER' and not x[model]['content'] for x in data),
             unsupported=sum(x[model]['action']=='ANSWER' and x['gold']['action']=='UNKNOWN' for x in data),
             missed=sum(x[model]['action']!='ANSWER' and x['gold']['action']=='ANSWER' for x in data),
             evidence=sum(x[model]['content'] and not x[model]['correct'] for x in data))
    return results

def paired(data, target, baseline):
    rng=random.Random(2301)
    diffs=collections.defaultdict(list)
    for x in data:
        diffs[x['family']].append(int(x[target]['correct'])-int(x[baseline]['correct']))
    gs=[sum(v) for v in diffs.values()]
    assert all(len(v)==16 for v in diffs.values())
    total=len(data)
    draws=sorted(sum(rng.choices(gs,k=len(gs))) for _ in range(10000))
    return dict(comparator=baseline,target=target,families=len(gs),gained=sum(v.count(1) for v in diffs.values()),
        lost=sum(v.count(-1) for v in diffs.values()),delta_points=round(sum(gs)*100/total,2),
        paired_interval_points=[round(draws[j]*100/total,2) for j in [249,9749]])

def run(verify):
    for routed in (False,True):
        folder=ROOT/('routed/results' if routed else 'results')
        records=[json.loads(s) for s in gzip.open(folder/('annotated.jsonl.gz' if routed else 'comparison.jsonl.gz'))]
        keys=['preview','current','routed','lexical'] if routed else ['preview','current','rules','raw','seed2303','seed2305']
        target='routed' if routed else 'current'
        sets=['panel','stress']+(['reserve'] if routed else [])
        result={}
        for name in sets:
            base=(ROOT/'reserve' if name=='reserve' else ROOT/'independent')/(name+'.json')
            data=[r for r in records if r['set']==name]
            gold=json.loads(base.read_text('utf8'))
            turns=[(x,t) for x in gold for t in x['turns']]
            for x,(d,t) in zip(data,turns,strict=True):
                assert all(x[k]==d[k] for k in ('id','family','text'))
                assert {'question':x['question'],'category':x['category'],**x['gold']}==t
                for e in x['timeline']:
                    s=e['source']
                    assert x['text'][slice(*s['span'])]==x['sentences'][s['sentence']-1]['text']
            scores=inspect(data,keys)
            by_category={c:inspect([x for x in data if x['category']==c],keys) for c in sorted({x['category'] for x in data})}
            intervals={k:paired(data,target,k) for k in keys if k!=target}
            result[name]=dict(scores=scores,paired=intervals,categories=by_category,
                answers=sum(x['gold']['action']=='ANSWER' for x in data),unknown=sum(x['gold']['action']=='UNKNOWN' for x in data))
            print(target,name,'correct',*(scores[k]['correct'] for k in keys),'delta from Preview',intervals['preview'])
        assert len(records)==sum(v['answers']+v['unknown'] for v in result.values())
        path=folder/'summary.json'
        if verify:assert json.loads(path.read_text('utf8'))==result
        else:path.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8',newline='\n')

if __name__=='__main__':run('--verify' in sys.argv)
