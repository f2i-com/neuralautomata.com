"""Interpret two-value corrections in context before the ordinary read-only fallback."""
import base64,json,math,re
import torch
from language115 import LABELS
from lnca.io import ROOT
from lnca.tokens import GROUPS,VALUES,PERSON,FIELDS
from train111 import ground
from .fit import load
from writer110 import description
from writer113 import REASON,resolve
from writer114 import Writer114,KEEP,UNCLEAR
from review114 import checked114

CUT=dict(write=.72,sure=.88,role=.86)
HEADING=r'(?:—|–|:|\s-\s|^\s*(?:please\s+)?(?:use|replace|put|list|swap|change|enter|drop|choose|substitute|delete|record|keep)\b)'
ATTR=r'\b(?:she|he|they|someone|my friend|my colleague|my boss|another person)\s+(?:had\s+)?(?:said|says|wanted|asked|requests?|proposed|suggests?|told|recommended|instructed|demanded|advised|urged|insisted|wrote)\b|\b(?:according to|was (?:his|her|their) (?:suggestion|request)|is what (?:she|he|they) (?:said|wanted)|asked me to|told me to)\b'
LABEL=r'\breplace\s+(?:(?:a|an|in)\s+)?[\wÀ-ž]+\s+with\s+(?:(?:a|an|in)\s+)?[\wÀ-ž]+(?=\s+(?:for|as|on|in|under|please)\b)'
QUOTES='"“”‘’\'«»'
# The inner group is either a single token label or an apostrophe within a word.
ATOM=r"""(?:["“‘«]|(?<!\w)')([\wÀ-ž]+)(?:["”’»]|'(?!\w))"""
REPORT=r'\b(?:said|says|asked|wrote|whispered|texted|replied|read aloud|told me|example|hypothetical|quotation|quoted|quoting|sample instruction|reported speech|someone suggested)\b'
PROHIBIT=r"\b(?:don.t|do not|never)\s+(?:actually\s+)?(?:edit|replace|update|change|alter|correct|save|write|record)\b"
DIRECT=r"^\s*(?:did|do|does|should|will|would|can|could|shall|might|may|is|are|was|were)\b"
LITERAL=r"^\s*[\wÀ-ž]+\s+(?:trusts|helps|follows)\s+[\wÀ-ž]+[.!]?\s*$"
WHY=dict(reported='Reported speech or an example. No change requested.',
         question='Read-only question. No change requested.',
         unclear=UNCLEAR,ambiguous='The two values do not identify one saved record for this speaker.',
         stale=REASON['stale'],keep=KEEP,blocked='This wording does not authorise a replacement.')

def unquote(text):
    return re.sub(ATOM,lambda m:m[1],text)

def checked115(d,reg):
    # Retain literal original evidence and span coordinates. Only the veto sees unquoted labels.
    turns=[unquote(t) if r.get('interpretation',{}).get('form')=='quoted' else t
           for t,r in zip(d['turns'],d['routes'],strict=True)]
    # Check the two literal operands even if a field or person is named afterwards.
    for i,t in enumerate(turns):
        hit=re.search(LABEL,t,re.I)
        if hit and len(re.findall(r'\breplace\b',t,re.I))==1 and d['routes'][i].get('direction'):
            turns[i]=t[:hit.end()]
    result=checked114(dict(d,turns=turns),reg)
    return d if result['claims'] is d['claims'] else dict(d,reason=result['reason'],claims=[])

def candidates(active,ids):
    out=[]
    for e in active:
        _,_,p,f,v=e['action']
        pair=[i for i,u in enumerate(ids) if u!=p and u in GROUPS[f]]
        if len(pair)!=2 or ids[pair[0]]==ids[pair[1]] or v not in ids:continue
        if any(u and u!=p and i not in pair for i,u in enumerate(ids)):continue
        out.append((e,pair))
    return out

class Writer115(Writer114):
    def __init__(self,seed=11,initial=None):
        super().__init__(11,initial)
        self.intent=load('intent',seed)

    @torch.inference_mode()
    def score(self,matches,ids,pair,net=None,labels=LABELS):
        words=['Perth' if i in pair else 'Ada' if ids[i] else '"' if m[0] in QUOTES and
               (i==0 or i==len(matches)-1 or m[0] not in "'’" or
                not (matches[i-1].end()==m.start() and m.end()==matches[i+1].start()
                     and matches[i-1][0].isalnum() and matches[i+1][0].isalnum())) else m[0]
               for i,m in enumerate(matches)]
        keys,marks=ground(words,[['WRITE','S0','P0','city','Hobart']],{'Ada':'P0'})
        rec=[(' '.join(words),{w:v for _,w,v in keys if v})]
        x=self.features.matrix(self.features.extract(rec))[:,:,:448]
        z,tags=(self.intent if net is None else net)(x,torch.tensor(marks),torch.tensor([FIELDS.index('city')]))
        probs=z[0].double().softmax(0).tolist()
        return dict(zip([v.lower() for v in labels],probs)),tags[0].tolist()

    def intercept(self,d,turn,offset,reg,matches,lookup,active,future):
        text=d['turns'][turn];route=d['routes'][turn]
        ids=[lookup.get(m[0].casefold()) for m in matches]
        bare=unquote(text)
        quoted=bare!=text or bool(re.search(r'["“”«»‘]',text))
        mixed='?' in text
        form='quoted' if quoted else 'mixed' if mixed else 'plain'
        def stop(intent,reason,score=1.):
            route.update(kind='QUESTION' if intent=='question' else 'CHAT',reason=reason,
                         interpretation=dict(intent=intent,form=form,score=score))
            return True
        if re.search(PROHIBIT,text,re.I):return stop('unclear',WHY['blocked'])
        # A quote wrapping instructions is never reduced to an executable command.
        if (re.search(ATTR,text,re.I) or re.search(r'["“”«»‘]|(?<!\w)\'',bare) or
            quoted and re.search(REPORT,text,re.I) and not re.search(r'\bI (?:said|wrote|asked)\b',text,re.I)):
            return stop('reported',WHY['reported'])
        if re.search(r'\?[.!…\s]*$',text):return stop('question',WHY['question'])
        if re.search(r'\bretract\b',text,re.I):return False
        if not quoted and not mixed and re.fullmatch(LITERAL,text,re.I):return False
        possible=candidates(active,ids)
        if not possible:
            if quoted:return stop('unclear',WHY['ambiguous'])
            return False
        if len(possible)!=1:return stop('unclear',WHY['ambiguous'])
        prev,pair=possible[0]
        _,source,p,f,old=prev['action']
        names={v:k for k,v in reg.items()}
        if p not in names or old in PERSON and old not in names:return stop('unclear',WHY['ambiguous'])
        # Ordinary statements with a named subject keep their existing full-claim editor.
        if p in ids and not mixed and not quoted and not re.search(REPORT,text,re.I) and not re.search(HEADING,text,re.I):return False
        scores,tags=self.score(matches,ids,pair)
        raw=max(scores,key=scores.get)
        high=scores[raw]
        if raw=='reported':return stop('reported',WHY['reported'],high)
        if mixed and (raw=='other' or not re.search(r'\?\s*\S',text)):return stop('question',WHY['question'],high)
        if not mixed and re.search(DIRECT,text,re.I) and raw=='other':return stop('question',WHY['question'],high)
        if raw=='other' and not quoted and not mixed and route['kind']=='FACT' and any(ids[i] in PERSON for i in pair):
            return False
        a,b=pair
        def margin(i):return tags[i][0]-tags[i][1]
        if margin(a)>margin(b):a,b=b,a
        score=1/(1+math.exp((margin(a)-margin(b))*.5))
        val=ids[b]
        ready=scores['edit']>=CUT['sure']
        if scores['edit']+scores['tentative']<CUT['write'] or score<CUT['role']:
            state='unclear'
        elif val==old:state='keep'
        elif (p,f) in future:state='unclear'
        else:state='change' if ready else 'confirm'
        def show(x):return names.get(x,x)
        route['direction']={'from':show(ids[a]),'to':show(val),'saved':show(old),'decision':state,'score':score}
        intent='edit' if ready else 'tentative'
        if state=='unclear':return stop('unclear',WHY['stale' if (p,f) in future else 'unclear'],high)
        if state=='keep':return stop(intent,WHY['keep'],high)
        claims=d['claims']
        if any(c['candidate'][2:4]==[p,f] and c['mode']!='check' for c in claims):
            d['reason']=REASON['repeated']
            return stop('unclear',d['reason'],high)
        claims[:]=[c for c in claims if not (c['mode']=='check' and c['candidate'][2:4]==[p,f])]
        route.update(kind='CORRECTION',reason='',interpretation=dict(intent=intent,form=form,score=high))
        op=['WRITE',source,p,f,val]
        def span(i):return [offset+matches[i].start(),offset+matches[i].end()]
        claims.append(dict(turn=turn,mode='correction',previous=prev,initial='REVIEW',status='REVIEW' if ready else 'ASK',
            candidate=op,raw=raw.upper(),scores=scores,reference=span(a),cue=None,claim=[offset,offset+len(text)],
            spans=dict(person=span(ids.index(p)) if p in ids else None,value=span(b)),
            later=-1,priorText=description(prev['action'],reg),subject=names[p],
            reason=REASON['edit' if ready else 'unsure'],
            question=None if ready else 'Can you confirm that '+description(op,reg)+'?'))
        if len(claims)>6:d['reason']=REASON['ambiguous']
        return True

def export():
    weights={k:base64.b64encode(t.numpy().astype('<f4').tobytes()).decode() for k,t in load('intent').state_dict().items()}
    h=dict(weights=weights,labels=LABELS,why=WHY,cut=CUT,report=REPORT,prohibit=PROHIBIT,direct=DIRECT,heading=HEADING,attribution=ATTR)
    return ('window.HEADS115='+json.dumps(h,separators=(',',':'))+';\n').encode()
if __name__=='__main__':(ROOT/'viewer/context/heads115.js').write_bytes(export())
