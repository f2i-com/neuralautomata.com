"""Small differentiable episodes, with generated commands replacing supervision late in training."""
import torch, random
from .tokens import I,SOURCE,PERSON,FIELDS,GROUPS,WORDS
from .tasks import surface,question,say

def choices(out):
    if not out:return ['WRITE','READ','RETRACT','CLARIFY','REPLY']
    op=out[0]
    if op=='CLARIFY':return ['STOP']
    if len(out)==1:return PERSON
    if len(out)==2:return FIELDS
    if op=='READ' and out[-1] in ('trusts','helps','follows') and len(out)<8:return (*FIELDS,'STOP')
    if op=='WRITE' and len(out)==3:return GROUPS[out[-1]]
    return ['STOP']

@torch.no_grad()
def decode(m,prefixes,device,limit=9):
    # Right padding is never observed by the token being predicted.
    outs=[[] for _ in prefixes]
    for _ in range(limit):
        active=[i for i,a in enumerate(outs) if not a or a[-1]!='STOP']
        if not active:break
        rows=[prefixes[i]+[I[s] for s in outs[i]] for i in active]
        length=max(map(len,rows))
        ids=torch.tensor([x+[0]*(length-len(x)) for x in rows],device=device)
        h=m(ids)[torch.arange(len(rows),device=device),torch.tensor([len(x)-1 for x in rows],device=device)]
        logits=m.logits(h)[:,:128].float().cpu().numpy()
        for j,index in enumerate(active):
            opts=choices(outs[index])
            outs[index].append(max(opts,key=lambda s:logits[j,I[s]]))
    return outs

def commands_for_batch(m,c,n,seed,step,progress,device,condition):
    r=random.Random(step+seed*99991)
    edits=progress>=.4
    commands=[[] for _ in range(1+int(edits))]
    queries=[]; labels=[]; prompts=[]
    generated=progress>.65 and step%7==1
    for i in range(n):
        p,b,d=r.sample(PERSON,3)
        src=r.choice(SOURCE)
        f=r.choice(FIELDS)
        v=r.choice(GROUPS[f])
        cmd=['WRITE',src,p,f,v,'STOP']
        other=r.choice([q for q in GROUPS[f] if q!=v])
        target=v
        if edits:
            mode=r.randrange(4)
            if mode==0:
                extra=['WRITE',src,p,f,other,'STOP']
                target=other
            elif mode==1:
                extra=['WRITE',SOURCE[(SOURCE.index(src)+1)%4],p,f,other,'STOP']
                target='Conflict'
            elif mode==2:
                extra=['RETRACT',src,p,f,'Unknown','STOP']
                target='Unknown'
            else:extra=['WRITE',src,b,f,other,'STOP']
            commands[1].append(extra)
        elif r.random()<.2:
            cmd[2]=d
            target='Unknown'
        commands[0].append(cmd)
        queries.append(['READ',p,f,'STOP'])
        labels.append(I[target])
        if generated:
            # Query and first write are independently decoded. No answers enter the query.
            names={'Alex':cmd[2],'Blair':v,'Jo':p}
            prompts.extend([say(c,src,surface('Alex',f,'Blair' if v in PERSON else v),names),
                            say(c,src,question('Jo',[f]),names)])
    if generated:
        guesses=decode(m,prompts,device)
        for j,(w,q) in enumerate(zip(guesses[::2],guesses[1::2])):
            commands[0][j]=[w[0],commands[0][j][1],*w[1:]] if w[0]=='WRITE' else ['STOP']*6
            queries[j]=q if q[0]=='READ' and len(q)==4 else ['STOP']*4
    def tensor(rows):return torch.tensor([[I[k] for k in row] for row in rows],device=device)
    return [tensor(x) for x in commands],torch.tensor(labels,device=device),tensor(queries),0 if generated else n,'edits' if edits else 'lookup'
