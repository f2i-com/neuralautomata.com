"""Train the response preference head on invented statements. No private chat data."""
from pathlib import Path
import json,random,subprocess,sys,torch,torch.nn as nn
root=Path(__file__).resolve().parent
scratch=root.parent/'runs'
scratch.mkdir(exist_ok=True)
torch.set_num_threads(5)
torch.manual_seed(2707)
labels=['celebrate','empathise','acknowledge','close','clarify','advise','answer','abstain','neutral']
# One line is an intention, not a reply. Values never come from this classifier.
groups=[
 ["I'll be delighted","let's celebrate together","give me a cheer","I want to share the joy","we can cheer","that's my dream","let's mark the win","hype me up","I'm hoping it works out","be excited for me","make a fuss","I'm so excited","we've waited ages for this","I'll be over the moon","I need a little celebration","I'd love a high five","give me a big hooray","I'm rooting for it","a win is a win","I'll be thrilled"],
 ["just listen please","please hear me out","let me vent","I want sympathy","no troubleshooting thanks","I need to get this off my chest","give me a sympathetic ear","I'm dreading it","I'm feeling gutted","that would hurt a lot","I'm upset about this","no advice, please","I could use some comfort","I'm not after solutions","I'm having a rough time","could you sit with me","a little kindness would help","I'm feeling low","let me complain","I just need support"],
 ["a simple nod is plenty","just acknowledge it","confirm receipt","keep it neutral","a quick got it will do","no cheering","this is only a log","please register that","keep the reply plain","a brief acknowledgement","quick confirmation is enough","just let me know you saw it","a short response please","only say noted","just confirm it","no fuss thanks","a simple okay is all I need","I want to log it","just say OK","keep it short"],
 ["say goodbye to me","just say bye","let me sign off","goodnight then","wrap it up","I'm off to bed","end our chat","wish me a good night","we can finish there","I've got to go","give me a quick goodbye","I need to head out","close the conversation","say see you later","we're done for today","leave it there","I'm signing out","I'll need to log off","let's call it a day","I'll be off"],
 ["ask which slot went wrong","please ask me where","follow up with one question","ask me for the name","check which one I mean","ask what I did next","remind me to tell you which one","ask who was there","find out what happened","please prompt me for details","ask what changed","ask me about it","ask me how it felt","ask for a number","ask when I left","ask whose coat it is","find out where it is","please check whether I finished","ask me one thing","ask me why"],
 ["give me one practical idea","could you suggest a fix","one small tip please","I would like some help","tell me what to try","give me advice","offer a helpful suggestion","I'd like one way to get started","help me choose what to do","a practical pointer would help","could you recommend something","suggest one thing","I need a plan","help me work it out","give me a solution","I want a concrete step","what can I do about it","tell me how to fix it","I need a suggestion","one idea would be great"],
 ["I put it on the table","it starts at seven","I called it Sunset","Lena is bringing the boxes","it cost sixteen","the note says eight","we made three bags","we chose Monday","it was named Drift","I left it in the fridge","they booked a place called Willow","my friend brought the parcel","I parked on level two","I have an appointment at 4 pm","the place is called Daisy","it begins at six","the time is 7:30","I saved it in the cupboard","the name is Sky","I counted nine"],
 ["I don't remember the name","she hasn't told me yet","I have forgotten","nobody knows yet","I didn't notice","I have no idea","it's missing","it is unclear","I can't read that part","nothing is decided","I'm still waiting to hear","I don't have the answer","no guesses please","I'm unsure","can't make it out","nobody counted","the details rubbed off","I never found out","the number is unknown","none of us saw it"],
 ["what's the weather","can you spell that","how many letters","the room is quiet","I went for a walk","hello again","I have some coffee","let's talk about it","what a day","that's interesting","it happened","he called","I'm back","I saw the sea","I am nearly there","I sent the message","it's a long story","it has arrived","we got the result","the train stopped"]]
topics=['The parcel','My project','The band','The film','The first day','My report','The last session','My team','The show','The flat','The new job','The coach','The package','Our trial','The plane','My class','The last chapter','Our next game','The book','Our exhibition','My application','Moving house','The interview','The work','The party','The build','My design','My painting','The garden','The weather','The run','The rehearsal','Our result','The concert','The note','The volunteer group','The next test','Our train','The last piece','The task']
def make(seed,n,dev):
 r=random.Random(seed);out=[]
 for i in range(n):
  y=i%len(labels)
  intention=r.choice(groups[y]);subject=r.choice(topics[-6:] if dev else topics[:-6])
  lead=r.choice(['When that happens, ','If I mention it, ','Once that is done, ','When you hear from me, ','After I get back, ','','Please, ','At the end, ']) if not dev else r.choice(['Next time, ','Once we get there, ','For later, '])
  body=r.choice([' is on my mind. ',' was a big deal. ',' took a week. ',' is nearly ready. ',' is tomorrow. ','. ']) if not dev else ' matters to me. '
  start=subject+body if r.random()<.9 else ''
  tail=r.choice(['',' Thanks.',' Cheers.',' That would help.',' Later is fine.',' I mean it.',' No pressure.'])
  out.append([start+lead+intention+r.choice(['.','!',''])+tail,y])
 return out
train=make(2711,14400,False);dev=make(2791,900,True)
path=scratch/'train-intent.json';path.write_text(json.dumps([x[0] for x in train+dev]),encoding='utf8')
subprocess.run(['node',str(root/'intent.js'),'--encode'],check=True,cwd=root)
X=torch.from_file(str(scratch/'turns.bin'),size=len(train+dev)*1536,dtype=torch.float32).view(-1,1536)
Y=torch.tensor([x[1] for x in train+dev])
net=nn.Sequential(nn.Linear(1536,48),nn.Tanh(),nn.Dropout(.22),nn.Linear(48,len(labels)))
opt=torch.optim.AdamW(net.parameters(),lr=.006)
for epoch in range(7):
 net.train()
 for b in torch.randperm(len(train)).split(128):
  loss=nn.functional.cross_entropy(net(X[b]),Y[b])
  opt.zero_grad();loss.backward();opt.step()
net.eval()
with torch.no_grad():
 logits=net(X[len(train):])
 params=sum(t.numel() for t in net.parameters())
 results=dict(parameters=params,n=len(train),validation=len(dev),correct=int((logits.argmax(1)==Y[len(train):]).sum()),seed=2707,
  checks=[dict(text=dev[j][0],logits=logits[j].tolist())for j in [2,117,485,831]])
 data=dict(labels=labels,weights=[p.flatten().tolist()for p in net.parameters()])
(root/'intent-weights.js').write_text('globalThis.IntentWeights='+json.dumps(data,separators=(',',':'))+';\n',encoding='utf8',newline='\n')
(root/'results/intent.json').write_text(json.dumps(results,indent=2)+'\n',encoding='utf8',newline='\n')
print(results['correct'],len(dev),params,flush=True)
