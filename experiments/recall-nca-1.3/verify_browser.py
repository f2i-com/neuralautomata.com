"""Compare exported JS cell magnitudes and probabilities at every tick to CPU PyTorch."""
from pathlib import Path
import json
import random
import subprocess
import torch
from model import load_model, BLANK, LIKES

ROOT=Path(__file__).resolve().parent
JS="""
global.window=global;
require('./viewer/engine.js');
const inputs=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const result=inputs.map(x=>Recall13.infer(...x).frames.map(f=>[...f.fast,...f.slow,...f.prob]));
process.stdout.write(JSON.stringify(result));
"""


def requests():
    r=random.Random(6123)
    for variant in ['primary','reset']:
        for n in [1,2,3,4,6,8,12,16,24,48]:
            for gap in [0,6,64]:
                people=r.sample(range(16),min(n,16))
                facts=[[a,r.randrange(4)] for a in people]
                for _ in range(n-len(people)):
                    facts.append([r.choice(people),r.randrange(4)])
                target=r.choice(people)
                for mode in (['normal','cut'] if gap==0 else ['normal','clear','erase']):
                    yield [facts,target,gap,mode,variant]
        for mode in ['normal','clear']:
            yield [[[0,0],[1,1],[2,3],[0,2]],0,6,mode,variant]


@torch.inference_mode()
def reference(net,facts,query,gap,mode):
    state=net.initial(1)
    words=[w for n,c in facts for w in (n,LIKES,16+c)]+[BLANK]*gap+[query,LIKES]
    frames=[]
    for t,w in enumerate(words+[BLANK]*7):
        if t==len(words)-2 and mode in ('clear','erase'):
            k,m,s=state
            state=k*0,m if mode=='clear' else m*0,s*0
        state=net.step(state,torch.tensor([w]),cut=mode=='cut')
        k,m,_=state
        magnitude=m.flatten(2).norm(dim=-1)
        frames.append(torch.cat((k.norm(dim=-1),magnitude/(1+magnitude),net.read(state).softmax(-1)),1)[0])
    z=net(torch.tensor([words]),cut=mode=='cut',clear=mode=='clear',erase=mode=='erase')
    torch.testing.assert_close(z.softmax(-1)[0],frames[-1][-4:])
    return torch.stack(frames)


if __name__=='__main__':
    torch.set_num_threads(2)
    prompts=list(requests())
    records=json.loads(subprocess.check_output(['node','-e',JS],cwd=ROOT,input=json.dumps(prompts).encode()))
    assert len(records)==len(prompts)
    nets={name:load_model(ROOT/'runs'/group/'seed-1.pt') for name,group in
          [('primary','primary'),('reset','retention')]}
    peak=0
    ticks=0
    for js,(*args,variant) in zip(records,prompts):
        values=torch.tensor(js,dtype=torch.float64)
        ref=reference(nets[variant],*args)
        assert values.shape==ref.shape and torch.isfinite(values).all()
        assert values[-1,-4:].argmax()==ref[-1,-4:].argmax()
        peak=max(peak,float((ref-values).abs().max()))
        ticks+=len(ref)
    print(len(prompts),'histories',ticks,'frames, maximum absolute error',peak)
    assert peak<.00005
