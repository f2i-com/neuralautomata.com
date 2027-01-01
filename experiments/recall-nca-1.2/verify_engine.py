"""Compare all 2,880 held-out browser predictions plus selected full traces to PyTorch."""
import json
from pathlib import Path
import subprocess
import torch
from binding import data, load_model

ROOT = Path(__file__).resolve().parent
JS = """
global.window=global;
require('./viewer/engine.js');
const requests=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const results=requests.map(([kind,x,cut,trace])=>{
  const {fold,frames}=Binding.infer(kind,x,cut);
  return [fold,trace?frames.map(f=>[...f.fast,...f.slow,...f.prob]):frames[14].prob];
});
process.stdout.write(JSON.stringify(results));
"""


def trace(model,x,cut):
    net = model.core
    words = model.alphabet[x].transpose(1,2).flatten(0,1) if model.shared else x
    state = net.initial(words.size(0))
    frames = []
    for ids in list(words.unbind(1))+[None]*7:
        state,_ = net.step(state,ids,cut=cut)
        rms = [s.reshape(len(x),-1,16,19).square().mean((1,3)).sqrt() for s in state[:2]]
        probs = net.read(state).reshape(len(x),-1,4).mean(1).softmax(1)
        frames.append(torch.cat([*rms,probs],1))
    return torch.stack(frames,1)


@torch.inference_mode()
def main():
    torch.set_num_threads(2)
    requests = []
    expected = []
    examples = [2,37,65,95,130,189]
    for kind in ['baseline','shared','unique']:
        for fold in range(5):
            group = 'geometry' if kind=='unique' else 'main'
            net = load_model(ROOT/'runs'/group/f'{kind}-f{fold}-s1.pt')
            x,y = data(fold,True)
            answer = net(x).softmax(-1)
            for row,p in zip(x.tolist(),answer):
                requests.append([kind,row,False,False])
                expected.append((fold,p))
            for cut in [False,True]:
                frames = trace(net,x[examples],cut)
                torch.testing.assert_close(frames[:,-1,-4:],net(x[examples],cut=cut).softmax(-1),
                                           rtol=2e-5,atol=2e-5)
                for row,f in zip(x[examples].tolist(),frames):
                    requests.append([kind,row,cut,True])
                    expected.append((fold,f))
    raw = subprocess.check_output(['node','-e',JS],input=json.dumps(requests).encode('ascii'),cwd=ROOT)
    results = json.loads(raw)
    assert len(results)==len(expected)
    max_diff = [0.,0.]
    cases = [0,0]
    for (fold,ref),(other,values) in zip(expected,results):
        assert fold==other
        act = torch.tensor(values,dtype=torch.float64)
        index = ref.ndim-1
        cases[index] += 1
        max_diff[index] = max(max_diff[index],(act-ref).abs().max().item())
        if not index:
            assert act.argmax()==ref.argmax()
    print('Final predictions and full traces',cases,'maximum absolute differences',max_diff)
    assert max(max_diff)<5e-5


if __name__=='__main__':
    main()
