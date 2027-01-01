"""Resolve a pair of pronouns and distinguish a quoted withdrawal from a new report."""
import json
import re
import unicodedata
import numpy as np
from .first_pass import (Reader,Session as Initial,parse as classify,old,ROOT,normalize,REL,VAL,ACTS,
                        BLOCK,ME,REF,ANCHORS,PAT,NAME,ok,has,IDS)

RULES={
 'label':r'^('+NAME+r')\s*:\s*(.+)$',
 'quote':r'^(?:I )?(?:take back|withdraw|retract|revoke|cancel|disregard|forget) (?:(?:my|the) (?:claim|statement|report|comment)(?: that| saying)?|what I said about|saying) (.+)$',
 'restate':r'^(?:sorry[,]? |actually[,]? |no[,]? )?I (?:meant to say that|meant to say|meant|mean|should have said)\s+(.+)$',
 'pair':r'^(he|she|they) (.+) (him|her|them)[.!]?$',
 'subject':r'^(?:(?:actually|now|well|so|sorry)[, ]+)?(he|she|they|his|her|their)\b',
}
GROUP={'he':'he','his':'he','him':'he','her':'she','she':'she','them':'they','their':'they','they':'they'}


def resolve(text,people,last_pair,links):
    """Bindings come from preceding language. No spellings predict pronoun classes."""
    clean=unicodedata.normalize('NFC',text.strip()).replace('’',"'")
    label=re.match(RULES['label'],clean,re.I)
    prefix=label[1]+': ' if label else ''
    body=label[2] if label else clean
    quote=re.match(RULES['quote'],body,re.I)
    restate=re.match(RULES['restate'],body,re.I)
    pair=re.match(RULES['pair'],body,re.I)
    if quote and has('evidence',quote[1]) and not has('ask',quote[1]):
        return prefix+quote[1],'quote',''
    if restate and has('evidence',restate[1]):
        return prefix+restate[1],'restate',''
    if pair:
        a,b=GROUP[pair[1].lower()],GROUP[pair[3].lower()]
        if len(last_pair)==2 and a!=b:
            candidates=[(p,q) for p,q in (last_pair,last_pair[::-1])
                        if links.get(normalize(p),a)==a and links.get(normalize(q),b)==b]
            if len(candidates)==1:
                p,q=candidates[0]
                return prefix+p+' '+pair[2]+' '+q+'.','pair',pair[1]+' → '+p+' · '+pair[3]+' → '+q
        return clean,'ambiguous',''
    return clean,'',''


class Session(Initial):
    def __init__(self,net=None,capacity=16,exchange=True,context=True):
        super().__init__(net,capacity,exchange,context)
        self.pair=()
        self.links={}

    def copy(self):
        obj=super().copy()
        obj.links=self.links.copy()
        return obj

    def parse(self,text):
        utterance,kind,reason=resolve(text,self.people,self.pair if self.context else (),self.links)
        line=super().parse(utterance)
        line['text']=text
        if kind=='ambiguous':
            line.update(act='',error='Name the people. The two pronouns are ambiguous.')
        elif kind=='quote':
            # Check only the input cell's addressed source row. A stale quote
            # cannot erase a newer value, even while that update is in flight.
            if line['act']!='report':
                original=super().parse(text)
                if original['act']=='withdraw':return original
                line.update(act='',error='Cannot identify the report to withdraw.')
                return line
            p=old.find(self.people,line['person'])
            r=REL.index(line['relation'])
            s=old.find(self.sources,line['source'])
            v=self.value(line['value'],r)
            if min(p,s,v)<0 or self.bank[0,p,r,s,v]<.999:
                line.update(act='',error='Quoted claim does not match this speaker’s active report.')
            else:line.update(act='withdraw',correction=False,reason='Quoted claim matches the active report')
        elif kind=='pair' and not line['error']:line['reason']=reason
        elif kind=='restate' and line['act']=='report':
            line.update(reason='Explicit restatement',correction=True)
        return line

    def focus(self,line):
        super().focus(line)
        if line['error'] or line['act'] not in ('report','ask'):return
        p=line['person'];v=line['value']
        body=line['text'].split(':',1)[-1].strip()
        m=re.match(RULES['subject'],body,re.I)
        if m and old.find(self.people,p)>=0:
            label=GROUP[m[1].lower()]
            key=normalize(p)
            self.links[key]=label if self.links.get(key,label)==label else 'ambiguous'
        if line['act']=='report':
            self.pair=(p,v) if line['relation'] in REL[3:] and normalize(p)!=normalize(v) else ()

    def reuse(self,old_name,new):
        super().reuse(old_name,new)
        self.links.pop(normalize(old_name),None)
        if old.find(self.pair,old_name)>=0:self.pair=()

    def save(self,path):
        meta=dict(people=self.people,sources=self.sources,ticks=self.ticks,clamp=list(self.clamp),
                  phase=self.phase,exchange=self.exchange,last=self.last,topic=self.topic,
                  context=self.context,seed=self.net.seed,pair=self.pair,links=self.links)
        np.savez_compressed(path,bank=self.bank,meta=json.dumps(meta))

    @classmethod
    def load(cls,path,net=None):
        obj=super().load(path,net)
        with np.load(path,allow_pickle=False) as f:meta=json.loads(str(f['meta']))
        obj.links=meta.get('links',{});obj.pair=tuple(meta.get('pair',[]))
        return obj
