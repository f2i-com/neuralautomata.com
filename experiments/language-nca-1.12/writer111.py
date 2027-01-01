"""Link a later message to earlier pending facts. This module does no storage I/O."""
import base64,json,re
import torch
from lnca.tokens import FIELDS,PERSON,VALUES,SOURCE
from lnca.io import ROOT
from train18 import TOKEN
from train111 import load,ground,POS,LOCAL,WIDE,FAR
from dialogue111 import LABEL
from writer110 import Writer110,description,resolve

LIMITS=dict(clear=.85,block=.50,tag=.50)
INVALID=r'[?“”"\n\r]|\bretract\b'
NEW=r'\b(?:lives?\s+in|resides?\s+in|works?\s+as|likes?|trusts?|follows?|helps?|is\s+(?:an?|from|in))\b'
REASONS=dict(bounds='Use 2 to 12 earlier turns and one later message, each at most 180 characters and 48 tokens.',
    unsafe='Use separate declarative messages without questions, quotations or retractions.',
    single='Use one complete supported fact per turn. Omit names and values from small talk.',
    count='Supply two to six earlier facts from one speaker.',
    duplicate='Two updates target the same field for one person. Review these separately.',
    new='Use the later turn to qualify existing facts. Enter a new fact separately.',
    ask='Check this fact with the speaker before review.',clear='No unresolved doubt detected. Check before saving.',
    hold='Possible denial or withheld earlier fact. Leave memory unchanged.',
    ambiguous='The reference is uncertain. Please confirm this fact separately.')
def shift(span,offset):
    return [j+offset for j in span] if span is not None else None

def prepare(turns,later,reg,source,year):
    turns=list(turns)
    if not 2<=len(turns)<=12:raise ValueError(REASONS['bounds'])
    if source not in SOURCE:raise ValueError('Unknown source.')
    from history17 import ordinal
    ordinal(year)
    out=dict(text='\n'.join([*turns,later]),turns=turns,followup=later,source=source,year=year,reason='',claims=[])
    lookup={k.casefold():v for k,v in reg.items()}
    lookup.update({v.casefold():v for v in VALUES})
    args=[];offset=0
    for turn,text in enumerate([*turns,later]):
        matches=list(TOKEN.finditer(text))
        if not matches or len(text)>180 or len(matches)>48 or any(len(m[0])>40 for m in matches):
            raise ValueError(REASONS['bounds'])
        if re.search(INVALID,text,re.I):out.update(reason=REASONS['unsafe'])
        hits=[lookup[m[0].casefold()] for m in matches if m[0].casefold() in lookup]
        if turn==len(turns):
            if len(hits)>=2 and any(v in PERSON for v in hits) and re.search(NEW,text,re.I):
                out.update(reason=REASONS['new'])
            break
        if hits:
            if len(hits)!=2:out.update(reason=REASONS['single'])
            args.append((turn,offset,(text,reg,source,year)))
        offset+=len(text)+1
    if not out['reason'] and not 2<=len(args)<=6:out.update(reason=REASONS['count'])
    return out,reg,args,offset,matches

class Writer111:
    def __init__(self,seed=11,initial=None):
        self.initial=initial or Writer110()
        self.features=self.initial.features
        self.model=load(seed)

    def decode(self,turns,followup,reg,source='S0',year=None):
        return self.details([(turns,followup,reg,source,year)])[0]

    def buffer(self,items):
        meta=[prepare(*item) for item in items]
        data={}
        for out,reg,args,offset,matches in meta:
            if not out['reason']:
                for _,_,item in args:data[key(item)]=item
        cache=dict(zip(data,self.initial.details(list(data.values())))) if data else {}
        for out,reg,args,offset,matches in meta:
            if out['reason']:continue
            claims=[]
            for j,(turn,start,item) in enumerate(args):
                prior=cache[key(item)]['claims']
                if len(prior)!=1 or not prior[0]['candidate'] or prior[0]['candidate'][0]!='WRITE':
                    out.update(reason=REASONS['single']);break
                c=prior[0]
                claims.append(dict(index=j,turn=turn,initial=c['status'],candidate=c['candidate'],
                    claim=shift(c['claim'],start),spans={k:shift(v,start) for k,v in c['spans'].items()}))
            if len({tuple(c['candidate'][1:4]) for c in claims})!=len(claims):out.update(reason=REASONS['duplicate'])
            if not out['reason']:out['claims']=claims
        return meta

    @torch.inference_mode()
    def details(self,items,mask=False):
        meta=self.buffer(items)
        tasks=[]
        for out,reg,args,offset,matches in meta:
            if out['reason']:continue
            ops=[c['candidate'] for c in out['claims']]
            words=[m[0] for m in matches]
            keys,marks=ground(words,ops,reg)
            mapping={w:s for k,w,s in keys if s}
            for i,c in enumerate(out['claims']):
                tasks.append((c,reg,offset,matches,(out['followup'],mapping),marks[i],FIELDS.index(ops[i][3])))
        for pos in range(0,len(tasks),128):
            chunk=tasks[pos:pos+128]
            x=self.features.matrix(self.features.extract([q[4] for q in chunk]))[:,:,:448]
            m=torch.zeros(x.shape[:2],dtype=torch.long)
            for j,q in enumerate(chunk):m[j,:len(q[5])]=torch.tensor(q[5])
            fields=torch.tensor([q[6] for q in chunk])
            if mask:m[m>=2]=1;fields.zero_()
            z,t=self.model(x,m,fields)
            for (c,reg,offset,matches,*_),p,tags in zip(chunk,z.double().softmax(1),t.double().sigmoid()):
                scores=dict(zip([s.lower() for s in LABEL],p.tolist()))
                raw=LABEL[int(p.argmax())]
                def span(k):
                    hit=[a for a,v in zip(matches,tags) if a[0].isalnum() and v[k]>=LIMITS['tag']]
                    return [offset+hit[0].start(),offset+hit[-1].end()] if hit else None
                if c['initial']=='HOLD' or raw=='BLOCK' or scores['block']>=LIMITS['block']:reason='hold'
                elif raw=='AMBIGUOUS':reason='ambiguous'
                elif c['initial']=='REVIEW' and scores['clear']>=LIMITS['clear']:reason='clear'
                else:reason='ask'
                status={'hold':'HOLD','clear':'REVIEW'}.get(reason,'ASK')
                question='Can you confirm that '+description(c['candidate'],reg)+'?' if status=='ASK' else None
                c.update(status=status,raw=raw,scores=scores,reason=REASONS[reason],
                    question=question,cue=span(0),reference=span(1))
        return [m[0] for m in meta]

def key(item):
    text,reg,source,year=item
    return text,tuple(reg.items()),source,year

def export():
    weights={k:base64.b64encode(t.numpy().astype('<f4').tobytes()).decode() for k,t in load().state_dict().items()}
    h=dict(weights=weights,limits=LIMITS,local=LOCAL,wide=WIDE,far=FAR,position=POS,labels=LABEL,
           invalid=INVALID,newFact=NEW,reasons=REASONS,fields=FIELDS,values=VALUES)
    return ('window.HEADS111='+json.dumps(h,separators=(',',':'))+';\n').encode()
if __name__=='__main__':(ROOT/'viewer/heads111.js').write_bytes(export())
