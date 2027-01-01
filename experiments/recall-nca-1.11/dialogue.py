"""Recall 1.11. Extend the symmetric statement reader with a multi-hop query loop."""
import numpy as np
from symmetry import Session as Base, LIMIT, REASON, Reader, REL, VAL, prior, old
from questions import decompose, PROBLEM, LIMIT as MAX_HOPS
from control import policy
from previous.comparison import old as speech

class Session(Base):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,**kwargs)
        self.last_hops=[]

    def parse(self,text):
        if '?' in text or '->' in text or '→' in text:
            _,body=speech.speaker(speech.clean(text))
            try:path=decompose(body)
            except ValueError:
                return dict(text=text,act='',error=PROBLEM,person='',source='',relation='',value='',inverse=False,
                            reason=PROBLEM,correction=False,direction='')
            if path:
                return dict(text=text,act='ask',error='',path=path,person=path['start'],source='',
                            relation=path['fields'][0],value='',inverse=False,correction=False,direction='outgoing',
                            reason='Follow each named field in order.')
        return super().parse(text)

    def ask(self,text,mode='live'):
        self.last_hops=[]
        path=decompose(text)
        if path is None:return super().ask(text,mode)
        return self.ask_path(path,mode=mode)

    def ask_path(self,path,mode='live',controller='learned',access='routed',restart=False):
        """Resolve each address using only the previous neural readout and the requested field."""
        self.last_hops=[]
        name,fields=path['start'],path['fields']
        if not (1<=len(fields)<=MAX_HOPS and fields[-1] in REL and all(r in REL[3:] for r in fields[:-1])):
            raise ValueError(PROBLEM)
        if mode=='copy':
            branch=self.copy()
            result=branch.ask_path(path,controller=controller,access=access,restart=restart)
            self.last_hops=branch.last_hops
            self.wait(7*len(self.last_hops) if access=='routed' else 0)
            return result
        if mode not in ('live','protected') or controller not in ('learned','rule') or access not in ('routed','input'):
            raise ValueError('Unknown query configuration.')
        n=len(fields)
        for i,field in enumerate(fields,1):
            if restart:name=path['start']
            p,r=old.find(self.people,name),REL.index(field)
            if access=='routed':
                raw,probs=self.query(name,field,mode)
            row=self.bank[0 if access=='input' else -1,p,r] if p>=0 else np.zeros_like(self.bank[0,0,0])
            if access=='input':
                probs=self.net.read(row)
                raw=self.labels[int(probs.argmax())]
            planned,confidence=policy(i,n,row,probs,self.net.seed) if controller=='learned' else (
                'stop' if raw in ('Conflict','Unknown') else 'continue' if i<n else 'answer',1.)
            active=row[row.max(axis=-1)>1.e-7]
            evidence={int(x.argmax()) for x in active}
            intact=all(x.max()>=.999 and x.sum()-x.max()<.001 for x in active)
            valid=raw in (self.people if r>=3 else VAL[r])
            value,action,reason=raw,planned,''
            # A neural decision cannot authorize a guess or an unrequested read.
            if not intact:
                value,action,reason='Unknown','stop','Incomplete or mixed evidence'
            elif len(evidence)>1 or raw=='Conflict':
                value,action,reason='Conflict','stop','Conflicting reports'
            elif not evidence or not valid or int(probs.argmax()) not in evidence:
                value,action,reason='Unknown','stop','No confirmed value'
            elif planned=='stop' or (planned=='answer')!=(i==n):
                value,action,reason='Unknown','stop','Controller abstained or requested an invalid step'
            self.last_hops.append(dict(person=name,relation=field,answer=value,score=float(probs.max()),
                                      raw=raw,action=action,decision=planned,controlScore=confidence,reason=reason))
            if action!='continue':return value,probs
            name=value
        raise AssertionError('Unterminated address program')
