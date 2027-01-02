"""Infer typed, grounded writes. Only the action field is eligible for storage."""
import base64,json,re
import torch
from train18 import load,markers,WINDOW,Features
from lnca.tokens import ROOT,FIELDS,PERSON,GROUPS,SOURCE
from lnca.planner import EDGES
from history17 import ordinal

LIMITS={'assertion':.97,'field':.80,'direction':.85}
# An extra veto, independent of the neural assertion score. No positive keyword rules.
CUES=r"\?|[“”" + '"' + r"]|n['’]t\b|\b(?:no(?! doubt)|not|never|cannot|den(?:y|ies|ied)|false|untrue|wrong|doubt(?:ful)?|unsure|uncertain|unclear|unconfirmed|unverified|maybe|perhaps|may|might|could|would|should|will|likely|unlikely|presumably|probable|probably|possibly|possible|seems?|appears?|allegedly|apparently|reportedly|supposedly|hearsay|gossip|rumou?rs?|said|say|says|told|heard|hear|claims?|guess|think|suspect|believe|suppose|assum(?:e|ing)|imagine|imagining|if|unless|whether|hypothetical|pretend|wish|used to|retract|either|or)\b"
RETRACT=r"^\s*I retract that\s+"

def prepare(text,reg,src,year):
    if src not in SOURCE:raise ValueError('Unknown source.')
    ordinal(year)
    prefix=re.match(RETRACT,text,re.I)
    q=(' '*prefix.end()+text[prefix.end():]) if prefix else text
    args,mapped=markers(q,reg)
    return (q,mapped),args,bool(prefix)

def decide(item,meta,z):
    text,reg,src,year=item
    (q,_),args,retract=meta
    i=int(z[1:8].argmax())
    f=FIELDS[i] if i<6 else None
    reverse=float(z[8].sigmoid())
    scores=dict(assertion=float(z[0].sigmoid()),field=float(z[1:8].softmax(0)[i]),
                direction=max(reverse,1-reverse) if f in EDGES else 1.)
    candidate=None
    spans=dict(person=None,value=None)
    if f and len(args)==2:
        a,b=args
        if (reverse>.5 if f in EDGES else a[3]=='value'):a,b=b,a
        if a[1] in PERSON and b[1] in GROUPS[f] and a[1]!=b[1]:
            spans=dict(person=a[2],value=None if retract else b[2])
            candidate=['RETRACT' if retract else 'WRITE',src,a[1],f,'Unknown' if retract else b[1]]
    veto=bool(re.search(CUES,q,re.I))
    semantic=bool(candidate and all(scores[k]>=LIMITS[k] for k in ('field','direction')))
    neural=semantic and scores['assertion']>=LIMITS['assertion']
    ok=neural and not veto
    reason=('Uncertain, denied or conditional wording.' if veto else
            'The model did not find a supported assertion.' if scores['assertion']<LIMITS['assertion'] else
            'Expected two distinct arguments matching a supported field.' if not candidate else
            'Uncertain field or relationship direction.' if not semantic else
            'Supported by the statement. Check the proposed action.')
    return dict(text=text,year=year,approved=ok,action=candidate if ok else None,
                candidate=candidate,spans=spans,confidence=min(scores.values()),scores=scores,
                reason=reason,veto=veto,semantic=semantic,neural=neural)

class Writer18:
    def __init__(self,seed=11,features=None):
        self.features=features or Features()
        self.model=load(seed)

    @torch.inference_mode()
    def details(self,items):
        result=[]
        for start in range(0,len(items),128):
            batch=items[start:start+128]
            data=[prepare(*row) for row in batch]
            rec=self.features.extract([m[0] for m in data])
            logits=self.model(self.features.matrix(rec)[:,:,:448])
            result.extend(decide(*args) for args in zip(batch,data,logits))
        return result

    def decode(self,text,reg,source='S0',year=None):
        return self.details([(text,reg,source,year)])[0]

def export():
    weights={k:base64.b64encode(t.numpy().astype('<f4').tobytes()).decode() for k,t in load().state_dict().items()}
    h=dict(weights=weights,limits=LIMITS,cues=CUES,retract=RETRACT,window=WINDOW)
    return ('window.HEADS18='+json.dumps(h,separators=(',',':'))+';\n').encode()

if __name__=='__main__':
    (ROOT/'viewer/heads18.js').write_bytes(export())
