"""Check all 16 signal norms, 16 scaled memory norms and 22 probabilities at each tick."""
from pathlib import Path
import json
import random
import subprocess
import torch
from model import load_model

ROOT=Path(__file__).resolve().parent
JS="""
global.window=global;
require('./viewer/engine.js');
const inputs=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const result=inputs.map(x=>Recall14.infer(...x).frames.map(f=>[...f.fast,...f.slow,...f.prob]));
process.stdout.write(JSON.stringify(result));
"""


def requests():
    rng=random.Random(2092)
    for mode in ('normal','cut','erase'):
        for length in [0,1,2,5,8,12,32,64,96]:
            for r in range(4):
                p=rng.randrange(16)
                turns=[]
                for _ in range(length):
                    who,which=(p,r) if rng.random()<.6 else (rng.randrange(16),rng.randrange(4))
                    a=rng.randrange(8)
                    v=20 if a in (2,3,5) else rng.randrange(16) if which else rng.randrange(16,20)
                    turns.append([a,who,which,v])
                yield [turns,p,r,mode]
        yield [[[0,8,3,9],[1,8,3,10]],8,3,mode]
        yield [[[0,6,0,18],[1,6,0,19],[2,6,0,20]],6,0,mode]


@torch.inference_mode()
def reference(net,turns,p,r,mode):
    state=net.initial(1)
    x=torch.tensor([turns+[[5,p,r,20]]])
    frames=[]
    for t,pulse in enumerate(list(net.encode(x).unbind(1))+[None]*6):
        if t==len(turns) and mode=='erase':state=net.initial(1)
        state=net.step(state,pulse,cut=mode=='cut')
        m,s=state
        magnitude=m.flatten(2).norm(dim=-1)
        frames.append(torch.cat((s[:,:,:64].norm(dim=-1),magnitude/(1+magnitude),
                                 net.output(state).softmax(-1)),1)[0])
    z=net(x,cut=mode=='cut',erase=mode=='erase')
    torch.testing.assert_close(z.softmax(-1)[0],frames[-1][-22:])
    return torch.stack(frames)


if __name__=='__main__':
    torch.set_num_threads(2)
    prompts=list(requests())
    records=json.loads(subprocess.check_output(['node','-e',JS],cwd=ROOT,input=json.dumps(prompts).encode()))
    assert len(records)==len(prompts)
    net=load_model(ROOT/'runs/main/seed-1.pt')
    peak=0
    ticks=0
    for js,args in zip(records,prompts):
        values=torch.tensor(js,dtype=torch.float64)
        ref=reference(net,*args)
        assert values.shape==ref.shape and torch.isfinite(values).all()
        assert values[-1,-22:].argmax()==ref[-1,-22:].argmax()
        peak=max(peak,float((ref-values).abs().max()))
        ticks+=len(ref)
    print(len(prompts),'histories',ticks,'frames, maximum absolute error',peak)
    assert peak<.00005
