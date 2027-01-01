"""Scope selection and source-bound ellipsis on the frozen 1.8 cellular grid."""
import json,re
import numpy as np
from .previous import dialogue as prior
from .previous.dialogue import Reader,REL,VAL
from .previous.baseline.base.first_pass import normalize,old,ok
from .ellipsis import plan,match,strip,expand,REWRITE,MARK
from .scope import select

def claim(p,r,v):return p+' '+MARK[r]+' '+v+'.'
def valid_reports(rows):return [l for l in rows if l['act']=='report' and not l['error']]

def forms(s,source,group,pending):
    """Expand explicit lists before handing the remaining clauses to 1.8."""
    body=strip(s)
    if '?' in s or len(s)>600 or match('weak',body):return None
    variants=expand(body,source,group,pending)
    if variants:return variants
    for regex,template in REWRITE:
        if '(trusts|helps|follows)' in regex:
            test=re.match(regex,body,re.I)
            if not test or any(not test[i][0].isupper() or not ok(test[i]) for i in (1,3,4,5)):continue
        out,n=re.subn(regex,template,body,count=1,flags=re.I)
        if n:return [re.sub(r'\b(?:me|I)\b',lambda _:source,out,flags=re.I)+'.' if source else out+'.']
    return None

def descriptors(rows,text,people,sources,turn):
    """Store addresses and grammar only. Never cache a value or a transcript."""
    addresses={}
    for l in valid_reports(rows):
        k=(normalize(l['person']),l['relation'],normalize(l['source']))
        addresses.pop(k,None)
        addresses[k]=l
    reports=list(addresses.values())[-6:]
    if not reports:return []
    sequence=[]
    first_inside=bool(match('inside',text))
    trailing=bool(re.search(r',\s*(?:who|whom|whose|where)\b',text,re.I))
    for i,l in enumerate(reports):
        r=REL.index(l['relation'])
        passive=bool(r>=3 and match('passive',text) and (l['direction']=='second' or l['split']=='Reversed roles' or len(reports)==1))
        be=passive or (r==2 and not re.search(r'\b(?:work|works|earn|earns)\b',text,re.I)) or (r==1 and bool(re.search(r'\b(?:is|are|am) (?:now |still )?(?:based|living|in)\b',text,re.I)))
        inside=(i==0 if first_inside else i>0 and trailing) and len(reports)>1
        sequence.append(dict(p=old.find(people,l['person']),s=old.find(sources,l['source']),rel=r,verb='be' if be else 'do',
                             inside=inside,passive=passive,turn=turn))
    head=next((f for f in reversed(sequence) if not f['inside']),sequence[-1])
    core=[j for j,f in enumerate(sequence) if not f['inside'] and f['p']==head['p']]
    for i,f in enumerate(sequence):
        f.update(first=i==core[0],last=i==core[-1],root=f['p']==head['p'],single=len(core)==1,same=i>0 and f['p']==sequence[i-1]['p'])
    return sequence

def rejection(src,original,reason):
    return dict(act='aside',text=original,source=src or 'Narrator',reason=reason,error='',person='',value='',relation='',
                correction=False,inverse=False,direction='',pointer=None,split='No shared fact')

class Session(prior.Session):
    def __init__(self,net=None,capacity=16,exchange=True,context=True,mode='learned'):
        super().__init__(net,capacity,exchange,context)
        if mode not in ('learned','all','last','local'):raise ValueError(mode)
        self.policy=mode
        self.frames=[];self.gap=0;self.turn=0;self.group=[]

    def copy(self):
        b=super().copy()
        b.frames=[f.copy() for f in self.frames]
        b.group=self.group.copy()
        return b

    def clear_scope(self):
        self.frames=[];self.gap=0;self.group=[]

    def reuse(self,old_name,new):
        super().reuse(old_name,new)
        self.clear_scope()

    def reuse_speaker(self,old_name,new):
        super().reuse_speaker(old_name,new)
        self.clear_scope()

    def save(self,path):
        meta={k:getattr(self,k) for k in ('people','sources','ticks','phase','exchange','last','topic','context','pair','links',
                                          'pending','recent_question','frames','gap','turn','group','policy')}
        meta.update(seed=self.net.seed,clamp=list(self.clamp))
        np.savez_compressed(path,bank=self.bank,meta=json.dumps(meta))

    @classmethod
    def load(cls,path,net=None):
        g=super().load(path,net)
        with np.load(path,allow_pickle=False) as f:meta=json.loads(str(f['meta']))
        for k in ('frames','gap','turn','group','policy'):
            if k in meta:setattr(g,k,meta[k])
        return g

    def referents(self,req):
        if not self.frames or not req:return []
        names,aux,focus,field=req
        evidence=[];frames=[]
        for f in self.frames:
            row=self.bank[0,f['p'],f['rel'],f['s']]
            k=int(row.argmax())
            active=bool(row[k]>=.999 and row.sum()-row[k]<.001 and k<12+len(self.people))
            evidence.append(self.labels[k] if active else '')
            frames.append(dict(f,live=active))
        out=[]
        for f,score,v in zip(frames,select(self.net.seed,frames,aux,focus,field,self.policy),evidence):
            if not v or score<.5:continue
            actor=self.people[f['p']];r=f['rel']
            for name in names:
                p,value=(actor,name) if f['passive'] else (name,v)
                out.append((claim(p,r,value),self.sources[f['s']]+': '+claim(actor,r,v),round(float(score),6),f))
        return out

    def feed(self,text):
        lines=[]
        for original in filter(str.strip,text.splitlines()):
            turn=self.turn;self.turn+=1
            if not self.context or self.policy=='local':self.clear_scope()
            src,parts=plan(original)
            prefix=src+': ' if src else ''
            for body,req in parts:
                emitted=[];copies=[]
                if req is not None:
                    copies=self.referents(req)
                    if not copies:
                        emitted=[rejection(src,original,'No compatible, confirmed report in context.')]
                        self.tick();self.pending=None
                    for sentence,previous,score,f in copies:
                        for line in super().feed(prefix+sentence):
                            line.update(split='Shared wording',inherited=previous,fromTurn=f['turn'],scopeScore=score)
                            emitted.append(line)
                elif match('cue',body) and (match('weak',body) or '?' in body):
                    emitted=[rejection(src,original,'Unconfirmed wording cannot create a report.')]
                    self.tick();self.pending=None
                else:
                    if re.match(r"^who(?:\s+|'s )",body,re.I) and '?' not in body and self.topic:
                        body=re.sub(r'^who\b',lambda _:self.topic,body,count=1,flags=re.I)
                    variants=forms(body,src,self.group,self.pending if self.context else None)
                    for clause in variants or [body]:
                        for line in super().feed(prefix+clause):
                            if variants:line['split']='Expanded wording'
                            emitted.append(line)
                for line in emitted:
                    line.update(turn=turn,original=original)
                    line.setdefault('inherited','');line.setdefault('fromTurn',None);line.setdefault('scopeScore',None)
                reports=valid_reports(emitted)
                if reports:
                    self.frames=descriptors(emitted,body,self.people,self.sources,turn)
                    if copies and len(copies)==len(self.frames):
                        for d,(_,_,_,f) in zip(self.frames,copies):d.update(verb=f['verb'],passive=f['passive'])
                    self.gap=0
                    old_group=[self.people[f['p']] for _,_,_,f in copies if not f['passive']]
                    self.group=list(dict.fromkeys(old_group+[l['person'] for l in reports]))
                elif match('social',strip(body)) and self.gap==0:
                    self.gap=1
                else:self.clear_scope()
                lines.extend(emitted)
        return lines
