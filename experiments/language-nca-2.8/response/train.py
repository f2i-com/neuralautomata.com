"""Train a tiny delexicalised plan-conditioned RNN, single-threaded CPU."""
import hashlib, json, platform, random, time
from pathlib import Path
import torch
import torch.nn as nn
import torch.nn.functional as F

ROOT = Path(__file__).resolve().parent
SEED = 2815
torch.set_num_threads(1)
torch.use_deterministic_algorithms(True)
torch.manual_seed(SEED)
rng = random.Random(SEED)
dump = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
# Each output is a word sequence. Dynamic slots are copied only after checking.
# Three compatible phrasings per semantic contract enable controlled preference updates.
phrases = {
 'ask': [
   'Well done! What did you enjoy most about <work>?',
   'Congratulations on <work>! Which part did you enjoy most?',
   'Congratulations. What part of <work> did you enjoy most?'],
 'quiet': [
   'Well done. What did you enjoy most about <work>?',
   'Congratulations on <work>. Which part did you enjoy most?',
   'Congratulations. What part of <work> did you enjoy most?'],
 'praise': [
   'Well done on <work>!',
   'Congratulations on <work>!',
   'Congratulations on <work>.'],
 'plain': [
   'Well done on <work>.',
   'Congratulations on <work>.',
   'My congratulations on <work>.'],
 'brief': [
   'Well done.',
   'Congratulations.',
   'Nicely done.'],
 'briefAsk': [
   'Well done. What part did you enjoy most?',
   'Congratulations. What did you enjoy most?',
   'Well done. Which part did you enjoy most?'],
 'other': [
   '<who> finished <item>. Thanks for telling me.',
   'Thanks for sharing the news about <whoLower> finishing <item>.',
   '<who> completed <item>.'],
 'possible': [
   'It sounds like a possibility for now.',
   'I hear you. That still sounds tentative.',
   'It sounds like that is still a possibility.'],
 'quoted': [
   'I see. You’re quoting someone.',
   'Thanks for sharing that quote.',
   'I’ll treat that as a quotation.'],
 'unclear': [
   'Got it.',
   'I hear you.',
   'Thanks for letting me know.'],
 'denied': [
   'Got it. I’ll leave that open.',
   'I hear you. It sounds like that’s still open.',
   'Understood. I’ll leave that open.'],
 'listen': [
   'That sounds rough. I’m listening.',
   'I’m sorry. I’m here to listen.',
   'I’m sorry to hear that. I’m listening.'],
 'neutral': [
   'Got it.',
   'I hear you.',
   'Understood.'],
}
# Synthetic approval bank. All domains differ from the evaluation content.
objects = ['the kite', 'the sandcastle', 'the puppet', 'the lantern', 'the birdhouse', 'the dollhouse']
people = ['Rina', 'Jae', 'your cousin']
families = list(phrases)
tokens = ['<start>', '<end>'] + sorted(set(word for v in phrases.values() for f in v for word in f.split()))
roles = ['self','other','unknown']
actions = ['celebrate','acknowledge','empathise']
def hot(choices, x): return [int(y==x) for y in choices]
def make(family, voice, style, instance):
    who = rng.choice(people)
    item = rng.choice(objects)
    work = ('making ' if instance%2 else 'finishing ') + item
    user = family in ['ask','quiet','praise','plain','brief','briefAsk','listen','neutral']
    actor = 'self' if user else ('other' if family=='other' else 'unknown')
    act = 'empathise' if family=='listen' else ('celebrate' if user and family!='neutral' else 'acknowledge')
    question = family in ('ask','quiet','briefAsk')
    serious = int(family in ['quiet','plain'] or family not in ['ask','praise'] and instance%2)
    short = int(family in ['brief','briefAsk'] or act!='celebrate' and instance>1)
    target = phrases[family][style]
    rendered = target.replace('<who>',who[0].upper()+who[1:]).replace('<whoLower>',who).replace('<item>',item).replace('<work>',work)
    features = hot(families,family)+hot(range(3),style)+hot(range(3),voice)+hot(roles,actor)+hot(actions,act)+[
         serious,short,int(question),int(actor!='unknown'),int(work.startswith('finishing ') and act=='celebrate')]
    return {'family':family,'voice':voice,'style':style,'features':features,'frame':target,'text':rendered}

# Make voice and selected style independently variable so one can correct the other.
rows = [make(f,v,i,j) for f in families for v in range(3) for i in range(3) for j in range(4)]
dim = len(rows[0]['features'])
length = max(len(s['frame'].split()) for s in rows)+1
def batch(samples):
    x=torch.tensor([s['features'] for s in samples],dtype=torch.float)
    y=[[tokens.index(t) for t in s['frame'].split()]+[1] for s in samples]
    y=torch.tensor([v+[-100]*(length-len(v)) for v in y])
    u=F.pad(y[:,:-1].clamp(min=0),(1,0),value=0)
    return x,u,y
class Network(nn.Module):
    def __init__(self, width=48):
        super().__init__()
        self.context=nn.Linear(dim,width)
        self.embed=nn.Embedding(len(tokens),width)
        self.rnn=nn.RNN(width,width,batch_first=True)
        self.head=nn.Linear(width,len(tokens))
    def forward(self,x,u):
        vectors=self.context(x).unsqueeze(1)+self.embed(u)
        return self.head(self.rnn(vectors)[0])
model=Network()
opt=torch.optim.Adam(model.parameters(),lr=.016)
x,u,y=batch(rows)
start=time.perf_counter()
for epoch in range(55):
    for ix in torch.randperm(len(rows)).split(78):
        logits=model(x[ix],u[ix])
        loss=F.cross_entropy(logits.flatten(0,1),y[ix].flatten())
        opt.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(),1)
        opt.step()
elapsed=time.perf_counter()-start
with torch.no_grad():
    logits=model(x,u)
    correct=int(((logits.argmax(-1)==y)|(y==-100)).all(1).sum())
    params={n:p.detach().mul(1e6).round().div(1e6).tolist() for n,p in model.named_parameters()}
    def rnd(v):return list(map(rnd,v)) if isinstance(v,list) else round(v,6)
    params={k:rnd(v) for k,v in params.items()}
fmt='// Generated locally by response/train.py. Dynamic user slots are absent.\n'+'globalThis.ProjectWeights='+dump(dict(version=1,families=families,contracts=phrases,tokens=tokens,weights=params,steps=length+1))+';\n'
out=ROOT.parent/'chat/composer-weights.js'
out.write_text(fmt,encoding='utf8',newline='\n')
bank=ROOT/'training.json'
bank.write_text(dump(rows)+'\n',encoding='utf8',newline='\n')
report=dict(seed=SEED,parameters=sum(p.numel() for p in model.parameters()),trainCount=len(rows),
   teacherForcedExact=correct,epochs=epoch+1,loss=float(loss.detach()),device='cpu',seconds=round(elapsed,3),
   torch=torch.__version__,python=platform.python_version(),size=out.stat().st_size,
   sha256=hashlib.sha256(out.read_bytes()).hexdigest(),data=hashlib.sha256(bank.read_bytes()).hexdigest())
(ROOT/'training-log.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8',newline='\n')
print(report)
