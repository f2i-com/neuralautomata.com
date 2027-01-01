"""Small optional diagnostic on observable source rows. No labels or future data as inputs."""
import json
import time
import numpy as np
from .histories import manifest, simulate, oracle, OUT, save, EPS, seal

VIEWS=('instant','past4','upstream')
WEIGHTS=(.25,1.,4.)

def observable(now,past=None,upstream=None):
    """Candidate-invariant features. Mean pairwise difference distinguishes two pure
    opposing rows from two identical mixtures even if the pooled candidate scores tie.
    """
    mass=now.sum(-1)
    active=mass>0
    norm=now/np.where(active,mass,1.)[...,None]
    ref=norm.sum(-2)/np.maximum(active.sum(-1,keepdims=True),1)
    offset=(np.abs(norm-ref[...,None,:]).sum(-1)*active*.5).astype('f')
    spread=1.-norm.max(-1)
    features=[mass,np.sqrt(mass),active.astype('f'),offset,spread*active]
    if past is not None:
        features.append(np.abs(now-past).max(-1))
    if upstream is not None:
        features.append(np.abs(now-upstream).max(-1))
    return np.stack(features,axis=-1).astype('f')

def inputs(path,upstream):
    return observable(path[:,7:72],path[:,3:68],upstream)

def predict(state,x):
    # Same shared row encoder for every speaker, then two permutation-invariant reductions.
    def layer(x,k):
        return x @ np.asarray(state[k+'.weight'],dtype='f').T + np.asarray(state[k+'.bias'],dtype='f')
    z=np.tanh(layer(x[...,:len(state['encoder.weight'][0])],'encoder'))
    h=np.concatenate([z.mean(-2),z.max(-2)],axis=-1)
    return layer(h,'evidence').argmax(-1),layer(h,'motion')[...,0]>0

def heuristic(x,cfg):
    # Weak reports can disappear numerically. The spread term discounts shared mixtures.
    evidence=np.where(x[...,0].max(-1)==0,0,
        np.where((x[...,3]-.5*x[...,4]).max(-1)>cfg['difference'],2,1))
    return evidence,x[...,5].max(-1)>cfg['movement']

def confusion(y,p,k):
    valid=y>=0
    return np.bincount(y[valid].astype(int)*k+p[valid].astype(int),minlength=k*k).reshape(k,k)

def f1(mat):
    return float(np.mean(2*mat.diagonal()/np.maximum(mat.sum(0)+mat.sum(1),1)))

def labels(meta):
    return np.array([r['evidence'] for r in meta],np.int64)[:,None].repeat(65,1)

def performance(true,pred):
    res={}
    for name,y,p,k in zip(('evidence','motion'),true,pred,(3,2)):
        cm=confusion(y,p,k)
        res[name]=dict(f1=f1(cm),matrix=cm.tolist(),censored=int((y<0).sum()))
    res['selection']=(res['evidence']['f1']+res['motion']['f1'])/2
    return res

def data(part):
    meta,path,upstream=simulate(manifest(part))
    states,_=oracle(path)
    return inputs(path,upstream), (labels(meta),states[:,:,EPS.index(.01)])

def train():
    import torch
    from torch import nn
    torch.set_num_threads(1)
    class Detector(nn.Module):
        def __init__(self,d):
            super().__init__()
            self.encoder=nn.Linear(d,16)
            self.evidence=nn.Linear(32,3)
            self.motion=nn.Linear(32,1)

        def forward(self,x):
            z=torch.tanh(self.encoder(x))
            h=torch.cat((z.mean(1),z.amax(1)),1)
            return self.evidence(h),self.motion(h)[:,0]

    seal()
    print('Generating training and validation trajectories',flush=True)
    x_train,(y_train,m_train)=data('train')
    x_val,truth=data('validation')
    tuned={}
    log=[]
    for a in (.01,.05,.1,.2):
        for b in (0,.0001,.001,.005,.01,.02):
            cfg=dict(difference=a,movement=b)
            result=performance(truth,heuristic(x_val,cfg))
            if result['selection']>tuned.get('selection',-1):tuned=dict(**cfg,**result)
    models=dict(heuristic=tuned)
    x=torch.from_numpy(x_train.reshape(-1,8,7))
    y=torch.from_numpy(y_train.flatten())
    m=torch.from_numpy(m_train.flatten()).float()
    for d,view in enumerate(VIEWS,5):
        best=-1
        for scale in WEIGHTS:
            torch.manual_seed(17000)
            rng=torch.Generator().manual_seed(17000)
            model=Detector(d)
            start=time.perf_counter()
            opt=torch.optim.Adam(model.parameters(),lr=.01)
            steps=0
            for _ in range(6):
                for idx in torch.randperm(len(x),generator=rng).split(512):
                    e,s=model(x[idx,:,:d])
                    mask=m[idx]>=0
                    loss=nn.functional.cross_entropy(e,y[idx])
                    loss+=scale*nn.functional.binary_cross_entropy_with_logits(s[mask],m[idx][mask])
                    opt.zero_grad()
                    loss.backward()
                    opt.step()
                    steps+=1
            state={k:v.detach().numpy().tolist() for k,v in model.state_dict().items()}
            result=performance(truth,predict(state,x_val))
            params=sum(p.numel() for p in model.parameters())
            log.append(dict(view=view,scale=scale,steps=steps,parameters=params,
                            float32_bytes=params*4,evidence=result['evidence']['f1'],
                            motion=result['motion']['f1'],selection=result['selection']))
            if result['selection']>best:
                best=result['selection']
                models[view]=dict(scale=scale,validation=result,state=state)
            print(view,scale,result['selection'],round(time.perf_counter()-start,2),'s',flush=True)
    models['chosen']=max(VIEWS,key=lambda key:models[key]['validation']['selection'])
    print('Validation chose',models['chosen'],flush=True)
    save('validation.csv',log)
    (OUT/'models.json').write_text(json.dumps(models,indent=1)+'\n')

if __name__=='__main__':train()
