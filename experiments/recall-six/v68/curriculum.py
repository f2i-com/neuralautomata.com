"""Build a reproducible local curriculum. Earlier and new evaluations are input exclusions only."""
import argparse,sys,random,re,collections,shutil,json
from pathlib import Path
from lessons68 import dialogues,exact
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'v66'))
from corpus import digest,dump,stream,normalized,encode,tokenizer,sha
SEED=68173
def build(a):
    r=random.Random(SEED)
    tok=tokenizer()
    deny=set()
    reserve={'eval/reserved.jsonl':'97276f74ea38864d3ce67a71daa92f95d8e1d7b310dd80b4fec7854575f6292b',
             'topics/challenge.jsonl':'7b9204f7bb722a38f893d19c06e14ef15b64e5e399279a92fe6a9b8bdd1d3e47',
             'copy/challenge.jsonl':'d9b2ff31759e15592fb9fa2580d88a1170aeaa1c9c914007bdf445ba6c0276ba'}
    for k,h in reserve.items():
        assert digest(a.new/k)==h
        for row in stream(a.new/k):
            deny.add(normalized(row['question']))
            for q,_ in row['history']:deny.add(normalized(q))
    for folder in ('legacy','live','reserved','held','fresh','routed','contrast'):
        for row in stream(a.prior/'eval/release'/folder/'candidate.jsonl'):deny.add(normalized(row['question']))
    for row in stream(a.prior/'evidence/challenge.jsonl'):deny.add(normalized(row['question']))
    def user(s):return normalized(s.split('\n')[-1])
    def questions(x):
        for i,k in enumerate(x):
            if k==1:yield user(tok.decode(x[i+1:x.index(2,i+1)]))
    dev=a.prior/'data/dev.jsonl'
    avoid=set()
    for x,y,g in stream(dev):
        avoid.add(sha(x))
        if g.startswith('local.'):deny.update(questions(x))
    for group in ['chat102','prior384','conversation','prose.fineweb','prose.cosmo']:
        avoid.update(bytes.fromhex(row['request']) for row in stream(a.prior/'language'/('adapted-'+group+'.jsonl')))
    src=a.prior/'data/train.jsonl'
    assert digest(src)=='76bc3a99ecf733cad56481bf1058caf929e3d7ab40d313a748d68fc9197c1394'
    train=[]
    used=set(avoid)
    # Stratify rehearsal. Preserve diverse real conversational turns and proof formats.
    pools=collections.defaultdict(list)
    for x,y,g in stream(src):
        if sha(x) in avoid:continue
        if not g.startswith('prose.') and any(s in deny for s in questions(x)):continue
        used.add(sha(x))
        bucket='old' if g=='old' else 'local' if g.startswith('local.') else 'prose' if g.startswith('prose.') else 'prior' if g.startswith('new.') else 'other'
        pools[bucket].append((x,y,g))
    for k,n in dict(old=12500,prior=9800,other=6200,local=14750,prose=3850).items():
        batch=pools[k];print(k,len(batch),flush=True)
        train.extend(r.sample(batch,min(n,len(batch))))
    for name,n in dict(introduce=3800,detail=2900,high=4100,low=4100,switch=2800,invite=2400,listening=1400,
                          noRepeat=4500,callback=6200,greet=1050,leave=3400,copy=13500,city=3800,friend=3800).items():
        fn=exact if name in ('copy','leave','city','friend','greet') else dialogues
        for i in range(n):
            for _ in range(250):
                h,q,ans=fn(r,name)
                if user(q) in deny or any(user(t) in deny for t,_ in h):continue
                z=encode((h,q,ans))
                if not z or min(z[0])==0:continue
                key=sha(z[0])
                if key in used:continue
                used.add(key);train.append((*z,'v68.'+name));break
            else:raise ValueError(('exhausted',name,i))
        print(name,n,flush=True)
    a.out.mkdir(exist_ok=False,parents=True)
    shutil.copyfile(dev,a.out/'dev.jsonl')
    dest=a.out/'train.jsonl';stats=collections.defaultdict(collections.Counter)
    with dest.open('w',encoding='utf8',newline='\n') as f:
        for x,y,g in train:
            stats[g].update(rows=1,tokens=len(x)+len(y),supervised=len(y),multi=int(x.count(1)>1))
            f.write(json.dumps([x,y,g],separators=(',',':'))+'\n')
    report=dict(seed=SEED,smoke=False,reserved=reserve['eval/reserved.jsonl'],held=reserve,
             source={'6.7':digest(src),'lessons68.py':digest(ROOT/'lessons68.py')},generator=digest(Path(__file__)),
             train=dict(sha256=digest(dest),groups=stats,**sum(stats.values(),collections.Counter())),
             dev=json.loads((a.prior/'data/data.json').read_text())['dev'])
    assert digest(dev)==report['dev']['sha256']
    dump(a.out/'data.json',report)
    print(sum(stats.values(),collections.Counter()))
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ('prior','new','out'):p.add_argument('--'+k,required=True,type=Path)
    build(p.parse_args())
