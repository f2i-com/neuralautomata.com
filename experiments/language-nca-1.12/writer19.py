"""Interpret one report in context. A declined proposal has no executable action."""
import base64,json,re
import torch
from train19 import Features,LOCAL,WIDE,TYPES,positions,load
from language19 import KINDS
from writer18 import prepare,RETRACT
from lnca.tokens import FIELDS,PERSON,GROUPS,ROOT
from lnca.planner import EDGES

LIMITS={'assertion':.96,'field':.80,'direction':.90}
# Structural boundary only. The model handles uncertainty, hearsay and negation.
VETO=r'[?“”"]|\bretract\b'
REASONS=dict(veto='Please enter a single report without a question or quotation.',
    unsupported='Two distinct arguments must match a supported field.',
    semantic='The field or the direction is uncertain.',
    source='The source appears to be unverified.',
    qualified='The main claim is in doubt or has insufficient support.',
    aside='The uncertainty appears to concern another detail. Check the main claim.',
    clear='The writer interprets this as a definite report. Check the proposed action.')

def decide(item,meta,z):
    text,reg,src,year=item
    (q,_),args,retract=meta
    probs=z[:4].double().softmax(0).tolist()
    scores=dict(zip(KINDS,probs))
    scores['assertion']=sum(probs[:2])
    best=max(range(4),key=probs.__getitem__)
    i=int(z[4:11].argmax())
    f=FIELDS[i] if i<6 else None
    reverse=float(z[11].double().sigmoid())
    scores.update(field=float(z[4:11].double().softmax(0)[i]),
                  direction=max(reverse,1-reverse) if f in EDGES else 1.)
    candidate=None
    spans=dict(person=None,value=None)
    if f and len(args)==2:
        a,b=args
        if (reverse>.5 if f in EDGES else a[3]=='value'):a,b=b,a
        if a[1] in PERSON and b[1] in GROUPS[f] and a[1]!=b[1]:
            spans=dict(person=a[2],value=None if retract else b[2])
            candidate=['RETRACT' if retract else 'WRITE',src,a[1],f,'Unknown' if retract else b[1]]
    semantic=bool(candidate and all(scores[k]>=LIMITS[k] for k in ('field','direction')))
    neural=semantic and scores['assertion']>=LIMITS['assertion']
    veto=bool(re.search(VETO,q,re.I))
    approved=neural and not veto
    reason=('veto' if veto else 'unsupported' if not candidate else 'semantic' if not semantic
            else ('source' if best==3 else 'qualified') if not neural else KINDS[best])
    return dict(text=text,year=year,approved=approved,action=candidate if approved else None,
        spans=spans,candidate=candidate,reason=REASONS[reason],kind=KINDS[best],scores=scores,
        confidence=min(scores[k] for k in LIMITS),veto=veto,semantic=semantic,neural=neural)

class Writer19:
    def __init__(self,seed=11,features=None):
        self.model=load(seed)
        self.features=features or Features()

    @torch.inference_mode()
    def details(self,items):
        out=[]
        for start in range(0,len(items),128):
            batch=items[start:start+128]
            meta=[prepare(*row) for row in batch]
            records=self.features.extract([m[0] for m in meta])
            x=self.features.matrix(records)[:,:,:448]
            pos=torch.zeros(x.shape[:2],dtype=torch.long)
            for j,((words,_,_),(_,args,_)) in enumerate(zip(records,meta)):
                pos[j,:len(words)]=torch.tensor(positions(args,len(words)))
            out.extend(decide(*r) for r in zip(batch,meta,self.model(x,pos),strict=True))
        return out

    def decode(self,text,reg,source='S0',year=None):
        return self.details([(text,reg,source,year)])[0]

def export():
    weights={k:base64.b64encode(t.numpy().astype('<f4').tobytes()).decode() for k,t in load().state_dict().items()}
    h=dict(weights=weights,limits=LIMITS,veto=VETO,retract=RETRACT,reasons=REASONS,
           local=LOCAL,wide=WIDE,kinds=KINDS,types=TYPES)
    return ('window.HEADS19='+json.dumps(h,separators=(',',':'))+';\n').encode()

if __name__=='__main__':(ROOT/'viewer/heads19.js').write_bytes(export())
