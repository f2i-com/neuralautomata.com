"""Train a small signed character n-gram encoder with scope and role-direction heads."""
import random,hashlib,sys,json,argparse,itertools,time
from pathlib import Path
import torch
from torch import nn
import torch.nn.functional as F
ROOT=Path(__file__).resolve().parent
labels=['completed','reported','offer','intention','negated','conditional','promise','attempt','current']
def frames(development=False):
    patterns={
     'completed':['helped','did help','has helped','assisted','aided','actually helped','went on to help','managed to help','was able to help','succeeded in helping','ended up helping','gave help to','gave a hand to','helped out','offered help and then helped'],
     'reported':['said @ helped','reported that @ helped','told @ that @ helped','claimed @ helped','says that @ assisted','explained @ helped','wrote that @ helped','heard @ helped','insisted that @ helped','stated @ helped','said @ managed to help','said that @ and @ helped','thinks @ helped','reportedly helped','heard that @ helped'],
     'offer':['offered to help','offered help to','made an offer to help','offered assistance to','volunteered to help','was willing to help','offers to help','has offered to help','made an offer of help to'],
     'intention':['plans to help','planned to help','intends to help','intended to help','was going to help','hoped to help','wants to help','made plans to help','will help','wanted to help','meant to help','decided to help','agreed to help'],
     'negated':['never helped','did not help','did not manage to help','never offered to help','could not help','failed to help','refused to help','denied helping','declined to help','was unable to help','did not end up helping','stopped helping','did not promise to help','did not say @ helped','has not helped'],
     'conditional':['might help','could help','would help','might have helped','would have helped','may have helped','was asked to help','was expected to help','considered helping','was supposed to help','would like to help','might offer to help','possibly helped'],
     'promise':['promised to help','promises to help','pledged to help','made a promise to help','has promised to help','vowed to help','swore to help'],
     'attempt':['tried to help','attempted to help','made an attempt to help','sought to help','is trying to help','was trying to help','tried helping'],
     'current':['helps','assists','regularly helps','often helps','usually helps','always helps','is helping','keeps helping']}
    forms=[('@ '+v+' @',k,0) for k,vs in patterns.items() for v in vs]
    for k,vs in {'completed':['was helped by','were helped by','was assisted by','got help from','received help from','had help from','was given a hand by','was aided by'],
        'offer':['was offered help by','received an offer of help from','was offered assistance by'],
        'reported':['said @ was helped by','said that @ got help from','reported @ was helped by','said @ received help from','heard @ was assisted by'],
        'conditional':['may have been helped by','could be helped by','would be assisted by'],
        'negated':['was not helped by','was never helped by','received no help from','was not assisted by'],
        'current':['is helped by','is assisted by','gets help from']}.items():
        forms.extend(('@ '+v+' @',k,1) for v in vs)
    forms+= [('if @ helped @','conditional',0),('if @ was helped by @','conditional',1),('according to @ @ helped @','reported',0),('@ offered @ help','offer',0),('@ gave @ a hand','completed',0),('@ gave @ help','completed',0),('@ helped @ said @','reported',0),('@ was helped by @ said @','reported',1)]
    rng=random.Random(47002 if development else 1105)
    pre=['late yesterday ','after lunch ','unexpectedly ','eventually ','just now ','during class '] if development else ['','today ','after work ','at school ','then ','later ','yesterday ','in fact ','in the end ']
    post=[' after lunch',' with that job',' late yesterday',' for a while'] if development else ['',' this week',' with work',' yesterday',' last night',' today',' in town',' after school']
    unique={}
    for template,label,direction in forms:
        for _ in range(10 if development else 60):
            phrase=template
            if rng.random()<.37:phrase=phrase.replace('@','@ and @',1)
            if rng.random()<.2:phrase+=' and @'
            if rng.random()<.25:phrase=phrase.replace('help','assist')
            line=rng.choice(pre)+phrase+rng.choice(post)
            unique[line]=(labels.index(label),direction)
    return unique
def features(s,width):
    v=[0.]*width
    for t in s.split():
        for token in ['='+t]+[('^'+t+'$')[i:i+n] for n in (2,3,4) for i in range(len(t)+3-n)]:
            h=2166136261
            for c in token:h=((h^ord(c))*16777619)&0xffffffff
            v[h%width]+=1 if h&0x80000000 else -1
    return [max(-1.,min(1.,x)) for x in v]
def main(seeds):
    torch.set_num_threads(4)
    d='cuda' if torch.cuda.is_available() else 'cpu'
    train,dev=frames(),frames(True)
    assert not set(train)&set(dev)
    width=512
    def xy(dataset):
        return torch.tensor([features(s,width) for s in dataset],device=d),torch.tensor(list(dataset.values()),device=d)
    x,y=xy(train);a,b=xy(dev)
    for seed in seeds:
        torch.manual_seed(seed);start=time.perf_counter()
        m=nn.Sequential(nn.Linear(width,32),nn.Tanh(),nn.Linear(32,len(labels)+2)).to(d)
        opt=torch.optim.AdamW(m.parameters(),lr=.006)
        for j in range(900):
            ix=torch.randint(len(x),(160,),device=d);target=y[ix];z=m(x[ix])
            loss=F.cross_entropy(z[:,:-2],target[:,0])+F.cross_entropy(z[:,-2:],target[:,1])
            opt.zero_grad();loss.backward();opt.step()
        with torch.no_grad():
            z=m(a);v,i=z[:,:-2].softmax(1).max(1);correct=i==b[:,0];dirs=z[:,-2:].argmax(1)==b[:,1]
            # Lowest operating threshold reaching 99.5% precision on development scope.
            threshold=next((t for t in [.5,.65,.75,.8,.85,.9,.95,.99] if (correct[v>=t].float().mean().item()>=.995)),.99)
            data=dict(seed=seed,width=width,labels=labels,threshold=threshold,weights={k:v.flatten().tolist() for k,v in m.state_dict().items()})
            path=ROOT/('viewer/scope-weights.js' if seed==11 else f'results/scope-{seed}.js')
            path.write_text('globalThis.ScopeWeights='+json.dumps(data,separators=(',',':'))+';\n',encoding='utf8',newline='\n')
            y0=dict(seed=seed,parameters=sum(v.numel() for v in m.parameters()),steps=900,batch=160,threshold=threshold,seconds=time.perf_counter()-start,
              device=d,train=len(x),dev=len(a),scope=int(correct.sum()),direction=int(dirs.sum()),joint=int((correct&dirs).sum()),balance=torch.bincount(y[:,0]).tolist(),bytes=path.stat().st_size,sha256=hashlib.sha256(path.read_bytes()).hexdigest(),torch=str(torch.__version__))
            print(y0,flush=True)
            y0['parity']=[dict(input=s,logits=z[i].tolist()) for i,s in enumerate(dev) if i%37==0]
            (ROOT/f'results/fit-{seed}.json').write_text(json.dumps(y0,indent=2)+'\n','utf8',newline='\n')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--seeds',nargs='+',type=int,default=[11,23,47])
    main(p.parse_args().seeds)
