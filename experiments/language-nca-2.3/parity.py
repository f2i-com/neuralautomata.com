"""Reconstruct the CPU network from the exact distributed weights and compare all trace logits."""
import json,subprocess,sys
from pathlib import Path
import torch
from torch import nn
root=Path(__file__).resolve().parent
p=json.loads((root/'viewer/event-weights.js').read_text().split('=',1)[1].strip()[:-1])
data=json.loads((root/'results/parity.json').read_text())
width=p['width'];vocab=p['vocab'];labels=p['labels'];length=p['limit']
torch.set_num_threads(2)
model=nn.ModuleDict(dict(emb=nn.Embedding(len(vocab),16,padding_idx=0),rnn=nn.GRU(16,width,batch_first=True,bidirectional=True),out=nn.Linear(2*width,len(labels))))
model.load_state_dict({k:torch.tensor(p['weights'][k]).reshape_as(v) for k,v in model.state_dict().items()})
inputs=torch.tensor([[vocab.index(w) for w in x['tokens']]+[0]*(length-len(x['tokens'])) for x in data])
native=torch.tensor([x['logits'] for x in data],dtype=torch.float64)
with torch.no_grad():
    model.double().eval()
    cpu=model.out(model.rnn(model.emb(inputs))[0][:,0])
source="""(async()=>{await require('./viewer/runtime.cjs').start();
console.log(JSON.stringify(require('./results/parity.json').map(r=>Events23.predict(r.tokens).logits)))})();"""
js=torch.tensor(json.loads(subprocess.check_output(['node','-e',source],cwd=root)),dtype=torch.float64)
assert torch.equal(cpu.argmax(1),js.argmax(1)) and torch.equal(js.argmax(1),native.argmax(1))
report=dict(examples=len(data),matched=len(data),max_abs_logit_js_vs_cpu_double=float((cpu-js).abs().max()),
    max_abs_logit_js_vs_training_cuda=float((native-js).abs().max()))
assert report['max_abs_logit_js_vs_cpu_double']<1e-9
assert report['max_abs_logit_js_vs_training_cuda']<.005
print(report)
if '--save' in sys.argv:(root/'results/parity-report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8',newline='\n')
