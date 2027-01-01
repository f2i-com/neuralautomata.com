"""Token, normalized, masked and constituent prompt checks, excluding all label text.
No training text or reply tokens are written. Prose is continuous, not role-delimited.
"""
from pathlib import Path
import sys, json, argparse, hashlib, re, unicodedata
from collections import Counter,defaultdict
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'v64/eval'))
from overlap import normal,sha,compute,rows,tokenizer,exact

def digest(path):
    h=hashlib.sha256()
    with path.open('rb') as f:
        for block in iter(lambda:f.read(1<<20),b''):h.update(block)
    return h.hexdigest()

def report(data,run,prior=False,topics=None,copy=None,spans=None,history=None,pretraining=False,digest_cache=None,tips=None,gate=None):
    tok=tokenizer()
    meta=json.loads((data/'data.json').read_text(encoding='utf8'))
    assert digest(run/'reserved.jsonl')=='c528a24954a91ef0bf472c3af15e12c5ade258d5f9e38c1c927e97dc28ee9dd0'
    if pretraining:assert prior
    else:assert digest(run/'reserved.jsonl') in json.dumps(meta)
    scopes={}
    transcripts=defaultdict(set)
    def script(q,h):
        return sha(json.dumps([[[normal(u)[0],normal(a)[0]] for u,a in h],normal(q)[0]],separators=(',',':')))
    users=defaultdict(set);literal=defaultdict(set)
    def add_user(scope,text):
        a,b=normal(text)
        if a: users[scope].add((a,b))
        literal[scope].add(sha(text))
    def collect(scope,key,ids,question,h):
        transcripts[scope].add(script(question,h))
        scopes.setdefault((scope,exact(ids)),(key,ids))
        add_user(scope+'/question',question)
        for q,_ in h:add_user(scope+'/history',q)
    if prior:
        for r in rows(run/'preflight.jsonl'):
            collect(r['suite']+'/'+r['family'],r['key'],r['ids'],r['question'],r['supplied'])
    else:
        for folder in ('legacy','routed','live','matched','fresh','reserved','held','contrast','diversity','social69','sustained','thread','fixed71','live71'):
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
            for arm in ('v70','v71'):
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
        for arm in ('v70','v71'):
            path=source/(arm+'.jsonl')
            if path.exists():assert expected=={r['key']:r['input'] for r in rows(path)}
        for r in records:
            collect(folder+'/'+r['family'],r['key'],r['ids'],r['question'],r['supplied'])
    if tips:
        assert digest(tips/'cases.jsonl')=='562a12d37a33fc76affc004be086599bf1ee9cbaf778169132423f97059a0691'
        tests={(r['group'],r['side'],r['gap']):r for r in rows(tips/'cases.jsonl')}
        assert len(tests)==96
        if (tips/'inputs.jsonl').exists():
            checked=set()
            for r in rows(tips/'inputs.jsonl'):
                key=r['group'],r['side'],r['gap']
                t=tests[key]
                collect('tips/'+str(t['gap']),r['group']+'-'+str(r['side']),r['ids'],t['question'],t['history'])
                checked.add(key)
            assert checked==set(tests)
        elif prior:
            for t in tests.values():
                scope='tips/'+str(t['gap'])
                add_user(scope+'/question',t['question'])
                for q,_ in t['history']:add_user(scope+'/history',q)
                transcripts[scope].add(script(t['question'],t['history']))
        else:raise FileNotFoundError(tips/'inputs.jsonl')
    gateReport={}
    if gate:
        seen={}
        for split in ('train','held'):
            file=gate/(split+'.jsonl')
            groups=Counter(script(r['question'],r['history']) for r in rows(file))
            seen[split]=set(groups)
            hits={k:len(ids&seen[split]) for k,ids in transcripts.items()}
            gateReport[split]=dict(sha256=digest(file),rows=sum(groups.values()),distinct=len(groups),overlap={k:n for k,n in hits.items() if n})
        gateReport['trainHeldShared']=len(seen['train']&seen['held'])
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
    # Optional private cache. Only reuse training digests when the user
    # query set, tokenizer, training file and audit code agree exactly.
    # Compare every new fixed and rolling prompt against full digest triples.
    query_text={' '.join(words) for group in queries.values() for words in group}
    cache_signature=dict(code=digest(Path(__file__)),normalizer=digest(Path(__file__).resolve().parents[2]/'v64/eval/overlap.py'),
                         tokenizer=digest(Path(__file__).resolve().parents[3]/'recall-chat/tokenizer.json'),
                         queries=sha(json.dumps(sorted(query_text))).hex())
    tables={};totals={};groups={};prose={}

    # Keep only potential matches. Memory depends on the submitted prompts
    # and development split, independent of how many training rows arrive.
    wanted=[set() for _ in range(6)]
    for _,ids in scopes.values():
        whole,_=compute(tok,ids)
        for i,v in enumerate(whole):wanted[i].add(v)
    for items in users.values():
        for literal,masked in items:
            wanted[3].add(sha(literal));wanted[4].add(sha(masked));wanted[5].add(sha(literal))
    paths={s:data/(s+'.jsonl') for s in ('dev','train')}
    for i,old in enumerate(history or []):
        key='earlier'+str(i+1)
        paths[key]=old/'train.jsonl'
        earlier=json.loads((old/'data.json').read_text(encoding='utf8'))
        meta[key]=earlier['train']
    for split,f in paths.items():
        assert digest(f)==meta[split]['sha256']
        table=[set() for _ in range(6)];counts=Counter();hits=set()
        stamp=dict(**cache_signature,data=meta[split]['sha256'],users=[hashlib.sha256(b''.join(sorted(t))).hexdigest() for t in wanted[3:]])
        index=None
        if digest_cache and split!='dev':
            digest_cache.mkdir(parents=True,exist_ok=True)
            cached=digest_cache/(sha(json.dumps(stamp,sort_keys=True)).hex()+'.json')
            binary=cached.with_suffix('.index')
            if cached.exists():
                previous=json.loads(cached.read_text(encoding='utf8'))
                assert previous['signature']==stamp
                hits={q for q in query_text if sha(q).hex() in previous['matches']}
                assert len(hits)==len(previous['matches'])
                counts.update(previous['rows'])
                assert digest(binary)==previous['sha256'] and binary.stat().st_size==96*counts['dialogue']
                for ix,values in enumerate(previous['isolated'],3):
                    table[ix]={bytes.fromhex(v) for v in values}
                    assert table[ix]<=wanted[ix]
                with binary.open('rb') as src:
                    for chunk in iter(lambda:src.read(96*4096),b''):
                        for i in range(0,len(chunk),96):
                            for idx in range(3):
                                j=i+32*idx
                                value=chunk[j:j+32]
                                if value in wanted[idx]:table[idx].add(value)
            else:index=binary.open('wb',buffering=1<<20)
        for x,y,g in (() if counts else rows(f)):
            if g.startswith('prose.'):
                counts['prose']+=1
                # The literal normalization in overlap.normal, omitting the
                # titlecase mask and avoiding any paragraph text cache.
                s=unicodedata.normalize('NFKC',tok.decode(x+y)).replace('’','').replace("'",'')
                text=[word.casefold() for word in re.findall(r'[\w-]+',s)]
                for i in range(len(text)-3):
                    for q in queries.get((text[i],text[i+1],text[i+2],text[i+3]),()):
                        if tuple(text[i:i+len(q)])==q:hits.add(' '.join(q))
                continue
            assert x[0]==1 and x[-1]==2,g
            counts['dialogue']+=1
            whole,utterances=compute(tok,x)
            if index:index.write(b''.join(whole))
            for idx,key in enumerate(whole):
                if split=='dev' or key in wanted[idx]:table[idx].add(key)
            # Count an instruction even when it was preceded by a cue
            # on its own line. Only check the last user slot here.
            last=len(x)-1-x[::-1].index(1)
            cue_free=tok.decode(x[last+1:-1]).strip().splitlines()
            if len(cue_free)>1:
                h=sha(normal(cue_free[-1])[0])
                if split=='dev' or h in wanted[5]:table[5].add(h)
            for a,b in utterances:
                if split=='dev' or a in wanted[3]:table[3].add(a)
                if split=='dev' or b in wanted[4]:table[4].add(b)
        assert sum(counts.values())==meta[split]['rows']
        if index:
            index.close()
            assert binary.stat().st_size==96*counts['dialogue']
            meta_index=dict(signature=stamp,sha256=digest(binary),rows=counts,
                            isolated=[sorted(v.hex() for v in xs) for xs in table[3:]],
                            matches=sorted(sha(q).hex() for q in hits))
            cached.write_text(json.dumps(meta_index),encoding='utf8')
        if split=='dev':
            for i,v in enumerate(table):wanted[i].update(v)
        tables[split]=table;totals[split]=list(map(len,table));groups[split]=counts;prose[split]=hits
        print(split,dict(counts),'retained overlap hashes',totals[split],flush=True)
    record=dict(data={k:meta[k]['sha256'] for k in tables},retained=totals,rows=groups,trainingDevShared=[len(x&y) for x,y in zip(tables["train"],tables["dev"])],
                historicalOnly=pretraining,controlsOnly=prior,requests={},userTurns={},policy=policyReport,gate=gateReport)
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
    # Sensitivity only. Exclude a complete turn pair if either side's final
    # question appeared as an isolated user turn in any audited dialogue.
    used={r['normalizedQuestionHash'] for r in question_hits}
    exclude={r['group'] for r in rows(run/'reserved.jsonl') if sha(normal(r['question'])[0]).hex() in used}
    record['conversationExclusions']=sorted(exclude)
    if not prior:
        for folder in ('fixed71','live71'):
          sensitivity=record.setdefault('conversationSensitivity',{})[folder]={}
          for arm in ('prior','candidate','reader','app','heuristic','always','never'):
            worlds=defaultdict(list)
            for r in rows(run/folder/(arm+'.jsonl')):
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
    p.add_argument('--pretraining',action='store_true',help='Use earlier data in a preflight before collecting the new training files.')
    p.add_argument('--digest-cache',dest='digest_cache',type=Path,help='Optional private training prompt digest index, keyed by input data, user questions and code.')
    p.add_argument('--tips',type=Path)
    p.add_argument('--gate',type=Path)
    p.add_argument('--topics',type=Path)
    p.add_argument('--copy',type=Path)
    p.add_argument('--spans',type=Path)
    p.add_argument('--history',type=Path,nargs='+',help='Earlier training directories, in the order to audit.')
    report(**vars(p.parse_args()))
