"""Token, normalized, masked and constituent prompt checks, excluding all label text.
No training text or reply tokens are written. Prose is continuous, not role-delimited.
"""
from pathlib import Path
import sys, json, argparse
from collections import Counter,defaultdict
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'v64/eval'))
from overlap import normal,sha,compute,rows,tokenizer,digest,exact

def report(data,run,prior=False,topics=None,copy=None,spans=None,history=None):
    tok=tokenizer()
    meta=json.loads((data/'data.json').read_text(encoding='utf8'))
    assert digest(run/'reserved.jsonl')=='94196514332b6ce834191f4f70e9fecb9195f6b2daec4e5518fc1bdd9ac949f4'
    assert digest(run/'reserved.jsonl') in json.dumps(meta)
    scopes={}
    users=defaultdict(set);literal=defaultdict(set)
    def add_user(scope,text):
        a,b=normal(text)
        if a: users[scope].add((a,b))
        literal[scope].add(sha(text))
    def collect(scope,key,ids,question,h):
        scopes.setdefault((scope,exact(ids)),(key,ids))
        add_user(scope+'/question',question)
        for q,_ in h:add_user(scope+'/history',q)
    if prior:
        for r in rows(run/'preflight.jsonl'):
            collect(r['suite']+'/'+r['family'],r['key'],r['ids'],r['question'],r['supplied'])
    else:
        for folder in ('legacy','routed','live','matched','fresh','reserved','held','contrast','diversity','social69'):
            arms=json.loads((run/folder/'summary.json').read_text(encoding='utf8'))['arms']
            for tag in arms:
                for r in rows(run/folder/(tag+'.jsonl')):
                    collect(folder+'/'+r['family'],r['key'],r['ids'],r['question'],r['supplied'])
    if topics:
        assert digest(topics/'challenge.jsonl')=='7b9204f7bb722a38f893d19c06e14ef15b64e5e399279a92fe6a9b8bdd1d3e47'
        tests={(r['group'],r['side']):r for r in rows(topics/'challenge.jsonl')}
        seen=set()
        for r in rows(topics/'inputs.jsonl'):
            key=r['group'],r['side']
            if key not in tests:continue
            t=tests[key]
            seen.add((*key,r['setting']))
            collect('topics/'+r['family'],r['group']+'-'+str(r['side']),r['ids'],t['question'],t['history'])
        assert len(seen)==len(tests)*2==640
        for setting in ('off','on'):
            expected=[(r['group'],r['side'],r['ids']) for r in rows(topics/'inputs.jsonl') if r['setting']==setting]
            for arm in ('v68','v69'):
                path=topics/(arm+'-'+setting+'.jsonl')
                if path.exists():
                    assert expected==[(r['group'],r['side'],r['ids']) for r in rows(path)]
    for folder,source,expected_hash,n in (
        ('copy',copy,'d9b2ff31759e15592fb9fa2580d88a1170aeaa1c9c914007bdf445ba6c0276ba',256),
        ('spans',spans,'c7b9493480673921012431633fbbca9caf1276d96734bf32e2fd4f0cce9343f7',320)):
        if not source:continue
        assert digest(source/'challenge.jsonl')==expected_hash
        records=list(rows(source/'inputs.jsonl'))
        assert len(records)==2*n
        expected={r['key']:sha(json.dumps(r['ids'],separators=(',',':'))).hex() for r in records}
        for arm in ('v68','v69'):
            path=source/(arm+'.jsonl')
            if path.exists():assert expected=={r['key']:r['input'] for r in rows(path)}
        for r in records:
            collect(folder+'/'+r['family'],r['key'],r['ids'],r['question'],r['supplied'])
    # Classifier rows contain only a raw user request and action label.
    # Test against all individual user utterances, never the target replies.
    policy=data/'policy.jsonl'
    assert digest(policy)==meta['source']['policy']
    policyRows=list(rows(policy))
    pExact={sha(q) for q,_ in policyRows}
    pNorm={normal(q)[0] for q,_ in policyRows}
    policyReport=dict(sha256=digest(policy),rows=len(policyRows),distinct=len(pExact),normalized=len(pNorm),
                      classes=Counter(g for _,g in policyRows),matches={})
    for scope,items in users.items():
        hit={'literal':len(literal[scope]&pExact),'normalized':len({q for q,_ in items}&pNorm)}
        if any(hit.values()):policyReport['matches'][scope]=hit
    # For prose check if entire normalized question of at least four words
    # occurs contiguously within one sampled paragraph.
    queries=defaultdict(set)
    for scope,items in users.items():
        if scope.endswith('/question'):
            for q,_ in items:
                key=tuple(q.split())
                if len(key)>=4:queries[key[:4]].add(key)
    tables={};totals={};groups={};prose={}
    paths={s:data/(s+'.jsonl') for s in ('train','dev')}
    for i,old in enumerate(history or []):
        key='earlier'+str(i+1)
        paths[key]=old/'train.jsonl'
        earlier=json.loads((old/'data.json').read_text(encoding='utf8'))
        meta[key]=earlier['train']
    for split,f in paths.items():
        assert digest(f)==meta[split]['sha256']
        table=[set() for _ in range(6)];counts=Counter();hits=set()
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
            # Count an instruction even when it was preceded by a cue
            # on its own line. Only check the last user slot here.
            last=len(x)-1-x[::-1].index(1)
            cue_free=tok.decode(x[last+1:-1]).strip().splitlines()
            if len(cue_free)>1:table[5].add(sha(normal(cue_free[-1])[0]))
            for a,b in utterances:
                table[3].add(a);table[4].add(b)
        assert sum(counts.values())==meta[split]['rows']
        tables[split]=table;totals[split]=list(map(len,table));groups[split]=counts;prose[split]=hits
        print(split,dict(counts),'distinct prompt hashes',totals[split],flush=True)
    record=dict(data={k:meta[k]['sha256'] for k in tables},counts=totals,rows=groups,trainingDevShared=[len(x&y) for x,y in zip(tables["train"],tables["dev"])],
                controlsOnly=prior,requests={},userTurns={},policy=policyReport)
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
    question_hits=[]
    for scope,items in users.items():
        stats=record['userTurns'].setdefault(scope,Counter(distinct=len(items)))
        for q,t in items:
            eligible=scope.endswith('/question') and len(q.split())>=4
            if eligible:stats['proseEligible']+=1
            for split,table in tables.items():
                if sha(q) in table[3] or sha(q) in table[5]:
                    stats[split+'/normalized']+=1
                    if scope.endswith('/question'):
                        question_hits.append(dict(scope=scope,split=split,normalizedQuestionHash=sha(q).hex()))
                if sha(t) in table[4]:stats[split+'/masked']+=1
                if eligible and q in prose[split]:stats[split+'/prose']+=1
    out=run
    (out/'overlap-questions.jsonl').write_text(''.join(json.dumps(r)+'\n' for r in sorted(question_hits,key=str)),encoding='utf8')
    # Sensitivity only. Exclude a complete world if either side's final
    # question appeared as an isolated user turn in any audited dialogue.
    used={r['normalizedQuestionHash'] for r in question_hits}
    exclude={r['group'] for r in rows(run/'reserved.jsonl') if sha(normal(r['question'])[0]).hex() in used}
    record['conversationExclusions']=sorted(exclude)
    if not prior:
        sensitivity=record['conversationSensitivity']={}
        for arm in ('prior','candidate','reader','app'):
            worlds=defaultdict(list)
            for r in rows(run/'social69'/(arm+'.jsonl')):
                if r['group'] not in exclude:
                    worlds[(r['family'],r['group'])].append(r['grade'])
            stats=sensitivity[arm]=defaultdict(Counter)
            for (family,group),pair in worlds.items():
                assert len(pair)==2
                stats[family]['n']+=1
                for field in ('raw','shown'):
                    stats[family][field]+=int(all(g[field] for g in pair))
    (out/'overlap-hits.jsonl').write_text(''.join(json.dumps(r)+'\n' for r in collisions),encoding='utf8')
    (out/'overlap.json').write_text(json.dumps(record,indent=2)+'\n',encoding='utf8')
    print(len(scopes),'distinct inputs by family and suite',Counter(r['kind'] for r in collisions),flush=True)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('data',type=Path);p.add_argument('run',type=Path);p.add_argument('--prior',action='store_true')
    p.add_argument('--topics',type=Path)
    p.add_argument('--copy',type=Path)
    p.add_argument('--spans',type=Path)
    p.add_argument('--history',type=Path,nargs='+',help='Earlier training directories, in the order to audit.')
    report(**vars(p.parse_args()))
