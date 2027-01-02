"""Synthetic policy experiment. No inputs from the reader, kit, chat logs or imported books."""
from pathlib import Path
import torch,random,json,hashlib,re,math,time,sys,statistics,itertools
from torch import nn
from torch.nn import functional as F
from functools import lru_cache
root=Path(__file__).resolve().parent
out=root/'results'
out.mkdir(exist_ok=True)
device='cuda' if torch.cuda.is_available() else 'cpu'
labels='greet celebrate clarify empathise advise answer abstain acknowledge close correct teach joke'.split()
intents='greeting news request advice venting statement ending correction teaching joking resume'.split()
W=96
def put(name,obj):
 (out/name).write_text(json.dumps(obj,indent=2,ensure_ascii=False)+'\n',encoding='utf8',newline='\n')
@lru_cache(None)
def features(text):
 dense=[0.]*(W-6)
 for term in re.findall('[a-z0-9]+',text.lower()):
  h=2166136261
  for c in term:h=((h^ord(c))*16777619)&0xffffffff
  dense[h%len(dense)]=1 if h&0x80000000 else -1
 return dense
# Each pair shares its last utterance and intervening dialogue. The requests differ.
themes=[
 ('news','celebrate','clarify',['cheer when I make progress','celebrate the result with me','let me enjoy the win','hype me up if I improve'],['ask which test failed','ask me what changed','check which step failed','ask which part succeeded'],
  ['I got nine out of ten','it worked','I got a new result','the run is done']),
 ('news','acknowledge','clarify',['keep replies brief without questions','a simple acknowledgement is fine','just acknowledge it','no questions please'],['ask me which build it was','ask exactly which file','ask what I meant','check which one I mean'],
  ['it opened','I saw it again','that one worked','it is here']),
 ('venting','empathise','advise',['just listen and let me vent','no advice, I need to vent','just hear me out','I want sympathy today'],['give me one suggestion','I would like one check','suggest a quick recovery step','offer a helpful tip'],
  ['the build failed','my file disappeared','the project stalled','the save is gone']),
 ('ending','close','clarify',['end the chat when I thank you','no more questions tonight','let us stop after this','say goodbye at the end'],['ask which book is next','ask me which topic to try','ask what comes next','ask for the next title'],
  ['thanks','thank you so much','cheers','thanks heaps']),
 ('request','answer','abstain',['I chose orange','Nadia lives in Oslo','I called the demo River','Fia completed it'],['I might choose orange','Nadia might live in Oslo','we might call it River','Fia offered to do it'],
  ['who chose orange','where does Nadia live','what was the name','who completed it']),
 ('statement','celebrate','acknowledge',['please celebrate progress','give me a cheer','cheer for me today','we can celebrate later'],['keep this neutral','acknowledge without applause','just acknowledge this please','simple acknowledgement only'],
  ['the job finished','the goal is met','I did it','we are done'])]
# Independent, paired variants. A family is a distinct situation, not a new intent label.
tests=[
 [('Celebrate if I manage this','Ask what broke if anything slipped','The numbers came through'),
 ('I want a cheer for finishing','I need you to ask which test slipped','I got 9 points'),
 ('Let me celebrate a good score','Ask me which check stopped','The report came back'),
 ('Time for applause if it builds','Clarify the failing step with me','It finally ran')],
 [('Acknowledge and move on','Please ask which archive','I found that copy'),
 ('Skip the questions this round','Ask whether I mean reading or loading','Success at last'),
 ('Just a nod will do','Ask which account I mean','That is the one'),
 ('Keep it short and no followup','Ask for the project name','The app opened')],
 [('I am venting, please listen','Suggest one backup check','My work vanished'),
 ('No fixes, I want to vent','Give me a first troubleshooting idea','The page locked up'),
 ('All I want is sympathy','Offer advice for the disk issue','A drive dropped out'),
 ('I only need an ear','Recommend one thing to check','The session died')],
 [('Let us finish for tonight','When I sign off ask what book follows','Many thanks'),
 ('Say goodbye if I thank you','Ask which writer is next','Much appreciated'),
 ('Time to close after this','Ask what to read next','Thanks mate'),
 ('Wrap this up please','Ask what comes after the break','Ta for helping')],
 [('Paz lives in Rome','Paz may live in Rome','Where is Paz based'),
 ('Rae finished the task','Rae only planned to finish it','Who finished the task'),
 ('I named the project Sundial','I might name the project Sundial','What did I name the project'),
 ('Sam chose blue','Sam considered blue','Who picked blue')],
 [('Celebrate when the door opens','Please just acknowledge the update','The latch opened'),
 ('Give me a high five later','Keep the tone neutral','It boots now'),
 ('We can cheer for the release','No celebration today','The release is out'),
 ('I need some applause','Just a nod please','The patch landed')]]
fill=['The folder is local','I have a cup of tea','I am back','Checking the log','Taking a break','Let us stay on task','Keep that in mind','There are two folders','One moment','The room is quiet','That was a detour']
def dialogue(r,i,side,split,example=None,length=None):
 intent,a,b,aa,bb,ends=themes[i]
 j=r.randrange(4)
 if example:
  aa,bb,end=example
  lead=[aa,bb][side]
 else:
  lead=(aa,bb)[side][j]
  end=ends[j if i==4 else r.randrange(4)]
  lead=r.choice(['For this turn, ','My request is ','Remember, ','Right now, ','Please note, '])+lead if split=='train' else 'For later today, '+lead
 n=length or r.randint(4,20)
 h=[(0,lead)]+[(1 if j%2 else 0,r.choice(fill)) for j in range(1,n-1)]+[(0,end)]
 return h,labels.index((a,b)[side]),intents.index(intent)
def dataset(n,split):
 r=random.Random({'train':2611,'dev':2623,'test':2647}[split])
 if split!='test':return [dialogue(r,r.randrange(len(themes)),r.randrange(2),split) for _ in range(n)]
 data=[]
 for i,group in enumerate(tests):
  for j,item in enumerate(group):
   for turns in [4,10,20]:
    seed=r.randrange(1<<30)
    for side in [0,1]:data.append(dialogue(random.Random(seed),i,side,'test',item,turns))
 return data
def tensor(data):
 rows=[]; truth=[]
 for seq,a,b in data:
  # Ordered turn chunks, padded on the left. Carry the opening request and most recent 15 turns.
  if len(seq)>16:seq=seq[:1]+seq[-15:]
  row=[([0.]*W)]*(16-len(seq))
  for i,(role,t) in enumerate(seq):
   row.append(features(t)+[role,int(i==0),int(i==len(seq)-1),.5,.5,.5])
  rows.append(row);truth.append([a,b,int(a==2)])
 return torch.tensor(rows,device=device),torch.tensor(truth,device=device)
D=len(labels)+len(intents)+2
class GRU(nn.Module):
 def __init__(self):
  super().__init__();self.r=nn.GRU(W,34,batch_first=True);self.o=nn.Linear(34,D)
 def forward(self,x,steps=2,control=''):
  return self.o(self.r(x)[1][0])
class Grid(nn.Module):
 def __init__(self):
  super().__init__()
  self.write=nn.Linear(W,32);self.location=nn.Parameter(torch.zeros(64))
  self.cell=nn.Sequential(nn.Linear(128,48),nn.Tanh(),nn.Linear(48,64))
  self.att=nn.Linear(32,1);self.o=nn.Linear(64,D)
  with torch.no_grad():
   self.location.normal_(0,1)
 def forward(self,x,steps=2,control=''):
  h=x.new_zeros(len(x),8,8,32)
  loc=self.location.sigmoid().view(1,8,8,1)
  writes=self.write(x).tanh()
  for j in range(x.shape[1]):
   if control=='reset':h=h*0
   u=h+loc*writes[:,j,None,None,:]
   for _ in range(steps):
    if control=='local':
     features=torch.cat((u,u,u,u),-1)
    else:
     l,r,t,b=u.roll(1,2),u.roll(-1,2),u.roll(1,1),u.roll(-1,1)
     features=torch.cat([u,r-l,b-t,(l+r+t+b)/4],-1)
    d,g=self.cell(features).chunk(2,dim=-1)
    u=u+.3*d.tanh()*g.sigmoid()
   h=torch.where(x[:,j].abs().sum(1).view(-1,1,1,1)>0,u.clamp(-4,4),h)
   if control=='shuffle':h=h.reshape(len(x),64,32).roll(13,1).reshape(len(x),8,8,32)
  v=h.reshape(len(x),64,32)
  return self.o(torch.cat([v.mean(1),(v*self.att(v).softmax(1)).sum(1)],1))
def heads(z):return z.split([len(labels),len(intents),2],-1)
def stats(z,y):
 a,i,q=[m.argmax(1) for m in heads(z)]
 hit=a==y[:,0]
 f=[]
 for k in y[:,1].unique():
  f.append(float((2*((i==k)&(y[:,1]==k)).sum())/((i==k).sum()+(y[:,1]==k).sum())))
 return dict(n=len(z),correct=int(hit.sum()),pairs=int(hit.view(-1,2).all(1).sum()),intent_f1=round(statistics.mean(f),4),
  question=int((q==y[:,2]).sum()),unwanted=int(((q==1)&(y[:,2]==0)).sum()),advice=int(((a==labels.index('advise'))&(y[:,0]!=labels.index('advise'))).sum()),
  predictions=a.tolist())
def main():
 torch.set_num_threads(4);torch.set_float32_matmul_precision('high')
 train=dataset(10000,'train');dev=dataset(480,'dev');test=dataset(144,'test')
 assert not set(h[-1][1] for h,_,_ in train)&set(h[-1][1] for h,_,_ in test)
 put('challenge.json',[dict(history=[dict(role='assistant' if r else 'user',text=t) for r,t in x[:-1]],message=x[-1][1],gold=labels[a],intent=intents[b],family=i//6) for i,(x,a,b) in enumerate(test)])
 X,Y=tensor(train);V,T=tensor(dev);H,U=tensor(test)
 results={};models=dict(labels=labels,intents=intents,width=W,models={})
 for seed in (11,23,47):
  for kind in ('context','last','grid','local'):
   torch.manual_seed(seed)
   if device=='cuda':torch.cuda.reset_peak_memory_stats()
   net=(GRU() if kind in ('last','context') else Grid()).to(device)
   opt=torch.optim.AdamW(net.parameters(),lr=.007 if kind in ('context','last') else .004)
   mode='local' if kind=='local' else ''
   begin=time.perf_counter()
   def run(x,steps=2,control=mode):return net(x[:,-1:] if kind=='last' else x,steps,control)
   best=-1
   for epoch in range(2):
    for idx in torch.randperm(len(X),device=device).split(128):
     z=run(X[idx]);v=Y[idx]
     loss=sum(F.cross_entropy(h,v[:,j]) for j,h in enumerate(heads(z)))
     opt.zero_grad();loss.backward();nn.utils.clip_grad_norm_(net.parameters(),1.);opt.step()
    with torch.no_grad():
     score=int((heads(run(V))[0].argmax(1)==T[:,0]).sum())
     if score>best:best=score;state={k:v.detach().cpu().clone() for k,v in net.state_dict().items()}
   net.load_state_dict(state)
   with torch.no_grad():
    info=dict(seed=seed,model=kind,validation=best,parameters=sum(p.numel() for p in net.parameters()),train_seconds=round(time.perf_counter()-begin,2),
     state_bytes=(8192 if kind in ('grid','local') else 136),device=torch.cuda.get_device_name() if device=='cuda' else device,peak_bytes=torch.cuda.max_memory_allocated() if device=='cuda' else None)
    z=run(H);info.update(stats(z,U))
    if kind=='grid':
     info['ablations']={str(n):stats(run(H,n),U) for n in [0,1,2,4,8]}
     info['ablations'].update({k:stats(run(H,2,k),U) for k in ('reset','local','shuffle')})
    results[kind+str(seed)]=info
    print(kind,seed,best,info['correct'],info['pairs'],info['train_seconds'],flush=True)
    if seed==11:
     models['models'][kind]={k:t.flatten().tolist() for k,t in state.items()}
     info['checks']=[dict(index=j,logits=z[j].tolist()) for j in [0,19,42,99]]
    put('policies.json',results)
    (root/'policies.js').write_text('globalThis.ChatWeights='+json.dumps(models,separators=(',',':'))+';\n',encoding='utf8',newline='\n')
if __name__=='__main__':main()
