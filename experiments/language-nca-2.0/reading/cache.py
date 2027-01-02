"""Deterministic training-only vocabulary. Each row is a separate local window."""
import random
from collections import Counter
import numpy as np
from .schema import *
W=40
def fit():
    c=Counter(); phrases=Counter()
    for w in stream('train'):
        for p in w['passages']:
            a=words(p['text']);c.update(a)
            for n in (2,3,4):phrases.update(' '.join(a[i:i+n]) for i in range(len(a)-n+1))
            for t in p['turns']:c.update(words(t['question']+' '+t['text']))
    v={w:i+512 for i,(w,n) in enumerate(c.most_common(VOCAB-512)) if n>=2}
    for w,_ in phrases.most_common(VOCAB-512-len(v)):v[w]=512+len(v)
    assert len(v)==VOCAB-512
    write(RUN/'vocab.json',v)
    return v
def tags(text,start,fs,v):
    ids=[1];lab=[0]
    for m in PAT.finditer(text):
        target=0
        for f in fs:
            for field,k in [('subjectSpan',1),('objectSpan',2)]:
                span=f.get(field)
                if span and span[0]<=start+m.start()<span[1]:
                    target=k if target in (0,k) else 3
        bits=pieces(m.group().lower(),v)
        ids.extend(bits);lab.extend([target]*len(bits))
    return ids,lab
def samples(world,v,rng):
    p=rng.choice(world['passages'])
    fs=p['facts'];ts=p['turns']
    s=rng.randrange(len(p['sentences']))
    sent=p['sentences'][s];lo,hi=sent['span']
    links=[f for f in fs if f['source']['sentence']==s+1]
    x,labels=tags(p['text'][lo:hi],lo,links,v)
    local=words(p['text'][lo:hi])
    phrases=[v[z] for n in (4,3,2) for i in range(len(local)-n+1) if (z:=' '.join(local[i:i+n])) in v]
    x.extend(phrases[:max(0,min(6,W-len(x)))])
    if s:
        a,b=p['sentences'][s-1]['span']
        x+= ([7]+encode(p['text'][a:b],v)[-12:])[:max(0,W-len(x))]
    # Prefer context turns and keep the immediately preceding question.
    i=rng.choice([i for i,q in enumerate(ts) if q['context']] or [0]) if rng.random()<.4 else rng.randrange(len(ts))
    t=ts[i]
    prev=ts[i-1]['question'] if i else ''
    q=query_input(t['question'],v,prev)
    f=rng.choice(fs)
    a,b=f['source']['span']
    ref=f['relation'] if rng.random()<.5 else rng.choice(REL[1:])
    evidence=[3,32+relation(ref)]+encode(p['text'][a:b],v)
    yes=any(g['relation']==ref and g['source']['sentence']==f['source']['sentence'] and g.get('status')=='asserted' for g in fs)
    f2=rng.choice([g for g in fs if g.get('status')=='asserted'] or fs)
    slots=rng.sample(range(256),min(24,len(fs)))
    grid=[[slot,*features(g['subjectName'],g['relation'],g['value'],g.get('status','asserted'))] for slot,g in zip(slots,fs)]
    match=[slot for slot,g in zip(slots,fs) if g['subjectName']==f2['subjectName'] and g['relation']==f2['relation'] and g['status']=='asserted']
    return [x,q,evidence,plan_input(t['action'],t['relation'])],labels,[relation(g['relation']) for g in links],[
        relation(t['relation']),ACT.index(t['action']),ref_label(t),int(yes),match[-1] if match else -1],grid,features(f2['subjectName'],f2['relation'])
def build(split,v,n,path):
    rng=random.Random(2100)
    arr=dict(x=np.zeros((n,4,W),np.int16),sp=np.full((n,W),-1,np.int8),rels=np.zeros((n,len(REL)),np.int8),
             y=np.zeros((n,5),np.int16),grid=np.zeros((n,24,6),np.int16),query=np.zeros((n,5),np.int16))
    clipped=0
    for i,w in enumerate(stream(split,n)):
        xs,lab,rels,y,g,q=samples(w,v,rng)
        for j,x in enumerate(xs):
            arr['x'][i,j,:min(W,len(x))]=x[:W]
            clipped+=int(len(x)>W)
        arr['sp'][i,:min(W,len(lab))]=lab[:W]
        arr['rels'][i,rels]=1
        arr['y'][i]=y
        arr['grid'][i,:len(g)]=g
        arr['query'][i]=q
    assert i+1==n
    np.savez(path,**arr)
    return dict(count=n,clipped=clipped,tokens=int(np.count_nonzero(arr['x']))+2*n,sha=sha(path))
def run():
    meta=read(DATA/'manifest.json')
    for k in ('train','dev','test'):assert meta['splits'][k]['sha256']==sha(DATA/(k+'.jsonl'))
    v=fit()
    d={k:build(k,v,n,RUN/(k+'.npz')) for k,n in [('train',20000),('dev',1000)]}
    d.update(vocab=sha(RUN/'vocab.json'),manifest=sha(DATA/'manifest.json'),words=len(v))
    write(RUN/'streams.json',d)
    print(d)
if __name__=='__main__':run()
