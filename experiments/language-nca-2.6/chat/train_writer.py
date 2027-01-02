"""CPU experiment for a delexicalised autoregressive writer. No transcript data."""
import json, random, time, argparse
from pathlib import Path
import torch
from torch import nn
from torch.nn import functional as F

ROOT = Path(__file__).resolve().parent
ACTIONS = "greet celebrate clarify empathise advise answer abstain acknowledge close correct teach joke".split()
TRAITS = "warmth curiosity humour playfulness sarcasm empathy formality verbosity emoji_frequency".split()
BASE = "<clause>"
# A frame may move the intact factual clause, never invent a name, number or reason.
FRAMES = {
 "greet":[BASE, BASE+" Good to hear from you.", BASE+" Nice to see you here!"],
 "celebrate":[BASE, BASE+" I’m glad for you.", "Brilliant! "+BASE, BASE+" Time for a victory lap! 🎉"],
 "clarify":[BASE, "Just to check, "+BASE, "One quick question. "+BASE],
 "empathise":[BASE, BASE+" I hear you.", "I’m here with you. "+BASE],
 "advise":[BASE, "One option. "+BASE, "Here’s one thing to try. "+BASE],
 "answer":[BASE, "Sure. "+BASE, "Of course. "+BASE],
 "abstain":[BASE, "I’m sorry. "+BASE, BASE+" I’d rather leave it open."],
 "acknowledge":[BASE, BASE+" Thanks for telling me.", BASE+" Thanks for sharing."],
 "close":[BASE, BASE+" All the best.", BASE+" Catch you later!"],
 "correct":[BASE, BASE+" Thanks for letting me know.", BASE+" Thanks for the update."],
 "teach":[BASE, BASE+" The choice is yours.", BASE+" It’s up to you."],
 "joke":[BASE, BASE+" Just kidding.", BASE+" 😄"]
}
TOKENS = ["<pad>","<start>","<end>"] + sorted(set(" ".join(v for vs in FRAMES.values() for v in vs).split()))
INDEX = {w:i for i,w in enumerate(TOKENS)}
WIDTH = max(len(v.split()) for vs in FRAMES.values() for v in vs)+1

def dataset(n,seed):
    # A role-marked example preserves the two preceding speakers, the current
    # user and the assistant response. Only role indicators reach the network.
    r=random.Random(seed)
    features, labels, targets=[],[],[]
    for i in range(n):
        act=r.choice(ACTIONS)
        style=[r.random() for _ in TRAITS]
        muted=r.random()<.12
        short=r.random()<.17
        noemoji=r.random()<.18
        roles=r.choice([[],["user"],["user","assistant"],["assistant","user"]])
        roles=["none","none"]+roles+["user","assistant"]
        a=ACTIONS.index(act)
        features.append([float(i==a) for i in range(len(ACTIONS))] + style +
            [muted,short,noemoji,act=="clarify",act=="advise",act=="answer",
             roles[-4]=="user",roles[-3]=="assistant",roles[-2]=="user",roles[-1]=="assistant"])
        index=0
        if not muted and not short and style[6]<.72 and style[7]>.27 and style[0]>.30:
            index=2 if style[3]>.6 and style[2]>.4 else 1
            if act=="celebrate" and index==2 and style[8]>.25 and not noemoji: index=3
            if act=="joke" and (style[8]<.35 or noemoji): index=0
            if act in ("answer","clarify","advise","correct") and style[7]<.5: index=0
        row=[INDEX[w] for w in FRAMES[act][index].split()] + [2]
        targets.append(row+[0]*(WIDTH-len(row)))
        labels.append(a)
    return torch.tensor(features,dtype=torch.float),torch.tensor(labels),torch.tensor(targets)

class Decoder(nn.Module):
    def __init__(self,width,h):
        super().__init__()
        self.context=nn.Linear(width,h)
        self.token=nn.Embedding(len(TOKENS),h)
        self.loop=nn.Linear(h,h,bias=False)
        self.head=nn.Linear(h,len(TOKENS))
        self.act=nn.Linear(h,len(ACTIONS))

    def forward(self,x,y=None):
        code=self.context(x)
        state=torch.zeros_like(code)
        prev=torch.ones(len(x),dtype=torch.long)
        out=[]
        for step in range(WIDTH):
            state=torch.tanh(code+self.token(prev)+self.loop(state))
            out.append(self.head(state))
            prev=y[:,step] if y is not None else out[-1].argmax(-1)
        return torch.stack(out,1),self.act(state)

def train(seed,opts,data,dev):
    torch.manual_seed(seed)
    net=Decoder(data[0].shape[1],opts.hidden)
    opt=torch.optim.AdamW(net.parameters(),lr=.009)
    t=time.perf_counter()
    for epoch in range(opts.epochs):
        for batch in torch.randperm(len(data[0])).split(256):
            x,a,y=(d[batch] for d in data)
            logits,action=net(x,y)
            tokens=F.cross_entropy(logits.flatten(0,1),y.flatten(),ignore_index=0)
            count=(logits.softmax(-1)[:,:,INDEX[BASE]]*(y!=0)).sum(1)
            loss=tokens+.1*((count-1)**2).mean()+.1*F.cross_entropy(action,a)
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(),1)
            opt.step()
    with torch.no_grad():
        pred,acts=net(dev[0])
        good=((pred.argmax(-1)==dev[2])|(dev[2]==0)).all(1)
        stats=dict(seed=seed,seconds=round(time.perf_counter()-t,3),devFrameExact=int(good.sum()),
           devActionExact=int((acts.argmax(-1)==dev[1]).sum()),devN=len(good),
           parameters=sum(p.numel() for p in net.parameters()),
           tokensSeen=int((data[2]!=0).sum())*opts.epochs)
    return stats,{k:t.tolist() for k,t in net.state_dict().items() if not k.startswith('act.')}

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--hidden',type=int,default=40)
    p.add_argument('--epochs',type=int,default=14)
    p.add_argument('--examples',type=int,default=10000)
    p.add_argument('--smoke',action='store_true')
    opts=p.parse_args()
    torch.set_num_threads(2)
    if opts.smoke: opts.epochs,opts.examples=1,512
    data=dataset(opts.examples,1561)
    dev=dataset(1200,1647)
    scores=[]
    best=None
    for seed in ([11] if opts.smoke else [11,23,47]):
        stats,weights=train(seed,opts,data,dev)
        scores.append(stats)
        print(stats,flush=True)
        if best is None or stats['devFrameExact']>best[0]['devFrameExact']: best=(stats,weights)
    if opts.smoke:return
    manifest=dict(version=1,seed=best[0]['seed'],traits=TRAITS,actions=ACTIONS,frames=FRAMES,tokens=TOKENS,
                  steps=WIDTH,weights=best[1])
    out=ROOT/'words.js'
    out.write_text('globalThis.ChatWords='+json.dumps(manifest,separators=(',',':'))+';\n',encoding='utf8',newline='\n')
    result=dict(training=vars(opts),device='cpu',torch=torch.__version__,scores=scores,
                selected=best[0]['seed'],bytes=out.stat().st_size,trainSeed=1561,devSeed=1647)
    (ROOT/'results').mkdir(exist_ok=True)
    (ROOT/'results'/'writer-train.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf8',newline='\n')

if __name__=='__main__':main()
