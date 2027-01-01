"""1.7. Decode local clauses, then write to the unmodified 1.6 cellular memory."""
import re,unicodedata,json
import numpy as np
from .base import dialogue as prior
from .base.first_pass import IDS,has,normalize,REL,VAL,FIXED,PAT,NAME,ok,old
from .roles import RoleNet,INDEX
from .conversation import revise,INTRO,SUBJECT,POSSESSIVE

RULE={
 'colour':r"\b(?:likes?|loves?|enjoys?|prefers?|favou?rite|colour|color|shade|fond|into|choice|chooses?|picks?|picking)\b",
 'city':r"\b(?:live[sd]?|living|settled|moves?|moved|relocated|based|stays?|resides?|residence|resident|address|home|city|where|is in|am in|currently in)\b",
 'job':r"\b(?:work\w*|jobs?|occupation|profession|role|do for a living|makes? a living|employ\w*|trade|is (?:now )?a|am a|earns?|hired|became)\b",
 'doubt':r"\b(?:a rumou?r|thinking about|thought about|considering|maybe|no way|falsely|as a joke|fiction|suppose|joking|mistakenly|speculating|last (?:week|year)|used to|wants? to|planning|dreams?|if|wondering|not sure|wish|plans? to|pretend|denies|rumou?red|they say that|heard that|read that|would like|going to|wishes|might|heard|may be)\b",
 'reply':r"^(?:(?:it'?s|it is|that'?s|that is|in|a|an)\s+)?("+NAME+r")[.!]?$",
 'followup':r"^(?:and|(?:what|how) about)\s+("+NAME+r")\s*\?$",
 'social':r"^(?:hey|hello|hi|thanks?|thank you|ok(?:ay)?|great|wow|good (?:morning|afternoon|evening)|good to know|nice|got it|by the way|anyway|so|well|oh|right|for the record|as it happens|fun fact|just so you know|you know|quick update|turns out|as for|as a matter of fact|here's the thing)(?: folks| everyone| there)?(?:[ ,:–—-]+|[.!?]*$)",
 'break':r"(?<=[.!?])\s+|\s*;\s*",
 'join':r"\s*,?\s+(?:and|but|plus|while)(?: also| then)?\s+",
 'implied':r"^(?:also\s+)?(?:works?|lives?|likes?|prefers?|loves?|helps?|follows?|trusts?|assists?|gives?|is|has|subscribes|counts|relies|lends|earns|makes)\b",
 'rel':r"\b(?:trusts?|trusted|trusting|counts?|rely|relies|confidence|depends?|faith|confides?|helps?|helped|helping|hand|aids?|assists?|assisted|supports?|looks? after|follows?|followed|following|follower|subscribes?|subscribed|tracks?|keeps? up)\b",
 'reject':r"\b(?:not|neither|no one|allegedly|unlikely|unsure|suspect|supposedly|rumoured|heard (?:a |that )?|would|could|should|hopes?|wants?|may|might|possibly|doubts?|wishes?|seems?|imagine|imaginative|denies|tried to|asked|tomorrow|last year|pretends?|almost|barely|nobody|everyone|somebody|somewhere|something|used to|stopped|plans? to|will be|said that|said|told|reads?|wrote|quote|story about)\b",
 'wh':r"\b(?:who|whom|whose|which person)\b",
 'replace':r"\s*,?\s+(?:not|rather than|instead of)\s+"+NAME+r"[.!]?$",
 'refuse':r"\b(?:because|unless|except|or|although|whereas|until|before|afterwards)\b",
 'object':r"\b(?:advice|career|work|example|orders?|directions?|plans?|lead|blog|account|instructions?|friend|dog|brother|sister|mother|father|parents?|boss|team|children|family|neighbou?r)\b",
}
FILLER='as apparently actually just especially nowadays surprise incidentally lately recently apparently personally correction turns currently indeed usually yes only basically new yep listen honestly still definitely definitely apparently update believe know about guess did confirmed btw fyi today really sure remember hey reportedly personally absolutely frankly surely fact certainly often again of course seriously look generally note morning seems meanwhile here though again sorry wait hold instead nah no now please quick reminder tell remind again everyone right'.split()

def hit(key,s):return re.search(RULE[key],s,re.I)
def clean(s):return unicodedata.normalize('NFC',s.strip()).replace('’',"'")

def speaker(text):
    for style in ('source','speech','according'):
        m=re.match(PAT[style],text,re.I)
        if m:
            return m[1],('I think ' if style=='speech' and re.search(r'\bthinks\b',text,re.I) else '')+m[2]
    return '',text

def clauses(text):
    src,body=speaker(clean(text))
    mention=''
    for sentence in re.split(RULE['break'],body):
        sentence=revise(sentence.strip())
        if not sentence:continue
        m=re.match(INTRO,sentence,re.I)
        if m:
            mention=m[1] or m[2] or m[4]
            yield src,sentence,False
            continue
        if mention and ok(mention):
            sentence=re.sub(POSSESSIVE,lambda _:mention+"'s",sentence,count=1,flags=re.I)
            sentence=re.sub(SUBJECT,lambda _:mention,sentence,count=1,flags=re.I)
        mention=''
        aside=has('aside',sentence) or has('negative',sentence) or '?' in sentence or has('back',sentence) or hit('reject',sentence)
        parts=[sentence] if aside else re.split(RULE['join'],sentence,flags=re.I)
        # Never turn a choice between two objects into two facts.
        if len(parts)>1 and not all(has('evidence',p) or hit('rel',p) for p in parts):parts=[sentence]
        for i,part in enumerate(parts):
            yield src,part.strip(),bool(i and hit('implied',part))

def decode(net,text,people,topic,last):
    src,t=speaker(clean(text))
    src=src or 'Narrator'
    if not ok(src) or not t or len(t)>240 or re.search(r"[;.!?]\s*\S|[0-9_]|[^\w\s,.!?'–—-]",t):return
    quote=re.match(prior.RULES['quote'],t,re.I)
    if quote and hit('rel',quote[1]) and not re.match(r'^(?:about )?(?:who|whom|which)\b',quote[1],re.I):t=quote[1]
    elif has('back',t):return
    else:quote=None
    if not hit('rel',t):return
    out=dict(text=text,act='aside',person='',source=src,relation='',value='',reason='No confirmed relationship',correction=False,error='',direction='',inverse=False)
    tail=hit('replace',t)
    if tail:t=t[:tail.start()]
    if has('aside',t) or has('negative',t) or hit('reject',t) or hit('refuse',t) or hit('object',t) or has('join',t):
        return out
    query='?' in t
    if query and not hit('wh',t):return dict(out,error='Ask who is involved.',act='')
    t=re.sub(r"\b(who|it|that)'s\b",r'\1 is',t,flags=re.I)
    t=re.sub(r"'s\b(?=\s+(?:the|a|following|helping|trusted|followed|helped)\b)",' is',t,flags=re.I)
    words=re.findall(NAME,re.sub(r"'s\b",'',t,flags=re.I))
    if len(words)>32:return
    slots=[];tokens=[]
    for word in words:
        w=normalize(word)
        item=None
        if w in ('i','me') and not (w=='i' and re.search(r'\bi (?:meant|mean|think|know|can|was|got)\b',t,re.I) or w=='me' and re.search(r'\b(?:tell|remind) me\b',t,re.I)):item=src
        elif w in ('she','they','he'):item=topic
        elif w in ('them','him','her') and (w!='her' or not re.search(r'\bher trust\b',t,re.I)):return
        elif ok(word) and (old.find(people,word)>=0 or word[0].isupper() and w not in IDS and w not in INDEX and w not in FILLER):item=word
        if item:
            slots.append(item)
            tokens.append('A' if len(slots)==1 else 'B')
        else:tokens.append(w)
    if len(slots)!=2-int(query):
        if not query and len(slots)<2 and has('repair',t):return
        return dict(out,act='',error='Name the two people or ask about one.')
    if not all(ok(w) for w in slots):return
    if not query and re.match(r"^(?:who|which|whom|whose|does|is|do|are|can|did|why|how|where|when|tell me|remind me)\b",t,re.I):
        return out
    direction,r=net.predict(tokens,query)
    if direction=='second':slots.reverse()
    previous=last.get(normalize(src))
    correction=not query and not quote and bool(tail or has('repair',t) or (previous and normalize(previous[0])==normalize(slots[0]) and previous[1]==r))
    return dict(out,source='' if query and src=='Narrator' else src,person=slots[0],relation=REL[r],value='' if query else slots[1],
                act='ask' if query else 'quote' if quote else 'report',direction=direction,inverse=direction=='incoming',correction=correction,
                reason={'incoming':'Find actors in the grid','outgoing':'Find the target in the grid','first':'First mention is the actor','second':'Second mention is the actor'}[direction])

class Session(prior.Session):
    def __init__(self,net=None,capacity=16,exchange=True,context=True,role_seed=None):
        super().__init__(net,capacity,exchange,context)
        self.roles=RoleNet(self.net.seed if role_seed is None else role_seed)
        self.pending=None
        self.recent_question=None

    def focus(self,line):
        super().focus(line)
        if line['error'] or not self.context:return
        if line['act']=='ask':
            self.recent_question=(line['person'],line['relation'],line['inverse'])
            self.pending=self.recent_question
        elif line['act'] in ('report','withdraw'):self.pending=None

    def reuse(self,old_name,new):
        if not ok(new):raise ValueError('Invalid reuse')
        super().reuse(old_name,new)
        for key in ('pending','recent_question'):
            q=getattr(self,key)
            if q and normalize(q[0])==normalize(old_name):setattr(self,key,None)

    def save(self,path):
        meta=dict(people=self.people,sources=self.sources,ticks=self.ticks,clamp=list(self.clamp),
                  phase=self.phase,exchange=self.exchange,last=self.last,topic=self.topic,
                  context=self.context,seed=self.net.seed,pair=self.pair,links=self.links,
                  pending=self.pending,recent_question=self.recent_question)
        np.savez_compressed(path,bank=self.bank,meta=json.dumps(meta))

    @classmethod
    def load(cls,path,net=None):
        obj=super().load(path,net)
        with np.load(path,allow_pickle=False) as f:meta=json.loads(str(f['meta']))
        for key in ('pending','recent_question'):
            if meta.get(key):setattr(obj,key,tuple(meta[key]))
        return obj

    def parse(self,text):
        src,body=speaker(clean(text))
        prefix=src+': ' if src else ''
        trimmed=re.sub(RULE['social'],'',body,flags=re.I)
        utterance=prefix+trimmed
        if not trimmed or re.match(INTRO,trimmed,re.I) or hit('doubt',trimmed) and '?' not in trimmed and not has('back',trimmed):
            return dict(text=text,act='aside',source=src or 'Narrator',person='',relation='',value='',reason='Conversation only',correction=False,error='',direction='',inverse=False)
        follow=hit('followup',trimmed)
        if self.context and follow and self.recent_question and ok(follow[1]):
            _,field,inv=self.recent_question
            return dict(text=text,act='ask',source=src,person=follow[1],relation=field,value='',reason='Field from previous question',correction=False,error='',direction='incoming' if inv else 'outgoing',inverse=inv)
        short=hit('reply',trimmed)
        if self.context and short and self.pending and ok(src or 'Narrator'):
            subject,field,inv=self.pending
            r=REL.index(field)
            word=short[1];v=old.find(FIXED,word)
            if r<3 and v>=0 and v//4==r or r>=3 and ok(word) and word[0].isupper() and normalize(word) not in IDS and normalize(word) not in FILLER:
                value=FIXED[v] if v>=0 else word
                if inv:subject,value=value,subject
                return dict(text=text,act='report',source=src or 'Narrator',person=subject,relation=field,value=value,reason='Reply to the preceding question',correction=False,error='',direction='',inverse=False)
        line=decode(self.roles,utterance,self.people,self.topic if self.context else '',self.last if self.context else {})
        if line is None:
            line=super().parse(utterance)
            line.update(direction='outgoing' if line['act']=='ask' else '',inverse=False)
            if line['act'] in ('report','ask'):
                r=REL.index(line['relation'])
                supported=hit(('colour','city','job')[r],trimmed) if r<3 else hit('rel',trimmed)
                if not supported and (line['act']=='ask' or not (has('repair',trimmed) and normalize(src or 'Narrator') in self.last)):
                    line.update(act='',error='No supported field in this clause.')
        elif line['act']=='quote':
            p=old.find(self.people,line['person']);s=old.find(self.sources,line['source'])
            r=REL.index(line['relation']);v=self.value(line['value'],r)
            if min(p,s,v)<0 or self.bank[0,p,r,s,v]<.999:
                line.update(act='',error='Quoted claim does not match this speaker’s active report.')
            else:line.update(act='withdraw',reason='Quoted claim matches the active report')
        line['text']=text
        return line

    def feed(self,text):
        lines=[]
        for turn,utterance in enumerate(filter(str.strip,text.splitlines())):
            previous=''
            for src,body,implied in clauses(utterance):
                prefix=src+': ' if src else ''
                if implied and previous:body=previous+' '+body
                line=self.parse(prefix+body)
                if line['act']=='aside' and not line['error']:self.tick()
                elif line['act']=='ask' and not line['error']:
                    self.focus(line)
                    self.tick()
                elif line['act'] in ('report','withdraw') and not line['error']:
                    line=self.put(line)
                    self.focus(line)
                elif not line['error']:line.update(act='',error='Use the question box for questions.')
                if line['error']:self.pending=None
                previous=line['person'] if line['act']=='report' and not line['error'] else ''
                line['turn']=turn
                lines.append(line)
        return lines

    def tell(self,text):
        parts=self.feed(text)
        return parts[-1] if parts else self.parse(text)

    def ask(self,text,mode='live'):
        q=self.parse(text)
        if q['error'] or q['act']!='ask':raise ValueError(q['error'] or 'Please ask a question.')
        self.focus(q)
        if not q['inverse']:return self.query(q['person'],q['relation'],mode)
        # One query pulse. The output cell scans the field over all registered
        # actors. A disputed row has no single confirmed target.
        target=old.find(self.people,q['person'])
        self.query(q['person'],q['relation'],mode)
        rows=self.bank[-1,:len(self.people),REL.index(q['relation'])]
        probs=self.net.read(rows)
        chosen=[name for name,p in zip(self.people,probs) if target>=0 and p.argmax()==12+target]
        return ', '.join(chosen) or 'Unknown',probs[:,12+target] if target>=0 else np.zeros(len(rows))

    def reuse_speaker(self,source,new):
        s=old.find(self.sources,source)
        if s<0 or not ok(new) or old.find(self.sources,new)>=0:raise ValueError('Invalid speaker')
        # Cancel pending writes by that speaker only. Other messages stay live.
        self.phase=[None if m and m[2]==s and m[3] in (0,1) else m for m in self.phase]
        self.bank[:,:,:,s]=0
        self.last.pop(normalize(source),None)
        self.sources[s]=new
