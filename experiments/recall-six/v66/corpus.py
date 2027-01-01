"""Recall 6.6 local-only corpus. Decode original BPE shards before re-tokenizing.
Never include these generated token rows in a site, app, report or source archive.
"""
from pathlib import Path
import sys,hashlib,random,json,re,argparse,time,collections
import numpy as np
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v65'))
import data65 as old
from adapt import enc,encode,development,pairs,tokenizer,sha
SEED=660713
def digest(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def dump(path,x):path.write_text(json.dumps(x,sort_keys=True,indent=2)+'\n',encoding='utf8',newline='\n')
def normalized(s):
    return old.norm(s)
def stream(path):
    yield from old.lines(path)
RESERVE=re.compile(r'\b(?:lettering|calligraphy|ukulele|quilting|origami|juggling|embroidery|kayaking|woodwork|beekeeping|metalwork|archery|fencing|croquet|marbling|crochet|belen|ludek|aniko|martins|pierfranco|malin|ruta|cecily|vasiliy|livia|brynna|sylvie|renata|jelena|olav|xenia)\b')
EXCLUDE=re.compile(r'\b(?:street|phone|mobile|contact me|my school|ip address|bank account|my client|i am an|diagnosis|suicide|therapy|military|weapon|racist|dead|assault|proxy|ammunition|ignition|terrorism|sexual|explicit|personal information|abusive|fraud|abortion|dataset|language model|transcript|attacks?|abduction|violence|alcohol|pharmaceutical|bioweapon|malicious|illicit|lethal|narcotic|malware|ransomware|killing|gambling|jailbreak|as an ai|step-by-step|antibiotics|bacteria|explosive|chemical|pathogen|virus|opioid|unauthori[sz]ed|api key|medical advice|as a language|as an assistant)\b|[\x00-\x08\|\*\#~]|(?:\d[. -]?){5,}',re.I)
def banned(s):
    return old.BAN.search(s) or EXCLUDE.search(s) or old.RESERVED.search(s.casefold()) or RESERVE.search(s.casefold())
def social(r):
    p=r.choice
    topics=list(old.TOPICS)
    while True:
        item,alt=r.sample(topics,2)
        h=[(p(['I spent my day on','I’m learning about','I wanted to get better at','I’ve been doing some','We tried','I had a setback with'])+' '+item+'.',p(['I see.','Okay.','How did that go?','Tell me more.']))]
        if r.random()<.55:h.append((p(['Can I vent?','I’m not looking for ideas yet.','No advice for now.']),p(['I hear you.','I’m listening.','Take your time.'])))
        exit_turn=(p(['I’d better go.','Right, I’m off.','Got to run, bye.','Time to go.','I’m done for today.','That’s it for me.','I should head out.','I need to leave.','See you next time.','Bye for now!','Catch you later.','Thanks, I’ll go now.']),p(['Bye for now!','See you later.','Take care. Talk soon!','Thanks for chatting. Bye!','See you next time!']))
        listen=(p(['Can you listen?','Let me say this first.','No tips, please.','I just want someone to hear me.','Please hear me out.','No questions or ideas.']),p(['I’m here. Go ahead.','I’m listening.','Take your time. I hear you.','Go on. I’m here.','I hear you.']))
        advice=(p(['Actually, a single tip would help.','What’s one thing I can try?','Any advice now?','Can you offer an idea?']), 'For '+item+', '+old.TOPICS[item]+'.')
        switch=('I’d like to talk about '+alt+' now.', 'What do you like about '+alt+'?')
        ask=(p(['Ask about my progress.','Go on, ask me something about it.','You can ask now.']),'What do you like about '+item+'?')
        choices=dict(listen=listen,close=exit_turn,advise=advice,switch=switch,ask=ask)
        def one(k):
            q,a=choices[k]
            return h,'['+k+']\n'+q,a
        yield [one('close'),one(p(['listen','listen','switch','advise','ask']))]
def load_guards(a):
    deny=set(); exact=set()
    for f in [a.reserved,a.prev/'eval/guarded/reserved.jsonl',a.prev/'eval/guarded/challenge.jsonl']:
        for r in stream(f):deny.add(normalized(r['question']))
    for scope in ('legacy','live','reserved','fresh','routed'):
        for f in (a.prev/'eval/guarded'/scope).glob('*.jsonl'):
            if not f.stem.startswith('v6'):continue
            for row in stream(f):
                if 'ids' in row:exact.add(sha(row['ids']))
    for name in ('conv_eval','general_qa_eval','valid','test'):
        for r in stream(a.root/(name+'.jsonl')):
            z=old.decode(r)
            if z:deny.add(normalized(z[1]))
    for split in ('train','dev'):
        for x,y,g in stream(a.prev/('data/'+split+'.jsonl')):
            if g.startswith('chat.'):
                exact.add(sha(x))
                deny.add(normalized(tokenizer().decode(x[len(x)-x[::-1].index(1):-1])))
    return deny,exact
def shards(a):
    p=a.root/'pretrain_shards'
    vocab=json.loads((a.root/'tokenizer_v4.json').read_text())['vocab']
    assert vocab[2]=='[EOS]' and vocab[4]=='[USER]'
    return p,vocab
def conversations(a):
    for file,allowed in old.FILES.items():
        for r in stream(a.root/(file+'.jsonl')):
            if r['split']!='train' or r.get('category')!='chat' or not r['source'].startswith(allowed):continue
            triplet=old.decode(r)
            if triplet:yield 'local.'+file,triplet
    p,v=shards(a)
    idx=np.load(p/'conv_pairs.idx.npy',allow_pickle=False)
    data=np.memmap(p/'conv_pairs.bin',dtype='<u2',mode='r')
    assert idx[-1].sum()==len(data)
    for i,k,m in idx:
        if data[i+k+m-1]!=2:continue # truncated answers have no closing marker
        ask=data[i:i+k].tolist()
        if 4 not in ask:continue
        pr=''.join(map(v.__getitem__,ask[ask.index(4):]))
        ans=''.join(map(v.__getitem__,data[i+k:i+k+m-1].tolist()))
        row=old.decode(dict(prompt=pr,target=ans))
        if row:yield 'local.shard',row
def chats(a,deny,exact,size):
    rng=random.Random(SEED); pool=[];seen=set()
    for group,(history,q,answer) in conversations(a):
        if not(2<=len(q)<=235 and 4<=len(answer)<=300 and answer[-1] in '!.?…' and answer.count('?')<=1):continue
        text=q+' '+answer+' '+' '.join(x for h in history for x in h)
        if len(text)>750 or banned(text) or not re.search('[a-zA-Z]',q):continue
        key=normalized(q)
        if not key or key in seen or key in deny or any(normalized(t[0]) in deny for t in history):continue
        z=encode((history,q,answer))
        if not z or sha(z[0]) in exact or min(z[0])==0 or len(z[0])+len(z[1])>180:continue
        seen.add(key);pool.append((*z,group))
    rng.shuffle(pool)
    print('Eligible distinct chats',len(pool),flush=True)
    return pool[:size]
def passages(a,source,size):
    root,v=shards(a)
    arr=np.memmap(root/('doc_'+source+'.bin'),mode='r',dtype='<u2')
    ends=np.flatnonzero(arr==2)
    rng=random.Random(SEED+len(source))
    order=list(range(len(ends)));rng.shuffle(order)
    used=set();seen=set()
    for k in order:
        start=int(ends[k-1]+1) if k else 0
        end=int(ends[k])
        if end-start<94:continue
        # At most one paragraph per source document. Start on a sentence boundary.
        pos=rng.randint(start,max(start,end-250))
        s=''.join(map(v.__getitem__,arr[pos:min(pos+450,end)].tolist()))
        blocks=re.split(r'(?<=[.?!])\s+',re.sub(r'\s+',' ',s))
        parts=[]
        for sentence in blocks[1:-1]:
            if len(sentence)<25 or len(sentence)>470 or not sentence[0].isupper() or banned(sentence) or len(re.findall('[a-zA-Z]',sentence))<len(sentence)*.57:
                parts=[];continue
            parts.append(sentence)
            if len(' '.join(parts))<246:continue
            paragraph=' '.join(parts);key=normalized(paragraph[:100])
            if key in seen:break
            ids=tokenizer().encode(paragraph).ids
            if len(ids)>144:
                parts=parts[1:];continue
            if len(ids)<74 or min(ids)<5:continue
            seen.add(key);used.add(k)
            # Next-token training. No role markup or false dialogue boundaries.
            yield ids[:8],ids[8:],'prose.'+source
            break
        if len(used)>=size:return
def build(a):
    t=time.monotonic()
    a.out.mkdir(exist_ok=False,parents=True)
    deny,exact=load_guards(a)
    reserve={normalized(r['question']) for r in stream(a.reserved)}
    tiny=a.smoke
    dev=[(x,y,g) for g,(x,y),r in development(tiny,SEED+71)]
    exact.update(sha(x) for x,y,g in dev)
    ndev=16 if tiny else 512
    chat=chats(a,deny,exact,(256 if tiny else 94000)+ndev)
    assert len(chat)>ndev
    dev.extend(chat[:ndev]);train=chat[ndev:]
    print('Training chat rows',len(train),round(time.monotonic()-t,1),flush=True)
    for source in ('cosmo','fineweb'):
        corpus=list(passages(a,source,(112 if tiny else 32000)+ndev))
        dev+=corpus[:ndev];train+=corpus[ndev:]
        print(source,len(corpus),round(time.monotonic()-t,1),flush=True)
    exact.update(sha(x) for x,y,g in dev)
    train=[row for row in train if sha(row[0]) not in exact]
    rng=random.Random(SEED)
    for name,n in dict(old=27000,entity=5200,intent=3600,story=8000,topic=4600,contrast=7500,accent=2100).items():
        gen=social(rng) if name=='contrast' else old.extra(rng,name=='accent') if name in ('topic','accent') else pairs(name,rng)
        for _ in range(48 if tiny else n):
            for attempt in range(300):
                duo=next(gen)
                if any(RESERVE.search(str(z[:2]).casefold()) or normalized(z[1].split('\n')[-1]) in reserve for z in duo):continue
                items=[encode(z) for z in duo]
                if any(not z or sha(z[0]) in exact for z in items):continue
                train.extend((*z,name) for z in items);break
            else:raise RuntimeError('exclusion exhaustion '+name)
    allfiles=[a.root/(f+'.jsonl') for f in old.FILES]+[a.root/'tokenizer_v4.json']
    allfiles.extend(a.root/'pretrain_shards'/f for f in ['doc_cosmo.bin','doc_fineweb.bin','conv_pairs.idx.npy','conv_pairs.bin'])
    report=dict(seed=SEED,smoke=tiny,reserved=digest(a.reserved),source={p.name:digest(p) for p in allfiles},generator=digest(Path(__file__)))
    for split,rows in [('train',train),('dev',dev)]:
        path=a.out/(split+'.jsonl')
        stats=collections.defaultdict(lambda:collections.Counter())
        with path.open('w',encoding='utf8',newline='\n') as f:
            for x,y,g in rows:
                stats[g].update(rows=1,tokens=len(x)+len(y),supervised=len(y))
                f.write(json.dumps([x,y,g],separators=(',',':'))+'\n')
        report[split]=dict(sha256=digest(path),groups=stats,**sum(stats.values(),collections.Counter()))
        print(split,len(rows),report[split]['tokens'],report[split]['supervised'],flush=True)
    report['seconds']=time.monotonic()-t
    dump(a.out/'data.json',report)
if __name__=='__main__':
    cli=argparse.ArgumentParser()
    for k in ['root','prev','out','reserved']:cli.add_argument('--'+k,required=True,type=Path)
    cli.add_argument('--smoke',action='store_true')
    build(cli.parse_args())
