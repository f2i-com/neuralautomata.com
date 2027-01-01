"""Token, normalized, masked and constituent prompt checks, excluding all label text.
No training text or reply tokens are written. Prose is continuous, not role-delimited.
"""
from pathlib import Path
import sys, json, argparse
from collections import Counter,defaultdict
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'v64/eval'))
from overlap import normal,sha,compute,rows,tokenizer,digest,exact

def report(data,run,prior=False,app=None):
    tok=tokenizer()
    meta=json.loads((data/'data.json').read_text(encoding='utf8'))
    assert digest(run/'reserved.jsonl')==meta['reserved']
    scopes={}
    users=defaultdict(set)
    def add_user(scope,text):
        a,b=normal(text)
        if a: users[scope].add((a,b))
    if prior:
        for i,s in enumerate(json.loads((run/'cache/inputs.json').read_text(encoding='utf8'))):
            scopes['precompute',exact(s)]=(str(i),s)
        for t in rows(run/'reserved.jsonl'):
            add_user('held/'+t['family']+'/question',t['question'])
            for q,_ in t['history']:add_user('held/'+t['family']+'/history',q)
    else:
        for folder in ('legacy','routed','live','matched','fresh','reserved','held'):
            arms=json.loads((run/folder/'summary.json').read_text(encoding='utf8'))['arms']
            for tag in arms:
                for r in rows(run/folder/(tag+'.jsonl')):
                    scope=folder+'/'+r['family']
                    scopes.setdefault((scope,exact(r['ids'])),(r['key'],r['ids']))
                    add_user(scope+'/question',r['question'])
                    for q,_ in r['supplied']:add_user(scope+'/history',q)
    if app:
        assert not prior
        manifest=json.loads((app/'study.json').read_text(encoding='utf8'))
        assert manifest['studyInputs']['study.json']==digest(run/'study.json')
        for folder in ('live','matched'):
            for r in rows(app/(folder+'.jsonl')):
                scope='guarded-'+folder+'/'+r['family']
                scopes.setdefault((scope,exact(r['ids'])),(r['key'],r['ids']))
                add_user(scope+'/question',r['question'])
                for q,_ in r['supplied']:add_user(scope+'/history',q)
    # For prose check if entire normalized question of at least four words
    # occurs contiguously within one sampled paragraph.
    queries=defaultdict(set)
    for scope,items in users.items():
        if scope.endswith('/question'):
            for q,_ in items:
                key=tuple(q.split())
                if len(key)>=4:queries[key[:4]].add(key)
    tables={};totals={};groups={};prose={}
    for split in ['train','dev']:
        f=data/(split+'.jsonl')
        assert digest(f)==meta[split]['sha256']
        table=[set() for _ in range(5)];counts=Counter();hits=set()
        for x,y,g in rows(f):
            if g.startswith('prose.'):
                counts['prose']+=1
                text=normal(tok.decode(x+y))[0].split()
                for i in range(len(text)-3):
                    for q in queries.get(tuple(text[i:i+4]),()):
                        if tuple(text[i:i+len(q)])==q:hits.add(' '.join(q))
                continue
            assert x[0]==1 and x[-1]==2,g
            counts['dialogue']+=1
            whole,utterances=compute(tok,x)
            for idx,key in enumerate(whole):table[idx].add(key)
            for a,b in utterances:
                table[3].add(a);table[4].add(b)
        assert sum(counts.values())==meta[split]['rows']
        tables[split]=table;totals[split]=list(map(len,table));groups[split]=counts;prose[split]=hits
        print(split,dict(counts),'distinct prompt hashes',totals[split],flush=True)
    record=dict(data={k:meta[k]['sha256'] for k in tables},counts=totals,rows=groups,trainingDevShared=[len(x&y) for x,y in zip(*tables.values())],
                controlsOnly=prior,requests={},userTurns={})
    collisions=[];unique=set();overall=Counter()
    for (scope,token_hash),(key,ids) in scopes.items():
        first=token_hash not in unique
        unique.add(token_hash)
        whole,_=compute(tok,ids)
        stats=record['requests'].setdefault(scope,Counter())
        stats['distinct']+=1
        for split,table in tables.items():
            for i,kind in enumerate(('exact','normalized','masked')):
                if whole[i] in table[i]:
                    stats[split+'/'+kind]+=1
                    if first:overall[split+'/'+kind]+=1
                    collisions.append(dict(key=key,scope=scope,split=split,kind=kind))
    record['uniqueInputs']=dict(distinct=len(unique),**overall)
    for scope,items in users.items():
        stats=record['userTurns'].setdefault(scope,Counter(distinct=len(items)))
        for q,t in items:
            eligible=scope.endswith('/question') and len(q.split())>=4
            if eligible:stats['proseEligible']+=1
            for split,table in tables.items():
                if sha(q) in table[3]:stats[split+'/normalized']+=1
                if sha(t) in table[4]:stats[split+'/masked']+=1
                if eligible and q in prose[split]:stats[split+'/prose']+=1
    out=app or run
    (out/'overlap-hits.jsonl').write_text(''.join(json.dumps(r)+'\n' for r in collisions),encoding='utf8')
    (out/'overlap.json').write_text(json.dumps(record,indent=2)+'\n',encoding='utf8')
    print(len(scopes),'distinct inputs by family and suite',Counter(r['kind'] for r in collisions),flush=True)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('data',type=Path);p.add_argument('run',type=Path);p.add_argument('--prior',action='store_true')
    p.add_argument('--app',type=Path,help='Include a separate app follow-up, leave the primary audit files unchanged.')
    report(**vars(p.parse_args()))
