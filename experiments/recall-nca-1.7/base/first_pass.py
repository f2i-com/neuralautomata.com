"""Contextual English front end over the frozen 1.5 grid."""
import json,re,unicodedata
from pathlib import Path
import numpy as np
from .frozen import recall as old
from .corpus import ROOT,IDS,VOC,REL,VAL,ACTS,LENGTH,normalize

FIXED=sum(VAL,[])
NAME=r"[^\W\d_]+(?:[-'][^\W\d_]+)*"
REF='he she they him her them his their theirs'.split()
ME='i me my mine'.split()
BLOCK='unknown conflict she he they him her them his their theirs i me my mine you we it nobody anyone someone'.split()
ANCHORS=['colour color shade','location city home residence address','job profession occupation employment',
         'trust trusts trusted','help helps helping','follow follows following']
PAT={
 'source':r"^("+NAME+r")\s*:\s*(.+)$",
 'speech':r"^("+NAME+r")\s+(?:says|reports|said|told me|thinks|claims)(?: that)?\s+(.+)$",
 'according':r"^according to\s+("+NAME+r")[ ,]+(.+)$",
 'withdraw':r"^("+NAME+r")\s+(retracts|withdraws)\s+(.+)$",
 'aside':r"\b(?:if|wish|doubt|maybe|perhaps|might|could be|would|possibly|probably|pretend|whether|just kidding|joking|suppose|speculating|rumou?r|guess|apparently someone|wonder if|not sure|used to|no longer|last i heard|yesterday|once|thinks?)\b",
 'negative':r"\b(?:never|neither|nor|cannot|can't|isn't|aren't|don't|doesn't|didn't|won't|wasn't|was|were|hasn't|hadn't|unless|without)\b",
 'repair':r"\b(?:actually|wait|sorry|correction|meant|mean|instead|scratch that|mistake|wrong|make that|should be|rather than|update|i take it back|let me correct|changed|i take that back|to clarify)\b",
 'back':r"\b(?:withdraw|withdraws|retract|retracts|disregard|take (?:that |it )?back|forget|ignore|scratch (?:my|that)|was wrong about|was mistaken about|cancel my last|never mind)\b",
 'ask':r"\b(?:what|who|whom|where|which|whose|how|tell me|remind me)\b",
 'join':r"\b(?:and|or|but)\b",
 'evidence':r"\b(?:likes?|prefers?|loves?|enjoys?|colou?r|shade|choice|fond|pick|live[sd]?|living|move[ds]?|relocated|reside[sd]?|based|home|place|stays?|city|address|settl\\w*|work\\w*|job|hir\\w*|role|occupation|profession|trade|employ\\w*|trust\\w*|depends?|rely|relies|faith|count|confidence|confides?|assist\\w*|help\\w*|support\\w*|hand|aids?|after|follow\\w*|subscrib\\w*|keep|keeps|became|become|is|am|are|into|chooses?|picks?|correction|meant|instead|make that)\b",
}
PAT['evidence']=PAT['evidence'].replace('\\\\w','\\w')
def has(k,t):return bool(re.search(PAT[k],t,re.I))

def ok(w):
    return bool(w) and len(w)<=32 and normalize(w) not in BLOCK and old.find(FIXED,w)<0 and bool(re.fullmatch(NAME,w))


class Reader(old.Network):
    def __init__(self,seed=1):
        super().__init__(seed)
        self.seed=seed
        data=json.loads((ROOT/f'runs/seed-{seed}.json').read_text())
        self.w={k:np.array(v) for k,v in data['weights'].items()}

    def classify(self,ids):
        w=self.w
        e=w['emb.weight'][[0,0,0]+ids+[0,0,0]]
        windows=np.lib.stride_tricks.sliding_window_view(e,7,axis=0).transpose(0,2,1).reshape(len(ids),168)
        h=np.maximum(0,windows@w['layer.weight'].T+w['layer.bias'])
        tags=(h@w['tags.weight'].T+w['tags.bias']).argmax(1)
        a=w['decision.weight']@h.max(0)+w['decision.bias']
        return tags.tolist(),int(a[:5].argmax()),int(a[5:].argmax())


def parse(net,text,people,topic,last,context=True):
    t=unicodedata.normalize('NFC',text.strip()).replace('’',"'")
    out=dict(text=text,act='',person='',source='',relation='',value='',reason='',correction=False,error='')
    def fail(msg):
        return dict(out,error=msg)
    if not t or len(t)>240 or re.search(r"[;.!?]\s*\S|[0-9_]|[^\w\s:,.!?'–—-]",t):
        return fail('Use one short sentence.')
    source='Narrator'
    for style in ('source','speech','according','withdraw'):
        m=re.match(PAT[style],t,re.I)
        if m:
            source=m[1]
            t=('I withdraw ' if style=='withdraw' else 'I think ' if style=='speech' and re.search(r'\bthinks\b',t,re.I) else '')+m.groups()[-1]
            break
    if not ok(source) or ':' in t:return fail('Check the speaker label.')
    out['source']=source
    previous=last.get(normalize(source)) if context else None
    if not context:topic=''
    is_back=has('back',t) or bool(re.search(r'\bi was (?:wrong|mistaken)[.!]?$|\bi got .+ wrong\b',t,re.I))
    repair=has('repair',t)
    if has('aside',t) or (has('negative',t) and not is_back and not repair):
        return dict(out,act='aside',reason='Unconfirmed or historical remark')
    if has('join',t):return fail('Split combined statements into separate turns.')
    t=re.sub(r"\b(I)'m\b",'I am',t,flags=re.I)
    t=re.sub(r"\b(we|they|you)'re\b",r'\1 are',t,flags=re.I)
    t=re.sub(r"\b(what|where|who|he|she|it|that)'s\b",r'\1 is',t,flags=re.I)
    t=re.sub(r"'s\b(?=\s+(?:a|an|the|now|based|working|in|following|helping)\b)",' is',t,flags=re.I)
    t=re.sub(r"'s\b",'',t,flags=re.I)
    # Remove a trailing rejected alternative before tagging. Never keep the
    # negative half as an entity. Require a positive form on the left.
    contrast=re.search(r"\s*,?\s+\b(?:not|rather than|instead of)\s+("+NAME+r")[.!]?$",t,re.I)
    if contrast:
        prefix=t[:contrast.start()].strip()
        tail=re.findall(NAME,prefix)
        if not tail or (old.find(FIXED,tail[-1])<0 and not tail[-1][0].isupper()):
            return fail('Supply the replacement before the rejected alternative.')
        t=prefix
        repair=True
    words=re.findall(NAME,t)
    if not 0<len(words)<=LENGTH:return fail('Use up to 32 words.')
    ids=[]
    for word in words:
        low=normalize(word)
        j=old.find(FIXED,word)
        if j>=0:v=4+j//4
        elif low in REF:v=2
        elif low in ME:v=3
        elif low in IDS:v=IDS[low]
        elif old.find(people,word)>=0 or word[:1].isupper():v=1
        else:v=7
        ids.append(v)
    tags,a,r=net.classify(ids)
    is_q=('?' in t or a==3) and has('ask',t) and not is_back
    typed=[j for j,x in enumerate(ids) if 4<=x<=6]
    named=[j for j,x in enumerate(ids) if x==1]
    refs=[j for j,x in enumerate(ids) if x==2]
    # A contrast clause may name an obsolete value. It must not become a write.
    if re.search(r'\bnot\b',t,re.I):
        if len(typed)<2 and len(named)<3:return fail('Use a positive correction or a withdrawal.')
        if re.search(r'\bnot\b',t.split(',')[0],re.I) and ',' not in t and t.lower().find('not')<t.lower().find(words[(typed or named)[0]].lower()):
            return fail('Make the replacement explicit.')
    if '?' in t and not is_q:return fail('This question cannot record a report.')
    if is_q:a=3
    elif is_back and not typed and not (repair and len(named)>=2 and not has('ask',t)):a=1
    elif a in (1,3) and not is_back:return fail('Unclear action.')
    if a==2:return dict(out,act='aside',reason='No confirmed report detected')
    if a==1:
        cues=[i for i,group in enumerate(ANCHORS) if any(normalize(w) in group.split() for w in words)]
        if len(cues)>1:return fail('Withdraw only one field at a time.')
        if cues:r=cues[0]
    is_short=a==4
    if is_short:a=0;repair=True
    if a==0 and not (has('evidence',t) or repair or (is_short and previous)):
        return fail('No recognised assertion.')
    if a==0 and typed:
        j=next((i for i in typed if tags[i]==2),typed[0])
        if len(typed)>1:
            if not re.search(r'\b(?:not|instead of|rather than|sorry|meant)\b',t,re.I):return fail('Several possible values.')
            j=typed[-1] if re.search(r'\b(?:sorry|meant)\b',t,re.I) or t.lower().find('not')>=0 and t.lower().find('not')<t.lower().find(words[typed[0]].lower()) else typed[0]
        r=ids[j]-4
    elif a==0:
        j=next((i for i in named if tags[i]==2),named[-1] if named else -1)
    else:j=-1
    if a==0 and j<0:return fail('Missing replacement value.')
    if a!=0 and typed:return fail('Unclear question or withdrawal.')
    bodies=[i for i in named if i!=j]
    if len(bodies)>1 and not re.search(r'\b(?:not|instead of|rather than|sorry|meant)\b',t,re.I):
        return fail('More than one possible subject.')
    reason=[]
    person=''
    if bodies:
        person=words[next((i for i in bodies if tags[i]==1),bodies[0])]
    elif refs:
        if not topic:return fail('No clear person for the pronoun.')
        person=topic;reason.append('Recent subject → '+person)
    elif any(ids[i]==3 and tags[i]==1 for i in range(len(ids))) and not is_back and not (repair and is_short) and not re.search(r'\bi (?:mean|meant|should have said)\b',t,re.I):
        person=source;reason.append('First person → '+person)
    elif (is_short or a==1 or repair) and previous:
        person=previous[0];reason.append('Previous subject for '+source+' → '+person)
    elif a==3 and topic:
        person=topic;reason.append('Recent subject → '+person)
    if not ok(person):return fail('Name the person or supply a clear previous subject.')
    if r==6 or (is_short and not typed) or (a==1 and not bodies and not refs and not has('evidence',t)):
        if not previous or normalize(previous[0])!=normalize(person):return fail('No matching earlier field for this speaker.')
        r=previous[1];reason.append('Previous field → '+REL[r])
    if is_short and not bodies and previous and r!=previous[1] and not refs:
        return fail('Replacement does not match this speaker’s previous field.')
    value=''
    if a==0:
        value=FIXED[old.find(FIXED,words[j])] if typed else words[j]
        if (r<3)!=bool(typed) or r>=3 and not ok(value):return fail('Value does not match the field.')
    if a==3 and source=='Narrator':source=''
    if a==1:reason.append('Withdraw this speaker’s report')
    if not reason:reason.append('Explicit subject')
    return dict(out,source=source,person=person,value=value,relation=REL[r],act=ACTS[a],
                reason=' · '.join(reason),correction=bool(a==0 and (repair or (previous and normalize(previous[0])==normalize(person) and previous[1]==r))))


class Session(old.Session):
    def __init__(self,net=None,capacity=16,exchange=True,context=True):
        super().__init__(net or Reader(),capacity,exchange)
        self.topic=''
        self.last={}
        self.context=context

    def copy(self):
        branch=super().copy()
        branch.last=self.last.copy()
        return branch

    def parse(self,text):
        return parse(self.net,text,self.people,self.topic,self.last,self.context)

    def focus(self,line):
        if not line['error'] and line['act']!='aside':
            p=line['person']
            self.topic=p
            if line['act']=='report':self.last[normalize(line['source'])]=(p,REL.index(line['relation']))
            elif line['act']=='withdraw':
                key=normalize(line['source'])
                prev=self.last.get(key)
                if prev and normalize(prev[0])==normalize(p) and REL[prev[1]]==line['relation']:self.last.pop(key)

    def tell(self,text):
        line=self.parse(text)
        if line['act']=='aside':
            self.tick()
            return line
        line=self.put(line)
        self.focus(line)
        return line

    def ask(self,text,mode='live'):
        q=self.parse(text)
        if q['act']!='ask':raise ValueError(q['error'] or 'Please ask a question.')
        self.focus(q)
        return self.query(q['person'],q['relation'],mode)

    def reuse(self,old_name,new):
        super().reuse(old_name,new)
        if normalize(self.topic)==normalize(old_name):self.topic=''
        self.last={s:field for s,field in self.last.items() if normalize(field[0])!=normalize(old_name)}

    def save(self,path):
        meta=dict(people=self.people,sources=self.sources,ticks=self.ticks,clamp=list(self.clamp),
                  phase=self.phase,exchange=self.exchange,last=self.last,topic=self.topic,
                  context=self.context,seed=self.net.seed)
        np.savez_compressed(path,bank=self.bank,meta=json.dumps(meta))

    @classmethod
    def load(cls,path,net=None):
        with np.load(path,allow_pickle=False) as f:meta=json.loads(str(f['meta']))
        obj=super().load(path,net or Reader(meta['seed']))
        obj.last={k:tuple(v) for k,v in meta['last'].items()}
        obj.topic=meta['topic'];obj.context=meta['context']
        return obj
