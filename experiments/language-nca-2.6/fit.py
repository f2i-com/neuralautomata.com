"""A small CPU classifier for deciding whether a reference has a usable antecedent.
Only role and discourse features are seen. The authored story panels are external.
"""
from pathlib import Path
import random,hashlib,json,itertools
import torch
from torch import nn
root=Path(__file__).resolve().parent
features=['local','chat','quote','active','sameChapter','single','several','explicitFocus','speaker','compatible','uniqueCompatible','competing','sceneBreak','embedded','plural','fresh','oneStep','twoSteps','old','topicShift','firstPerson','continuation']
def examples():
    # A context consists of one to three candidate people, their roles, and a focus cue.
    rows={}
    for mode,count,dist,cue,broken,pronoun,scope,match in itertools.product(range(3), range(4),range(4),range(3),range(2),range(3),range(2),range(3)):
        chat=mode==1;quote=mode==2
        age=dist if not chat else min(dist,2)
        speaker=quote and cue==2 and count>0
        active=count>0
        compat=active and match!=0
        unique=compat and (count==1 or match==1)
        focus=cue==1 and active
        shift=cue==2 and not quote
        x=[not chat and not quote,chat,quote,active,not broken,count==1,count>=2,focus,speaker,compat,unique,count>=2 and not unique,
           broken,scope==1,pronoun==2,age==0,age==1,age==2,age>=3,shift,pronoun==1,cue==0]
        # Unknown, ambiguous, or a grounded resolution.
        if not active or broken or shift or scope or age>=3 or pronoun==2 or not compat: y=0
        elif pronoun==1: y=2 if speaker else 0
        elif quote: y=0
        elif unique or focus:y=2
        else:y=1
        k=tuple(map(int,x))
        assert rows.get(k,y)==y
        rows[k]=y
    items=list(rows.items());random.Random(2600).shuffle(items)
    return items
def main():
    torch.set_num_threads(2)
    samples=examples()
    x=torch.tensor([v[0] for v in samples],dtype=torch.float32)
    y=torch.tensor([v[1] for v in samples])
    n=int(len(samples)*.8)
    for seed in [11,23,47]:
        torch.manual_seed(seed)
        net=nn.Sequential(nn.Linear(len(features),24),nn.Tanh(),nn.Linear(24,3))
        opt=torch.optim.AdamW(net.parameters(),lr=.012)
        for _ in range(650):
            i=torch.randint(n,(128,))
            loss=nn.functional.cross_entropy(net(x[i]),y[i])
            opt.zero_grad();loss.backward();opt.step()
        with torch.no_grad():
            logits=net(x[n:])
            w=dict(features=features,labels=['unresolved','ambiguous','linked'],seed=seed,threshold=.8,weights={k:w.flatten().tolist() for k,w in net.state_dict().items()})
            dest=root/('book/antecedent.js' if seed==11 else f'results/antecedent-{seed}.js')
            dest.write_text('globalThis.AntecedentWeights='+json.dumps(w,separators=(',',':'))+';\n',encoding='utf8',newline='\n')
            info=dict(seed=seed,train=n,dev=len(samples)-n,correct=int((logits.argmax(1)==y[n:]).sum()),parameters=sum(t.numel() for t in net.parameters()),
              torch=str(torch.__version__),sha256=hashlib.sha256(dest.read_bytes()).hexdigest(),source=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
              checks=[dict(x=x[n+i].tolist(),z=logits[i].tolist()) for i in range(0,len(logits),15)])
            print(seed,info['parameters'],n,info['correct'],info['dev'])
            (root/f'results/fit-{seed}.json').write_text(json.dumps(info,indent=2)+'\n',encoding='utf8',newline='\n')
if __name__=='__main__':main()
