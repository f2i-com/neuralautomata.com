"""Resolve uncertainty separately for each proposed fact. No writes during inference."""
import base64,json,re
import torch
from lnca.io import ROOT
from lnca.tokens import PERSON,GROUPS,SOURCE,FIELDS
from lnca.planner import EDGES
from history17 import ordinal
from reports110 import POLICY
from train110 import Features,TOKEN,encode,marks,load,LOCAL,WIDE,FAR,TYPES,CUTS

LIMITS={'review':.94,'field':.80,'direction':.88,'hold':.28,'cue':.55}
REASON={
    'empty':'Use one or two complete claims, each with two registered arguments.',
    'bounds':'Enter a report of at most 300 characters and 80 words or punctuation marks.',
    'unsafe':'Separate quoted statements, questions and retractions from other reports.',
    'missing':'The model could not identify two compatible arguments.',
    'pair':'Two proposals target the same fact. Restate one update at a time.',
    'weak':'Uncertain field or direction. Rephrase this claim.',
    'denied':'Possible denial or unsupported claim. No change.',
    'review':'The model reads this as a definite claim. Check the proposed change.',
    'ask':'Confirm this particular fact before reviewing a write.',
    'undo':'Confirm the retraction explicitly in a separate definite report.'}
RET=r'^\s*I retract that\s+'
UNSAFE=r'[?“”"]|\bretract\b'

def description(op,reg):
    names={v:k for k,v in reg.items()}
    _,_,p,f,v=op
    verb=dict(city='lives in',job='works as '+('an' if v=='artist' else 'a'),colour='likes').get(f,f)
    return f'{names[p]} {verb} {names.get(v,v)}'

def prepare(item):
    text,reg,source,year=item
    ordinal(year)
    if source not in SOURCE:raise ValueError('Unknown source.')
    m=re.match(RET,text,re.I)
    q=' '*m.end()+text[m.end():] if m else text
    matches=list(TOKEN.finditer(q))
    words=[w[0] for w in matches]
    if len(text)>300 or not words or len(words)>80 or any(len(w)>40 for w in words):
        raise ValueError(REASON['bounds'])
    args,slots=encode(words,reg)
    spans=[list(w.span()) for w in matches]
    result=dict(text=text,source=source,year=year,claims=[],reason='')
    if len(args) not in (2,4):result['reason']=REASON['empty']
    if re.search(UNSAFE,q,re.I) or m and len(args)>2:result['reason']=REASON['unsafe']
    return result,(q,slots),args,words,spans,bool(m)

def decode_claim(item,meta,j,z,t):
    text,reg,source,year=item
    _,_,args,words,spans,undo=meta
    a,b=args[2*j:2*j+2]
    scores=dict(zip(('review','ask','hold'),z[:3].double().softmax(0).tolist()))
    fp=z[3:10].double().softmax(0)
    f=FIELDS[int(fp.argmax())] if int(fp.argmax())<6 else None
    reverse=float(z[10].double().sigmoid())
    scores.update(field=float(fp.max()),direction=max(reverse,1-reverse) if f in EDGES else 1.)
    if reverse>.5 if f in EDGES else a[2]!=1:a,b=b,a
    claim=None
    evidence=dict(person=None,value=None)
    if f and a[1] in PERSON and b[1] in GROUPS[f] and a[1]!=b[1]:
        claim=['RETRACT' if undo else 'WRITE',source,a[1],f,'Unknown' if undo else b[1]]
        evidence=dict(person=spans[a[0]],value=None if undo else spans[b[0]])
    tags=t[:len(words)].double().sigmoid().tolist()
    core=[k for k,(c,_) in enumerate(tags) if c>=.50]
    cue=[k for k,(_,s) in enumerate(tags) if s>=LIMITS['cue'] and words[k].isalnum()]
    def span(indices):
        return [spans[min(indices)][0],spans[max(indices)][1]] if indices else None
    raw=POLICY[int(z[:3].argmax())]
    if not claim:key='missing'
    elif any(scores[k]<LIMITS[k] for k in ('field','direction')):key='weak'
    elif scores['hold']>=LIMITS['hold'] or raw=='HOLD':key='denied'
    elif scores['review']>=LIMITS['review'] and not cue:key='review'
    else:key='undo' if undo else 'ask'
    status={'ask':'ASK','review':'REVIEW'}.get(key,'HOLD')
    question=f'Can you confirm that {description(claim,reg)}?' if status=='ASK' else None
    return dict(index=j,status=status,raw=raw,candidate=claim,spans=evidence,claim=span(core),
                cue=span(cue),cue_tokens=cue,claim_tokens=core,scores=scores,reason=REASON[key],question=question)

class Writer110:
    def __init__(self,seed=11,features=None):
        self.model=load(seed)
        self.features=features or Features()

    @torch.inference_mode()
    def details(self,items):
        meta=[prepare(item) for item in items]
        todo=[(i,j) for i,m in enumerate(meta) if not m[0]['reason'] for j in range(len(m[2])//2)]
        for offset in range(0,len(todo),128):
            chunk=todo[offset:offset+128]
            records=self.features.extract([meta[i][1] for i,j in chunk])
            x=self.features.matrix(records)[:,:,:448]
            loc=torch.zeros((*x.shape[:2],2),dtype=torch.long)
            for k,(i,j) in enumerate(chunk):
                _,_,args,words,_,_=meta[i]
                loc[k,:len(words)]=torch.tensor(marks(words,args,j)).T
            logits,tags=self.model(x,loc)
            for (i,j),z,t in zip(chunk,logits,tags,strict=True):
                meta[i][0]['claims'].append(decode_claim(items[i],meta[i],j,z,t))
        for result,*_ in meta:
            cs=result['claims']
            if len(cs)==2 and all(c['candidate'] for c in cs) and cs[0]['candidate'][1:4]==cs[1]['candidate'][1:4]:
                for c in cs:c.update(status='HOLD',reason=REASON['pair'],question=None)
        return [m[0] for m in meta]

    def decode(self,text,reg,source='S0',year=None):
        return self.details([(text,reg,source,year)])[0]

def resolve(report,replies=()):
    """A yes makes one named claim eligible for review. It never commits it."""
    claims=report['claims']
    if len(replies)>len(claims):raise ValueError('Too many replies.')
    answers=list(replies)+[None]*(len(claims)-len(replies))
    for c,r in zip(claims,answers):
        if c['status']=='ASK' and r not in ('yes','no','unsure'):raise ValueError('Answer each clarification first.')
        if c['status']!='ASK' and r is not None:raise ValueError('Unexpected reply.')
    rows=[]
    for c,r in zip(claims,answers):
        ok=c['status']=='REVIEW' or c['status']=='ASK' and r=='yes'
        text=report['text']
        if c['status']=='ASK' and ok:text+='\n'+c['question']+' Yes.'
        rows.append(dict(action=c['candidate'] if ok else None,spans=c['spans'],approved=ok,text=text,year=report['year']))
    return rows

def export():
    weights={k:base64.b64encode(t.numpy().astype('<f4').tobytes()).decode() for k,t in load().state_dict().items()}
    h=dict(weights=weights,limits=LIMITS,cuts=CUTS,local=LOCAL,wide=WIDE,far=FAR,types=TYPES,
           policy=POLICY,reasons=REASON,unsafe=UNSAFE,retract=RET)
    return ('window.HEADS110='+json.dumps(h,separators=(',',':'))+';\n').encode()
if __name__=='__main__':(ROOT/'viewer/heads110.js').write_bytes(export())
