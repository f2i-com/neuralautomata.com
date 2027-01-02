"""Fit CPU controls, choose thresholds using validation only, write browser weights."""
import hashlib, json, subprocess, time, platform, os
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from families import create,texts,HOME,ACTIONS

torch.set_num_threads(2)
torch.use_deterministic_algorithms(True)
CONDITIONS = (0,0.25,1)
SEEDS = (11,23,47)
EPOCHS = 35
H = 36
POS = ('near','distant')
def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
def put(file,obj):
    (HOME/file).write_text(json.dumps(obj,separators=(',',':'),ensure_ascii=False,allow_nan=False)+'\n',encoding='utf8',newline='\n')
def read(file):
    return json.loads((HOME/file).read_bytes())

def encode(sentences):
    out=subprocess.run(['node','features.cjs'],input=json.dumps(sentences).encode(),capture_output=True,check=True,cwd=HOME)
    features,base=zip(*json.loads(out.stdout))
    return torch.tensor(features,dtype=torch.float32),np.array(base)
def val_candidates(rows,index):
    # Use each probe with one approved lesson and with one distractor.
    l=[]; m=[]; r=[]; truth=[]; second=[]
    for j,row in enumerate(rows):
        for name,t in row['probes'].items():
            for two in (False,True):
                l.append(index[row['lessons'][0]])
                m.append(index[t])
                r.append(index[rows[(j+6)%len(rows)]['lessons'][0]])
                truth.append(name in POS)
                second.append(two)
    return tuple(map(np.array,[l,m,r,truth,second]))
def tune(z,val,cutoffs,margins):
    l,m,r,y,two=val
    scores=(z[l]*z[m]).sum(axis=1)
    rivals=np.where(two,(z[r]*z[m]).sum(axis=1),-1.)
    good=scores>=rivals
    best=None
    for c in cutoffs:
        for margin in margins:
            used=(np.maximum(scores,rivals)>=c)&(np.abs(scores-rivals)>=margin)
            tp=int((used&y&good).sum())
            fp=int((used&~(y&good)).sum())
            score=(tp-4*fp,-fp,-margin,c)
            if best is None or score>best[0]:best=(score,dict(cutoff=round(c,4),margin=margin,tp=tp,fp=fp,utility=score[0],positives=int(y.sum()),negatives=int((~y).sum())))
    return best[1]
def fit(train,idx,x,seed,weight):
    torch.manual_seed(seed)
    projection=nn.Linear(x.shape[1],H)
    head=nn.Linear(H,len(ACTIONS))
    params=list(projection.parameters())+list(head.parameters())
    optim=torch.optim.AdamW(params,lr=.008,weight_decay=.003)
    l=[];pos=[];neg=[];labels=[]
    for row in train:
        l.append(idx[row['lessons'][0]])
        pos.append([idx[t] for n,t in row['probes'].items() if n in POS])
        neg.append([idx[t] for n,t in row['probes'].items() if n not in POS])
        labels.append(ACTIONS.index(row['primary']))
    labels=torch.tensor(labels)
    l,pos,neg=map(torch.tensor,(l,pos,neg))
    for epoch in range(EPOCHS):
        for rows in torch.randperm(len(train)).split(50):
            # Sample complete families. Both positives and all contrasts
            # accompany their reviewed anchor in every minibatch.
            a,p,n=(projection(x[t[rows]]).tanh() for t in (l,pos,neg))
            logits=head(torch.cat([a[:,None,:],p],dim=1)).flatten(0,1)
            classification=F.cross_entropy(logits,labels[rows].repeat_interleave(3))
            ap=F.cosine_similarity(a[:,None,:],p,dim=-1)
            an=F.cosine_similarity(a[:,None,:],n,dim=-1)
            contrast=.5*(F.softplus(10*(.6-ap)).mean()+F.softplus(10*(an-.6)).mean())
            loss=classification+weight*contrast
            optim.zero_grad()
            loss.backward()
            optim.step()
    return {k:v.detach().flatten().numpy().round(7).astype(float).round(7).tolist() for k,v in projection.named_parameters()}

def run():
    t=time.perf_counter()
    sets=create()
    # Keep held-out files sealed during fitting. No transfer or kit examples
    # are sent through the featuriser from this training process.
    train=sets['fit'];validation=sets['validation']
    corpus=texts(train+validation);idx={s:i for i,s in enumerate(corpus)}
    x,base=encode(corpus)
    val=val_candidates(validation,idx)
    cutoffs=[round(v/100,2) for v in range(-20,101,2)]
    margins=[0,.02,.05,.1,.2,.3,.4]
    cutoff=tune(base,val,cutoffs,[0])
    models={}
    summary=[]
    for seed in SEEDS:
        for coefficient in CONDITIONS:
            model=fit(train,idx,x,seed,coefficient)
            w=np.array(model['weight']).reshape(H,-1)
            z=np.tanh(x.numpy().astype(float)@w.T+np.array(model['bias']))
            z/=np.linalg.norm(z,axis=1,keepdims=True).clip(min=1e-9)
            setting=tune(z,val,cutoffs,margins)
            name=f's{seed}_w{coefficient}'
            models[name]=dict(model,cutoff=setting['cutoff'],margin=setting['margin'])
            summary.append(dict(name=name,seed=seed,weight=coefficient,**setting))
            print(name,setting,flush=True)
    # Pick the single pair-loss multiplier with greatest validation utility
    # averaged across seeds. Browser inference uses seed 11, never a best seed.
    value=lambda c:sum(r['utility'] for r in summary if r['weight']==c)
    chosen=max(CONDITIONS[1:],key=value)
    code='// Experimental matched-pair encoder. Rebuild with contrast/train.py.\nglobalThis.ContrastWeights='+json.dumps(models[f's11_w{chosen}'],separators=(',',':'))+';\n'
    (HOME/'../chat/contrast-weights.js').write_text(code,encoding='utf8',newline='\n')
    put('models.json',models)
    files=['PROTOCOL.md','families.py','train.py','features.cjs','fit.json','validation.json','transfer.json','models.json','../chat/contrast.js','../chat/contrast-weights.js','../chat/continual.js','../chat/vectors.js']
    put('fit-report.json',dict(sha256={p:digest(HOME/p) for p in files},cutoff=cutoff,scores=summary,weight=chosen,seeds=SEEDS,epochs=EPOCHS,hidden=H,features=int(x.shape[1]),trainFamilies=len(train),validationFamilies=len(validation),cpu=platform.processor(),torch=torch.__version__,numpy=np.__version__,threads=torch.get_num_threads(),seconds=round(time.perf_counter()-t,3),device='CPU',browserBytes=len(code.encode())))
    print('chosen',chosen,'size',len(code.encode()),'control',cutoff,'elapsed',time.perf_counter()-t,flush=True)
if __name__=='__main__':run()
