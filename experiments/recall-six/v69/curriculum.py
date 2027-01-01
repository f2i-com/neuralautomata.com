"""Larger dialogue mix. Keep benchmark text out of writer and policy training."""
import json,sys,random,collections,shutil,argparse
from pathlib import Path
from collect import ROOT,SEED,digest,dump,stream,sha,normalized,old,encode,tokenizer
def windows(y):
    return (tuple(y[i:i+13]) for i in range(len(y)-12))
def build(a):
    from lessons69 import lesson
    rng=random.Random(SEED)
    p=a.prev
    tok=tokenizer()
    deny=set(); seen=set(); past=set(); answers=set(); grams=set()
    prior=p/'recall68-work'
    guards={'eval/reserved.jsonl':'94196514332b6ce834191f4f70e9fecb9195f6b2daec4e5518fc1bdd9ac949f4',
            'spans/challenge.jsonl':'c7b9493480673921012431633fbbca9caf1276d96734bf32e2fd4f0cce9343f7'}
    def exclude(row):
        deny.add(normalized(row['question']))
        for q,_ in row.get('history',[]):deny.add(normalized(q))
    for file,expected in guards.items():
        assert digest(a.new/file)==expected
        for row in stream(a.new/file):exclude(row)
    for file in ['eval/reserved.jsonl','topics/challenge.jsonl','copy/challenge.jsonl']:
        for row in stream(prior/file):exclude(row)
    for file in (prior/'eval/release').glob('*/app.jsonl'):
        for row in stream(file):
            if 'question' in row:exclude(row)
    for file in (prior/'eval/release').glob('*/candidate.jsonl'):
        for row in stream(file):
            if 'question' in row:exclude(row)
    def protect(z):
        if not z:return
        x,y=z
        seen.add(sha(x));answers.add(sha(y));grams.update(windows(y))
    for name in ('conv_eval','general_qa_eval','valid','test'):
        for row in stream(a.root/(name+'.jsonl')):
            if not row.get('target'):continue
            z=old.decode(row)
            if z:
                deny.add(normalized(z[1]))
                if name=='conv_eval':protect(encode(z))
    for f in (prior/'language').glob('v68-*.jsonl'):
        seen.update(bytes.fromhex(v['request']) for v in stream(f))
    dev=prior/'data/dev.jsonl'
    def users(x):
        for j,k in enumerate(x):
            if k==1:yield normalized(tok.decode(x[j+1:x.index(2,j+1)]).split('\n')[-1])
    for path in (dev,p/'recall65-work/data/dev.jsonl'):
        for x,y,g in stream(path):
            seen.add(sha(x))
            if g.startswith(('chat.','local.','prose.')):
                protect((x,y))
                if not g.startswith('prose.'):deny.update(users(x))
    for n in (65,66,67,68):
        for x,y,g in stream(p/('recall%d-work/data/train.jsonl'%n)):
            if g.startswith(('chat.','local.','prose.')):past.add(sha(x))
    print('Exclusions',len(deny),len(seen),len(grams),'previous',len(past),flush=True)
    train=[]; stats=collections.Counter()
    pool=a.new/'pool'
    for kind,limit in [('chat',101000),('prose',18000)]:
        eligible=[]
        for x,y,g in stream(pool/(kind+'.jsonl')):
            key=sha(x)
            if key in seen or sha(y) in answers or any(w in grams for w in windows(y)):continue
            if kind=='chat' and any(q in deny for q in users(x)):continue
            seen.add(key)
            pr=0 if g.startswith(('local.hf_conv_mega','local.qwen4')) else 1 if key not in past else 2
            eligible.append((pr,rng.random(),key,x,y,g))
        for _,_,key,x,y,g in sorted(eligible)[:limit]:
            stats[kind+('.prior' if key in past else '.new')]+=1
            train.append((x,y,g))
        print(kind,len(eligible),stats,flush=True)
        del eligible
    assert stats['chat.new']>20000 and len(train)>86000
    sections=collections.defaultdict(list)
    for x,y,g in stream(prior/'data/train.jsonl'):
        if g.startswith(('prose.','local.')) or sha(x) in seen or any(q in deny for q in users(x)):continue
        bucket='old' if g=='old' else 'memory' if g.startswith(('v68.copy','v68.friend','v68.city','v68.callback')) else 'new' if g.startswith('v68.') else 'earlier'
        sections[bucket].append((x,y,g))
    for k,n in dict(old=12500,memory=18500,new=4800,earlier=9500).items():
        for x,y,g in rng.sample(sections[k],min(n,len(sections[k]))):
            if sha(x) in seen:continue
            seen.add(sha(x));train.append((x,y,g))
    policy=[]
    for label,n in dict(ask=5300,suggest=6100,listen=4600,happy=4200,sad=4200,greet=1200,close=1800,neutral=5800).items():
        count=0
        for _ in range(n*12):
            h,q,ans=lesson(rng,label)
            if normalized(q) in deny or any(normalized(u) in deny for u,_ in h):continue
            marked=rng.random()<.78
            prefix='['+label+']\n' if marked else ''
            z=encode((h,prefix+q,ans))
            if not z or min(z[0])==0 or sha(z[0]) in seen:continue
            seen.add(sha(z[0]))
            train.append((*z,'v69.'+label))
            policy.append([q,label])
            count+=1
            if count==n:break
        print(label,count,flush=True)
        assert count>=n*.65
    assert len({sha(x) for x,y,g in train})==len(train)
    dest=a.out;dest.mkdir(exist_ok=False,parents=True)
    shutil.copyfile(dev,dest/'dev.jsonl')
    tally=collections.defaultdict(collections.Counter)
    with (dest/'train.jsonl').open('w',encoding='utf8',newline='\n') as out:
        for x,y,g in train:
            tally[g].update(rows=1,tokens=len(x)+len(y),supervised=len(y),multi=int(x.count(1)>1))
            out.write(json.dumps([x,y,g],separators=(',',':'))+'\n')
    with (dest/'policy.jsonl').open('w',encoding='utf8',newline='\n') as out:
        for row in policy:out.write(json.dumps(row)+'\n')
    summary=sum(tally.values(),collections.Counter())
    report=dict(seed=SEED,smoke=False,reserved=guards['eval/reserved.jsonl'],held=guards,
        source={'6.8':digest(prior/'data/train.jsonl'),'lessons69.py':digest(ROOT/'lessons69.py'),'collect.py':digest(ROOT/'collect.py'),
                'chat':digest(pool/'chat.jsonl'),'prose':digest(pool/'prose.jsonl'),'policy':digest(dest/'policy.jsonl')},
        overlap=stats,generator=digest(Path(__file__)),train=dict(sha256=digest(dest/'train.jsonl'),groups=tally,**summary),
        dev=json.loads((prior/'data/data.json').read_text())['dev'])
    assert digest(dev)==report['dev']['sha256']
    dump(dest/'data.json',report)
    print(summary,flush=True)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ('root','prev','new','out'):p.add_argument('--'+k,required=True,type=Path)
    build(p.parse_args())
