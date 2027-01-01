"""Recall NCA 1.10. Route an internal field query before writing a comparison."""
from .previous import dialogue as prior
from .previous.dialogue import Reader, REL, VAL, old, claim, rejection
from .comparison import parts, parse, strip

REASONS={
    'ambiguous':'No clear, confirmed comparison. No report was added.',
    'unknown':'The reference has no confirmed value in this field. No report was added.',
    'conflict':'The reference has conflicting reports. No report was added.',
}

class Session(prior.Session):
    def __init__(self,*args,comparison='routed',**kwargs):
        super().__init__(*args,**kwargs)
        if comparison not in ('routed','anchor','recent','input'):raise ValueError(comparison)
        self.comparison=comparison

    def retrieve(self,anchor,field):
        """Ask the original reader without changing the topic or pending dialogue question."""
        r=REL.index(field)
        p=old.find(self.people,anchor)
        if self.comparison=='input':
            bank=self.bank[0,p,r] if p>=0 else None
            value=self.labels[int(self.net.read(bank).argmax())] if bank is not None else 'Unknown'
        else:
            value,_=self.query(anchor,field)
            bank=self.bank[-1,p,r] if p>=0 else None
        evidence=[]
        if bank is not None:
            for source,row in zip(self.sources,bank):
                k=int(row.argmax())
                if row[k]<1e-7:continue
                if row[k]<.999 or row.sum()-row[k]>=.001 or k>=12+len(self.people):
                    return 'ambiguous','',evidence
                evidence.append(dict(source=source,value=self.labels[k]))
        unique={e['value'] for e in evidence}
        if not unique:return 'unknown','',evidence
        if len(unique)>1:return 'conflict','',evidence
        if value not in unique or value not in (VAL[r] if r<3 else self.people):
            return 'ambiguous','',evidence
        return 'resolved',value,evidence

    def resolve(self,req):
        recipient,anchor,write,read,blocked=req
        meta=dict(anchor=anchor,recipient=recipient,targetField=read,destinationField=write,
                  split='Named comparison',inherited='',fromTurn=None,scopeScore=None,pointer=None)
        status,value,evidence='ambiguous','',[]
        if not blocked:
            selected=anchor
            if self.comparison=='recent':
                selected=self.people[self.frames[-1]['p']] if self.frames else ''
            if self.comparison=='anchor' and REL.index(write)>=3:
                status,value='resolved',anchor
            else:
                status,value,evidence=self.retrieve(selected,read)
            if evidence and value:
                meta['inherited']=evidence[0]['source']+': '+claim(selected,REL.index(read),value)
        meta.update(status=status,evidence=evidence)
        return claim(recipient,REL.index(write),value) if value else None,meta

    def feed(self,text):
        lines=[]
        for original in filter(str.strip,text.splitlines()):
            src,units=parts(original)
            if units is None:
                lines.extend(super().feed(original))
                continue
            turn=self.turn
            prefix=src+': ' if src else ''
            for unit in units:
                req=parse(strip(unit),src,self.topic if self.context else '',self.pending if self.context else None)
                meta={}
                clause=unit
                if req:clause,meta=self.resolve(req)
                if clause:
                    self.turn=turn
                    emitted=super().feed(prefix+clause)
                else:
                    emitted=[rejection(src,original,REASONS[meta['status']])]
                    self.tick()
                    self.pending=None
                    self.clear_scope()
                for line in emitted:
                    line.update(meta)
                    line.update(turn=turn,original=original)
                    lines.append(line)
            self.turn=turn+1
        return lines
