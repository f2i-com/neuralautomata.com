"""1.8 shares the 1.7 routing, writers, questions and readout."""
from .baseline import dialogue as prior
from .baseline.base.dialogue import Reader, REL, VAL
from .pointer import Pointer
from .language import units
from functools import lru_cache

@lru_cache(maxsize=6)
def model(seed):return Pointer(seed)

class Session(prior.Session):
    def __init__(self,net=None,capacity=16,exchange=True,context=True,mode='learned'):
        super().__init__(net,capacity,exchange,context)
        if mode not in ('nearest','learned'):raise ValueError(mode)
        self.mode=mode
        self.pointer=model(self.net.seed)

    def feed(self,text):
        lines=[]
        for turn,original in enumerate(filter(str.strip,text.splitlines())):
            previous=''
            for src,body,implied,split,prob in units(self.pointer,original,self.mode,lambda:self.topic if self.context else ''):
                prefix=src+': ' if src else ''
                if implied and previous:body=previous+' '+body
                line=self.parse(prefix+(body or ''))
                if body is None:line.update(text=original,act='aside',error='',reason=split)
                if line['act']=='aside' and not line['error']:self.tick()
                elif line['act']=='ask' and not line['error']:
                    self.focus(line)
                    self.tick()
                elif line['act'] in ('report','withdraw') and not line['error']:
                    line=self.put(line)
                    self.focus(line)
                if line['error']:self.pending=None
                previous=line['person'] if line['act']=='report' and not line['error'] else ''
                line.update(turn=turn,original=original,split=split,pointer=prob)
                lines.append(line)
        return lines
