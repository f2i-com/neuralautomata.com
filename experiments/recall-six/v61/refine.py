"""Exploratory second-stage curriculum. All randomness is independent of evaluation."""
import argparse, hashlib, json, math, random, sys, time, re
from pathlib import Path
import numpy as np
import torch
from torch.nn import functional as F
from train import Writer, WORK, RELEASE, HERE, TOKEN, convert, digest, collate, save, Tokenizer
from lessons import corpus, social, NAMES, VALUES, ACK, cap

CHAT=WORK/'recall5-runs/v2/data/chat-train.npy'
CHAT_HASH='9eea0682a4a0a677dbdb38d926cafaede60b7d3b306df85d903f200ffd24dc1d'
SEED=612877

def mix():
    r=random.Random(SEED)
    p=r.choice
    # The last sentence is not privileged. Sometimes the distractor even
    # supplies the same relation for a different person.
    for k,h,q,y in corpus(r,False,56500):
        if '\n' in q and k in ('path','reference','scope','roles','update'):
            prefix,question=q.split('\n')
            facts=[x+'.' for x in prefix.rstrip('.').split('. ')]
            if r.random()<.54 and len(facts)<4:
                alias=p('Valli Zorba Eris Glenna Cedric Harumi Enzo Farah Jasper Vito Winona Vanya Mildred Eloise Tariq Fernanda Jacob'.split())
                city=p(VALUES['city'])
                distractors=[f'{alias} lives in {city}.',f'{alias} has a {p(VALUES["pet"])}.',f'{alias} plays the {p(VALUES["instrument"])}.',f'{alias} is friends with {p(NAMES)}.']
                if k!='update':facts.append(p(distractors))
                else:facts.insert(0,p(distractors))
            r.shuffle(facts)
            q=' '.join(facts)+'\n'+question
        yield k,h,q,y
    for _ in range(9500):
        k=p(['colour','day','destination','room'])
        x,y=r.sample(VALUES[k],2)
        # Test polarity against the denied proposition and the active one.
        neg=r.random()<.5
        if neg:sentence=f'The {k} is not {x}.'
        else:sentence=f'The {k} is {y}.'
        askneg=r.random()<.5
        query=p([f'Is {x} ruled out?',f'Is it not {x}?']) if askneg else f'Is it {x}?'
        history=[(p([f'The {k} was changed to {y}.',f'It’s {y}, not {x}.',f'It is not {x} but {y}.']),p(ACK))]
        if r.random()<.4:history.append((p([f'Is it {y}?',f'Is {x} ruled out?']),'Yes.'))
        yield 'denial', history, sentence+'\n'+query, 'Yes.' if askneg else 'No.'
    yield from social(r,False,9500)
    # Topic changes. Ask a question using the newly introduced activity.
    interests='weaving|architecture|collecting maps|writing songs|bouldering|juggling|restoring bikes|sculpture|birdwatching|bird photography|weather|origami|growing roses|racing|sailing|travelling|theatre|art|geology|fossils|reading|skating|jazz|fashion|cooking|chess|film|puzzles|walking|rock climbing|maths|learning languages|gaming|photography|history|watching films|spending time outside|running|painting|rock music|hiking|cartoons|surfing|dancing|astronomy|cars|baking|playing the drums|snorkelling|building models|design|coffee|music|science|baseball|tennis|coding|football|comedy|camping|wildlife|space|nature|writing|sleep|landscaping|swimming|insects|trees|animals|knitting|fiction|woodwork|cycling|robots|cats|football|fishing|flowers|piano|machines|yoga|reading comics|stamps|boats|animation|trains|singing'.split('|')
    objects='lamp|cabinet|bookcase|boat|paper crane|wooden bowl|birthday cake|painting|dress|piano piece|loaf of bread|desk|poem|pair of socks|computer game|song|toy car|drawing|quilt|collage|chocolate cake|bracelet|scarf|short story|hat|bookshelf|model plane|photo album|chair|pencil case|wooden box|loaf of sourdough|guitar|garden bench|doll|jar of jam'.split('|')
    for _ in range(13000):
        old,new=r.sample(interests,2)
        hist=[('Hey!','Hi! How’s your day going?')] if r.random()<.6 else []
        if r.random()<.7:hist.append((f'I enjoy {old}.',f'How did you get into {old}?'))
        start=p(['','So, ','Actually, ','By the way, ','Hey, ','Anyway, ','Oh, ','Well, '])
        category=r.randrange(5)
        if category==0:
            q=p(['could we talk about ','what about ','can we chat about ','how about ','can we switch to '])+new+p(['?',' instead?',' for a bit?'])
            y=p([f'Sure! What interests you most about {new}?',f'Of course. What would you like to know about {new}?'])
        elif category==1:
            q=p(['I made a ','I just finished a ','I finished making a ','I finally made my first ','I’ve been working on a '])+p(objects)+'!'
            obj=q.rstrip('!').split(' first ')[-1].split(' a ')[-1]
            y=p([f'Nice! How did your {obj} turn out?',f'What was the hardest part of making your {obj}?'])
        elif category==2:
            q=p(['I’m into ','I really love ','I recently got into ','I like ','my favourite thing is ','I’m interested in '])+new+'.'
            y=p([f'What do you like about {new}?',f'How did you get interested in {new}?'])
        elif category==3:
            obj=p(objects)
            hist.append((f'I made a {obj}.',f'How did your {obj} turn out?'))
            q=p(['it went well','it looks great','I love it','better than expected','I’m happy with it','pretty well','it turned out well'])+'!'
            y=p([f'Nice! What are you planning to do with the {obj}?',f'Glad to hear it! How long did the {obj} take?'])
        else:
            pet=p(['cat','dog','kitten','puppy','rabbit','parrot'])
            name=p(NAMES)
            hist.append((f'I have a {pet}.','What’s their name?'))
            q=p(['his name is ','her name is ','I call them ','he’s called ','she’s called ','it’s ','we named him ','we call her ',''])+name+'.'
            y=p([f'What’s {name} like?', f'Tell me more about {name}!'])
        yield 'topic',hist,start+q,y

def extra():
    if digest(CHAT)!=CHAT_HASH or digest(RELEASE/'tokenizer.json')!=TOKEN:raise RuntimeError('Source changed')
    from functools import lru_cache
    tok=Tokenizer.from_file(str(RELEASE/'tokenizer.json'))
    tok.encode_special_tokens=True
    @lru_cache(80000)
    def enc(x):return tok.encode(x).ids
    rows=[]
    def add(kind,prompt,reply):
        if len(prompt)<=160 and 1<len(reply)<=96 and reply[-1]==3 and min(reply[:-1])>=5:
            rows.append((kind,prompt,reply))
    for k,h,q,a in mix():
        x=[1,*enc(q),2]
        for u,v in h[::-1]:
            turn=[1,*enc(u),2,*enc(v),3]
            if len(turn)+len(x)>160:break
            x=turn+x
        add(k,x,enc(a)+[3])
    data=np.load(CHAT,mmap_mode='r')
    # Rehearse only the earlier writer's training split. The source is the
    # project's prepared dialogue corpus, never visitor messages.
    indices=np.flatnonzero((data[:,0]==1)&(data[:,1]<96)&(data[:,2]>=10)&(data[:,2]<46))
    rng=np.random.default_rng(SEED)
    rng.shuffle(indices)
    kept=0
    bad=re.compile(r'[\[\]{}@<>]|https?:|www\.|\b(?:url|email|phone|GPT|AI|ChatGPT|language model|password|code|kill|drug|account|medical|illegal|sexual|invest|doctor|medication|attack|harm|diagnos\w*)\b|\d{4}',re.I)
    for idx in indices:
        a=data[idx]
        start,n=map(int,a[1:3]);x=a[3:3+start].tolist();y=a[3+start:3+start+n].tolist()
        if x[0]!=1 or x[-1]!=2 or y[-1]!=3:continue
        content=tok.decode(x+y)
        if bad.search(content) or content[-1:] not in ('.','!','?') or any(ord(ch)>10000 for ch in content):continue
        if not re.search(r'\b(?:I|me|my|we|our|us|you|your|mine)\b',content,re.I):continue
        add('rehearsal',x,y)
        kept+=1
        if kept==17000:break
    return rows

def main(args):
    torch.set_num_threads(5)
    torch.manual_seed(SEED)
    device=torch.device(args.device)
    cuda=device.type=='cuda'
    if cuda:torch.cuda.set_device(device)
    net=Writer()
    prev=json.loads((args.parent/'writer.json').read_text())
    saved=torch.load(args.parent/'best.pt',map_location='cpu',weights_only=True)
    assert saved['recipe']==prev['recipe'] and saved['metrics']==prev['chosen']
    net.load_state_dict(saved['model'])
    assert digest(args.parent/'recall.bin')==prev['sha256']
    out=args.out
    out.mkdir(parents=True,exist_ok=True)
    if (out/'writer.json').exists():raise ValueError('Choose a fresh output directory')
    convert(saved['model'].copy(),out/'parent-check.bin')
    assert digest(out/'parent-check.bin')==prev['sha256']
    del saved
    net.to(device)
    rows=extra()
    from collections import Counter
    spec=dict(seed=SEED,parent=prev['sha256'],rehearsal=CHAT_HASH,source=digest(Path(__file__)),
        rows=len(rows),replyTokens=sum(len(y) for _,x,y in rows),counts=dict(Counter(k for k,x,y in rows)),
        epochs=1,batch=112,rate=.000042,device=str(device))
    sha=hashlib.sha256()
    for kind,x,y in rows:sha.update(np.array(x+y,np.uint16).tobytes())
    spec['data']=sha.hexdigest()
    print(spec,flush=True)
    batches=[]
    rng=random.Random(SEED)
    rng.shuffle(rows)
    data=[(x,y) for _,x,y in rows]
    data.sort(key=lambda z:(len(z[0])+len(z[1]))//8)
    bs=spec['batch']
    batches=[data[i:i+bs] for i in range(0,len(data),bs)]
    rng.shuffle(batches)
    opt=torch.optim.AdamW(net.parameters(),lr=spec['rate'],betas=(.9,.95),weight_decay=.04,fused=cuda)
    start=time.monotonic()
    total=torch.zeros((),device=device)
    n=0
    for step,b in enumerate(batches,1):
        f=step/len(batches)
        opt.param_groups[0]['lr']=spec['rate']*min(1.,f/.06)*(.15+.425*(1+math.cos(f*math.pi)))
        x,i,j,y=[torch.from_numpy(z).to(device,non_blocking=True) for z in collate(b)]
        opt.zero_grad(set_to_none=True)
        with torch.autocast(device.type,enabled=cuda,dtype=torch.bfloat16):
            loss=F.cross_entropy(net(x,i,j),y)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(),1.)
        opt.step()
        total+=loss.detach()*len(y);n+=len(y)
        if step%100==0:print(step,len(batches),total.item()/n,round(time.monotonic()-start,1),flush=True)
    spec.update(steps=len(batches),trainNLL=total.item()/n)
    assert math.isfinite(spec['trainNLL'])
    state=net.cpu().state_dict()
    save(dict(model=state,refinement=spec),out/'refined.pt')
    convert(state,out/'recall.bin')
    prev.update(sha256=digest(out/'recall.bin'),refinement=spec)
    (out/'writer.json').write_text(json.dumps(prev,indent=2)+'\n',encoding='utf8')
    print('Exported',prev['sha256'],flush=True)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--parent',type=Path,required=True)
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--device',default='cpu')
    main(p.parse_args())
