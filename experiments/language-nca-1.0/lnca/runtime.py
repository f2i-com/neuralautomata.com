"""Frozen language inference. Model never receives an expected value or previous sentence."""
from pathlib import Path
import json
import torch
from .tokens import Codec,tokenizer,I,WORDS,GROUPS,PERSON,SOURCE,FIELDS
from .grid import decode
from .tasks import say,reply,render_prompt
from .model import Model
from .train import digest
from .store import Store

def load(folder,device='cpu',phase=4):
    path=Path(folder)/f'phase{phase}.pt'
    info=json.loads((path.parent/'complete.json').read_text())
    assert digest(path)==info['history'][phase-1]['sha256']
    data=torch.load(path,map_location='cpu',weights_only=True)
    model=Model(data['config']['size'])
    model.load_state_dict(data['weights'])
    return model.eval().requires_grad_(False).to(device)

def command(event):
    op,source,person,field,value=event
    return [I[t] for t in [op,source,person,field,value,'STOP']]

def parse_action(src,tokens):
    if tokens[-1:]!=['STOP']:return None
    if tokens[0]=='WRITE' and len(tokens)==5:return ('WRITE',src,*tokens[1:4])
    if tokens[0]=='RETRACT' and len(tokens)==4:return ('RETRACT',src,*tokens[1:3],'Unknown')
    return None

def parse_query(tokens):
    if tokens[0]=='READ' and 4<=len(tokens)<=9 and tokens[-1]=='STOP':return tokens[1],tokens[2:-1]
    return None

def exact(events):
    s=Store()
    for op,source,person,field,val in events:
        if op=='WRITE':s.write(source,person,field,val)
        else:s.retract(source,person,field)
    return s

class Reader:
    def __init__(self,m,codec=None):
        self.m=m
        self.c=codec or Codec(tokenizer())
        self.device=next(m.parameters()).device
    def tensor(self,rows):
        return torch.tensor(rows,device=self.device,dtype=torch.long)
    def interpret(self,records):
        if any(len(s)>300 for src,s,names in records):raise ValueError('Too long')
        seq=[say(self.c,src,s,names) for src,s,names in records]
        if any(len(row)>490 for row in seq):raise ValueError('Too many tokens')
        return decode(self.m,seq,self.device)
    @torch.inference_mode()
    def draft(self,rows):
        if not rows:return []
        prompts=self.tensor([render_prompt(*row) for row in rows])
        all_ids=[]
        for _ in range(15):
            next_id=self.m.logits(self.m(prompts)[:,-1]).argmax(-1)
            all_ids.append(next_id)
            prompts=torch.cat((prompts,next_id[:,None]),1)
            if torch.stack(all_ids,1).eq(I['STOP']).any(1).all():break
        return torch.stack(all_ids,1).cpu().tolist()
    @torch.inference_mode()
    def write(self,events,ticks=7,frames=None,block=False):
        n=len(events)
        state=torch.zeros(n,4,4,32,device=self.device)
        for j in range(max(map(len,events),default=0)):
            idx=[k for k,e in enumerate(events) if j<len(e)]
            cmd=self.tensor([command(events[k][j]) for k in idx])
            state[idx]=self.m.step(state[idx],self.m(cmd)[:,-1],ticks,frames,block)
        return state
    @torch.inference_mode()
    def trace(self,state,plans,ticks=7,frames=None,block=False,origin=False,corner='far'):
        trace=[[] for _ in plans]
        x=state.clone()
        for step in range(6):
            idx=[]; rows=[]
            for k,plan in enumerate(plans):
                if not plan or step>=len(plan[1]):continue
                if step and trace[k][-1]['value'] not in PERSON:continue
                p=plan[0] if not step or origin else trace[k][-1]['value']
                idx.append(k)
                rows.append([I['READ'],I[p],I[plan[1][step]],I['STOP']])
            if not rows:break
            q=self.tensor(rows)
            x[idx]=self.m.step(x[idx],self.m(q)[:,-1],ticks,frames,block)
            obs=torch.nn.functional.pad(q,(0,1),value=I['OBS'])
            pos=3 if corner=='far' else 0
            logits=self.m.logits(self.m(obs,x[idx,pos,pos])[:,-1])[:,:128].cpu().numpy()
            for j,k in enumerate(idx):
                person,field=map(WORDS.__getitem__,rows[j][1:3])
                val=max((*GROUPS[field],'Unknown','Conflict'),key=lambda key:logits[j,I[key]])
                trace[k].append(dict(person=person,field=field,value=val,sources=[]))
        return trace

def names_for_demo(subject='Lance',target='Alice'):
    return {subject:'P7',target:'P2'}

def demo(r,city='Perth',disputed=False,ticks=7):
    names=names_for_demo()
    rows=[('S0','Lance trusts Alice.',names)]
    if city:rows.append(('S0',f'Alice lives in {city}.',names))
    if disputed:rows.append(('S1','Alice lives in Sydney.',names))
    outputs=r.interpret(rows)
    events=[e for row,act in zip(rows,outputs) if (e:=parse_action(row[0],act))]
    store=exact(events)
    frames=[]
    state=r.write([events],ticks,frames)
    q=r.interpret([('S0','Where does the person Lance trusts live?',names)])[0]
    plan=parse_query(q)
    a=store.trace(*plan) if plan else []
    b=r.trace(state,[plan],ticks,frames)[0]
    return dict(commands=outputs,plan=q,exact=a,grid=b,frames=[f.cpu().flatten().tolist() for f in frames],
                digest=store.digest())
