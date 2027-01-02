"""Fit a small argument-conditioned clause verifier on matched abstract events.
No stored names, world IDs, document text or answers enter training.
"""
from pathlib import Path
import hashlib, json, random
import torch
from torch import nn
ROOT=Path(__file__).resolve().parent
VOCAB='_ cls S O N aux by to from with in of pos and nor not neither if said might other who one is home work visit wish move stay carry kin trust help follow know own friend follower helper owner rely receive give support'.split()
LABELS='none trusts helps follows knows owns lives_in works_in visited wants_to_visit location origin moved_with'.split()
WIDTH=24
LIMIT=20

def frames(reserved=False):
    for v,label in zip(['trust','help','follow','know','own'],LABELS[1:6]):
        patterns=['S V O','O is V by S','O is one S V','S is one who V O','O is V by S','S who V O',
                  'S and N V O','S V N and O','O is V by S and N','S V O and N',
                  'N and S V O','O is V by N and S','O S V']
        if reserved:patterns=['O is one who is V by S','S is one who V O and N','S and N V O','O is V by N and S']
        for z in patterns:yield z.replace('V',v),label
    for label,strings in {
        'trusts':['S rely O','O receive S pos trust','S give O trust','S trust in O','O is one S rely'],
        'helps':['S give help to O','O receive help from S','S give O help','S is O pos helper','O pos helper is S','S support O'],
        'follows':['S is O pos follower','O pos follower is S','S is follower of O','follower of O is S'],
        'owns':['S is owner of O','O pos owner is S','S is O pos owner','O own to S','S own O'],
        'lives_in':['S home in O','S pos home is O','S home O','O is S pos home','O is home to S','O is S home','O is home S','S move to O','S move from N to O','S move to O from N'],
        'works_in':['S work in O','S pos work is in O','O is S work','S work O','S work in O and home in N'],
        'origin':['S move from O to N','S move to N from O','S from O'],
        'visited':['S visit O','S visit to O'],
        'wants_to_visit':['S wish to visit O','S wish visit O','S wish to visit to O'],
        'location':['S stay in O','S is in O','S stay O'],
        'moved_with':['S move with O','S move with O to N','O carry S','O carry S with N','S is carry by O','S move with O from N']
    }.items():
        for z in strings:yield z,label
    for z in ['S move with O kin','S move with O pos kin to N','S move with O kin to N','neither O nor N carry S','neither N nor O carry S','S is O pos friend','S visit with O','S and O','S is O','S is with O','S help N in O','S and O home in N','O pos kin carry S','S said N trust O','S work with O','S visit O pos kin','O pos kin trust S']:
        yield z,'none'

def generate(seed,dev):
    rng=random.Random(seed)
    out={}
    def put(x,label,category):
        if len(x)>=LIMIT:return
        k=tuple(['cls']+x)
        if k in out:
            assert out[k][0]==label,(k,label,out[k])
            return
        out[k]=(label,category)
    for z,label in frames(dev):
        for _ in range(60 if dev else 120):
            x=z.split()
            for j in range(rng.randint(1,4) if dev else rng.randint(0,3)):
                x.insert(rng.randrange(len(x)+1),'other')
            if rng.random()<.4:x.insert(1,'aux')
            put(x,label,'affirmed' if label!='none' else 'distractor')
            if label=='none':continue
            y=x.copy()
            y.insert(rng.randrange(len(y)),rng.choice(('not','if','might','said','neither')))
            put(y,'none','scope')
            for a,b in [('S','O'),('S','N'),('O','N')]:
                if b not in x:continue
                if (a,b)==('O','N') and label in ('lives_in','origin') and 'move' in x:continue
                if b=='N' and 'and' in x:continue
                y=[b if t==a else a if t==b else t for t in x]
                put(y,'none','foil')
    return out

def make():
    return nn.ModuleDict(dict(emb=nn.Embedding(len(VOCAB),16,padding_idx=0),
             rnn=nn.GRU(16,WIDTH,bidirectional=True,batch_first=True),
             out=nn.Linear(2*WIDTH,len(LABELS))))
def encode(rows,device):
    x=torch.zeros(len(rows),LIMIT,dtype=torch.long)
    for i,t in enumerate(rows):x[i,:len(t)]=torch.tensor([VOCAB.index(w) for w in t])
    return x.to(device),torch.tensor([LABELS.index(label) for label,c in rows.values()],device=device)
def train(foil,trainset,devset):
    torch.manual_seed(2211)
    device='cuda:0' if torch.cuda.is_available() else 'cpu'
    m=make().to(device)
    def logits(x):return m.out(m.rnn(m.emb(x))[0][:,0])
    rows={k:v for k,v in trainset.items() if foil or v[1]!='foil'}
    x,y=encode(rows,device)
    u,v=encode(devset,device)
    opt=torch.optim.AdamW(m.parameters(),lr=.012)
    weights=torch.bincount(y).float().pow(-.48)
    history=[]
    steps=1300
    for j in range(steps):
        idx=torch.randint(len(y),(192,),device=device)
        pred=logits(x[idx])
        loss=nn.functional.cross_entropy(pred,y[idx],weight=weights)
        opt.zero_grad();loss.backward();nn.utils.clip_grad_norm_(m.parameters(),1.);opt.step()
        if j in (799,1099):opt.param_groups[0]['lr']*=.3
        if (j+1)%260==0:
            with torch.no_grad():
                m.eval()
                z=torch.cat([logits(b) for b in u.split(512)])
                correct=z.argmax(1).eq(v).tolist()
                m.train()
                history.append(dict(step=j+1,loss=float(loss.detach()),correct=sum(correct)))
                print(foil,history[-1],flush=True)
    report={}
    for group in sorted({c for _,c in devset.values()}):
        group_mask=[k==group for _,k in devset.values()]
        report[group]=dict(n=sum(group_mask),correct=sum(c and g for c,g in zip(correct,group_mask)))
    w=dict(vocab=VOCAB,width=WIDTH,labels=LABELS,weights={n:p.flatten().tolist() for n,p in m.state_dict().items()})
    path=ROOT/('viewer/semantic-weights.js' if foil else 'results/supervised.js')
    path.write_text('globalThis.MeaningWeights='+json.dumps(w,separators=(',',':'))+';\n',encoding='utf8',newline='\n')
    if foil:
        samples=[dict(tokens=t,logits=z[i].tolist()) for i,t in enumerate(devset) if i%max(1,len(devset)//80)==0]
        (ROOT/'results/semantic-replay.json').write_text(json.dumps(samples)+'\n',encoding='utf8',newline='\n')
    return dict(steps=steps,batch=192,seed=2211,parameters=sum(p.numel() for p in m.parameters()),
                train=len(x),dev=len(u),history=history,byGroup=report,device=device,
                sha=hashlib.sha256(path.read_bytes()).hexdigest())

if __name__=='__main__':
    torch.set_num_threads(4)
    trainset=generate(84,False)
    devset={k:v for k,v in generate(88,True).items() if k not in trainset}
    print(len(trainset),len(devset),flush=True)
    runs={k:train(f,trainset,devset) for k,f in [('matchedFoils',True),('supervised',False)]}
    (ROOT/'results/semantic-training.json').write_text(json.dumps(dict(torch=str(torch.__version__),runs=runs),indent=2)+'\n',encoding='utf8',newline='\n')
