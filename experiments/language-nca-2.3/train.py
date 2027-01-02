"""Learn event status from local words around a marked predicate. No names or world facts."""
import hashlib,json,random,sys
from pathlib import Path
import torch
from torch import nn
ROOT=Path(__file__).resolve().parent
LABELS='offer intention completed historical current negated conditional reported'.split()
WIDTH,LIMIT=24,24
# Each pattern is a generated cue sequence. Surface verbs share a small morphology vocabulary.
# N represents a mention. Punctuation, identities and the question are unavailable to this model.
forms={
 'offer':['offered to','offers to','volunteered to','was willing to','is willing to','made an offer to','extended an offer to','offered','volunteers to','said willing to','offering to','proposed to','asked whether could','was ready to','would be happy to'],
 'intention':['plans to','planned to','intends to','intended to','is planning to','was planning to','wants to','hopes to','hoped to','wanted to','means to','is going to','was going to','aims to','decided to','has decided to','agreed to','promised to','will','expects to','expects','intention to','made plans to','is hoping to'],
 'negated':['did not','never','did not actually','did not offer to','never offered to','never planned to','declined to','refused to','failed to','was unable to','has not','would not','had never','cancelled plans to','decided against','denied','had no intention to','neither N nor','did not intend to','does not','could not','no longer plans to','avoided','was not','did not end up','chose not to','promised not to'],
 'conditional':['might','could','may','would','would have','possibly','considered','was considering','could potentially','was asked to','was invited to','was expected to','is considering','was supposed to','if N would','if N planned to','unless N','if N offered to','was tempted to','was thinking about','might have','could have'],
 'reported':['reportedly','was said to','claimed to','N says N','N said N','N heard N','N claimed N','N thought N','N reported N','N believes N','N said N might','allegedly','N said N offered to','N said N planned to','according to N']
}
past=['years ago','a year ago','years earlier','last year','once','at the time','in year','back in year','formerly','previously','earlier','at one time','long ago','many years ago','until year','before','in the past','in year until year','as a child','in those days','at that time','a decade ago','during year']
now=['now','currently','still','today','these days','at present','right now','as of today','at the moment']
recent=['yesterday','this week','last week','last day','recently','on day','this morning','last night','today']
completed=['didact','moved','visited','was didact by','was visited by','has didact','had didact','actually didact','did act','has actually didact','did eventually act','did finally act','managed to act','went ahead and didact','didact','went to','has since moved','did relocate','was able to act','ended up doing']
current=['lives in','works in','is based in','is home to','is where N lives','is where N works','present','is doing','is living in','is working in','calls','resides in','has lived in','is in','is employed in','keeps doing','continues to act']
historical=['lived in','worked in','used to live in','used to work in','was based in','was home to','was living in','was working in','had lived in','had worked in','resided in','once called','was in','came from','used to act']
def patterns():
    for label,phrases in forms.items():
        for p in phrases:
            for k in ['act','doing','move to','visit','live in','work in','didact']:
                yield label,'N '+p+' '+k+' N'
    for p in completed+current+historical:
        label='completed' if p in completed else 'current' if p in current else 'historical'
        yield label,'N '+p+' N'
        if label=='completed':
            for z in recent:yield label,z+' N '+p+' N'
        if label=='current':
            for z in now:
                yield label,'N '+z+' '+p+' N'
                yield label,'N '+p+' N '+z
        for z in past:
            if label=='historical' or p in ('moved','didact','visited','was didact by','went to','had didact','was visited by','did act','has didact','did relocate','was able to act','has actually didact'):
                for line in (z+' N '+p+' N','N '+p+' N '+z,'N '+z+' '+p+' N'):yield 'historical',line
    for k in ('didact','moved','visited','lives in','works in','present','lived in','worked in','was didact by'):
        for z in ['if N','unless N','suppose N','imagine N','perhaps N']:
            yield 'conditional',z+' '+k+' N'
        yield 'conditional','N '+k+' N if N'
        yield 'negated','neither N nor N '+k+' N'
        yield 'negated','N never '+k+' N'
        yield 'reported','N said N '+k+' N'
    for z in ['offered','was offering','offers','volunteered','made an offer of']:
        for line in ('N '+z+' N aid','N '+z+' aid to N','N was '+z+' aid by N'):yield 'offer',line
    for line in ['N gave N aid','N received aid from N','N got aid from N','N gave aid to N','N lent N aid','N has received aid from N','N came to N aid','N was given aid by N','N followed through and didact N','N didact N after all']:yield 'completed',line
    for line in ['N gives N aid','N gives aid to N','N gets aid from N','N receives aid from N','N is N helper','N helper is N','N home is N','N is N home']:yield 'current',line
    for line in ['N offered to act N but did not','N offered to act N but never did','N offered N aid but did not act','N offered to act N but N declined','N offered to act N but N refused']:yield 'offer',line
    for line in ['N planned to act N but did not','N wanted to act N but could not','N planned to act N but never did','N intended to act N but never did']:yield 'intention',line
    for k in ('act','move to','visit'):
        for z in ('planned','offered','wanted','intended'):
            yield 'negated','N never '+z+' to '+k+' N'
            yield 'negated','N did not '+z+' to '+k+' N'
            yield 'negated','N '+z+' not to '+k+' N'
            yield 'reported','N reported N '+z+' to '+k+' N'
            yield 'conditional','if N '+z+' to '+k+' N'
def make(seed,copies):
    rng=random.Random(seed);out={}
    for label,line in patterns():
        for j in range(copies):
            tokens=line.split()
            if j:
                for _ in range(rng.randint(1,4)):tokens.insert(rng.randrange(len(tokens)+1),'x')
                if rng.random()<.27:tokens[:0]=rng.choice(['day','last day','yesterday','actually','']).split()
                if rng.random()<.25:tokens.extend(rng.choice(['from N','to N','in N','x N']).split())
            if len(tokens)<LIMIT:
                key=tuple(['cls',*tokens])
                assert out.setdefault(key,label)==label,(key,label,out[key])
    return out
def fit(steps,seed=2301):
    pool=make(2302,19)
    dev={k:v for k,v in make(2312,7).items() if k not in pool}
    vocab=['_',*sorted({w for k in pool for w in k})]
    device='cuda' if torch.cuda.is_available() else 'cpu'
    torch.set_num_threads(3);torch.manual_seed(seed)
    def encode(rows):
        ids={w:i for i,w in enumerate(vocab)}
        return (torch.tensor([[ids[w] for w in k]+[0]*(LIMIT-len(k)) for k in rows],device=device),
                torch.tensor([LABELS.index(v) for v in rows.values()],device=device))
    x,y=encode(pool);u,v=encode(dev)
    m=nn.ModuleDict(dict(emb=nn.Embedding(len(vocab),16,padding_idx=0),rnn=nn.GRU(16,WIDTH,batch_first=True,bidirectional=True),out=nn.Linear(WIDTH*2,len(LABELS)))).to(device)
    def pred(t):return m.out(m.rnn(m.emb(t))[0][:,0])
    opt=torch.optim.AdamW(m.parameters(),lr=.009)
    history=[]
    weights=torch.bincount(y).float().pow(-.5)
    for j in range(steps):
        ix=torch.randint(len(x),(160,),device=device)
        loss=nn.functional.cross_entropy(pred(x[ix]),y[ix],weight=weights)
        opt.zero_grad();loss.backward();nn.utils.clip_grad_norm_(m.parameters(),1.);opt.step()
        if j+1 in (900,1300):opt.param_groups[0]['lr']*=.3
        if (j+1)%300==0 or j+1==steps:
            with torch.no_grad():
                z=torch.cat([pred(chunk) for chunk in u.split(512)])
                correct=int((z.argmax(1)==v).sum())
                history.append(dict(step=j+1,loss=float(loss.detach()),correct=correct))
                print(seed,correct,len(v),history[-1],flush=True)
    data=dict(vocab=vocab,width=WIDTH,weights={k:w.flatten().tolist() for k,w in m.state_dict().items()},labels=LABELS,limit=LIMIT)
    path=ROOT/('viewer/event-weights.js' if seed==2301 else 'results/weights-'+str(seed)+'.js')
    path.write_text('globalThis.EventWeights='+json.dumps(data,separators=(',',':'))+';\n','utf8',newline='\n')
    if seed==2301:
        checks=[dict(tokens=k,label=label,logits=z[i].tolist()) for i,(k,label) in enumerate(dev.items()) if i%71==0]
        (ROOT/'results/parity.json').write_text(json.dumps(checks)+'\n','utf8',newline='\n')
    return dict(seed=seed,steps=steps,batch=160,parameters=sum(p.numel() for p in m.parameters()),train=len(x),dev=len(v),correct=correct,history=history,device=device,sha=hashlib.sha256(path.read_bytes()).hexdigest())
if __name__=='__main__':
    import argparse
    ap=argparse.ArgumentParser();ap.add_argument('--seed',type=int,default=2301)
    args=ap.parse_args()
    runs=fit(1500,args.seed)
    (ROOT/('results/training-'+str(args.seed)+'.json')).write_text(json.dumps(dict(torch=str(torch.__version__),run=runs),indent=2)+'\n','utf8',newline='\n')
