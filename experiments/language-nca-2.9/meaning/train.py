"""Learn a small symmetric verifier. No test files are opened."""
import torch,json,time,sys,hashlib
from pathlib import Path
root=Path(__file__).resolve().parent
data=json.loads((root/'pairs.json').read_text())
torch.set_num_threads(1)
torch.use_deterministic_algorithms(True)
def tensors(rows):
    return torch.tensor([t['f'] for t in rows],dtype=torch.float64),torch.tensor([t['y'] for t in rows],dtype=torch.float64)
val=data['validation']
vx,vy=tensors(val)
allowed=torch.tensor([not t['veto'] for t in val])
far=torch.tensor([t['kind']=='far' for t in val])
def curve(s,mask):
    rows=[]
    for t in range(101):
        a=(s>=t/100)&mask
        rows.append(dict(threshold=t/100,tp=int((a&(vy==1)).sum()),fp=int((a&(vy==0)).sum()),far=int((a&far).sum())))
    return rows
def choose(curves,k):
    options=[v for v in curves[k] if v['fp']==0 and v['threshold']>=.2]
    return max(options,key=lambda t:(t['tp'],t['far'],-t['threshold'])) if options else dict(threshold=1.01,tp=0,fp=0,far=0)
def fit(rows,epochs):
    x,y=tensors(rows)
    avg=x.mean(0);sd=x.std(0).clamp(min=.08)
    norm=lambda z:((z-avg)/sd).clamp(-4,4)
    x=norm(x)
    heads=[];scores=[]
    for seed in (11,23,47):
        torch.manual_seed(seed)
        m=torch.nn.Sequential(torch.nn.Linear(x.shape[1],12),torch.nn.Tanh(),torch.nn.Linear(12,1)).double()
        opt=torch.optim.AdamW(m.parameters(),lr=.022,weight_decay=.04)
        for epoch in range(epochs):
            loss=torch.nn.functional.binary_cross_entropy_with_logits(m(x).flatten(),y)
            opt.zero_grad();loss.backward();opt.step()
        a,_,b=m
        heads.append(dict(w=a.weight.tolist(),b=a.bias.tolist(),out=b.weight[0].tolist(),bias=b.bias.item()))
        scores.append(m(norm(vx)).flatten().sigmoid().detach())
    pred=torch.stack(scores).mean(0)
    curves={'head':curve(pred,allowed),'raw':curve(pred,True),'cosine':curve(vx[:,0],True),'lexical':curve(vx[:,1],True)}
    cut={k:choose(curves,k) for k in curves}
    model=dict(mean=avg.tolist(),sd=sd.tolist(),heads=heads,cutoffs={k:v['threshold'] for k,v in cut.items()})
    report=dict(seeds=[11,23,47],version=torch.__version__,epochs=epochs,parameters=sum(t.numel() for t in m.parameters())*3,fit=len(y),validation=len(vy),selection=cut,curves=curves)
    return model,report
start=time.perf_counter()
options=[]
for name,rows in [('conversation',data['train'][:384]),('with short cues',data['train']),('with names',data['train'][:384]+data['old']),('all',data['train']+data['old'])]:
    for epochs in [35,80,140]:
        model,report=fit(rows,epochs)
        report['mix']=name
        pick=report['selection']['head']
        print(name,epochs,pick,flush=True)
        options.append((model,report))
model,report=max(options,key=lambda t:(t[1]['selection']['head']['tp'],t[1]['selection']['head']['far'],-t[1]['epochs']))
print('Selected',report['mix'],report['epochs'],model['cutoffs'])
report['options']=[dict(mix=r['mix'],epochs=r['epochs'],**r['selection']['head']) for m,r in options]
text='globalThis.PairWeights='+json.dumps(model,separators=(',',':'))+';\n'
path=root.parent/'chat/pair-weights.js'
if '--verify' in sys.argv:
    assert text==path.read_text()
else:
    path.write_text(text,newline='\n')
    report['seconds']=time.perf_counter()-start
    (root/'fit.json').write_text(json.dumps(report,indent=2)+'\n',newline='\n')
print('Verifier',len(text),'bytes',hashlib.sha256(text.encode()).hexdigest())
