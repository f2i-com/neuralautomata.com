"""A small, inspectable English grammar. It proposes (subject, auxiliary, focus)
for elliptical clauses. It never chooses a value for an omitted predicate.
All lexical tables below are exported into the browser engine.
"""
import re
from .previous.baseline.base.first_pass import NAME,normalize,ok,IDS
from .previous.baseline import dialogue as old
from .previous.language import MARK,STOP
from .previous.dialogue import REL

N='('+NAME+')'
G=NAME+'(?: and '+NAME+')?'
AUX=r'(?:do|does|did|is|am|are|was|were)'
FOCUS=r'(?:both(?: things)?|all (?:three|of (?:that|those|them))|the same(?: thing)?|the former|the latter|the first(?: one)?|the second(?: one)?|the last(?: one)?)'
TAIL=r'(?:\s*,?\s+(?:too|as well|also|likewise|either|of course|these days|now|in fact|apparently|actually|every day|every week|at weekends|on weekends))?'
FIELDS=[r'colou?r|shade|favou?rite colou?r|colou?r preference',r'city|home|location|place|town|address',r'job|occupation|profession|work',r'trust',r'help',r'follow']
FN='(?:'+'|'.join(FIELDS)+')'
# Groups describe operation, subjects and optional restriction.
FORMS=[
 (r'(?:so|as) ('+AUX+r') ('+G+r')'+TAIL,1,2,0,0),
 (r'('+G+r') (?:also )?('+AUX+r')(?: (?:it|that|so))? (too|as well|likewise|also)',2,1,0,0),
 (r'('+G+r') (?:also )?('+AUX+r') ('+FOCUS+r')'+TAIL,2,1,3,0),
 (r'('+G+r') (?:also )?('+AUX+r') so'+TAIL,2,1,0,0),
 (r'('+G+r'),? (?:too|as well|likewise|also|ditto)',0,1,0,0),
 (r'(?:(?:the )?same (?:goes|holds|is true|applies) for|(?:the )?same (?:for|with|as)|(?:it.s |that.s |the )?the same for|ditto (?:for|with)|likewise (?:for|with)|that goes for|that applies to|the same applies to|that.s true (?:for|of)|(?:the )?same story (?:for|with)) ('+G+r')'+TAIL,0,1,0,0),
 (r'(?:same here|ditto|likewise|me too|same for me|me as well|same with me|count me in|same goes for me|that makes two of us)',0,-1,0,0),
 (r'(?:as (?:for|to) |for )('+G+r'),? (?:the same|ditto|likewise|same again|same story|same thing)',0,1,0,0),
 (r"("+G+r") (?:does|has|is) (?:it|that|the same)(?: too| as well| also)?",0,1,0,0),
 (r"(?:same|ditto|likewise),? (?:goes )?(?:for|with) ("+G+r")",0,1,0,0),
 (r'(?:(?:the )?same|identical) ('+FN+r') (?:for|with|as) ('+G+r')'+TAIL,0,2,0,1),
 (r'('+G+r') (?:has |is in |works in |lives in |does )?(?:the )?same ('+FN+r')'+TAIL,0,1,0,2),
 (r'(?:as for |for )?('+G+r'),? ('+FOCUS+r')'+TAIL,0,1,2,0),
 (r'(?:both|all) (?:are true|apply|go) (?:for|of|to) ('+G+r')'+TAIL,0,1,-1,0),
 (r'('+G+r') (?:feels|does|says) the same'+TAIL,0,1,0,0),
]
PAT={
 'deny':r"^(?:not\s+"+NAME+r"|"+NAME+r"\s+(?:doesn't|isn't|won't|can't|didn't|wouldn't|does not|did not|is not|might|may|could|probably does|might too|might not|never does|did not either)|(?:(?:neither|nor)\s+(?:do|does|is|did)|so\s+(?:might|could|would|may|doesn't))\s+"+NAME+r"|(?:maybe|perhaps|possibly)\s+"+NAME+r"(?: (?:too|does too|does|as well))?|(?:I|we) (?:don't|do not) know (?:whether|if) .+)$",
 'trim':r'^[\s,;:–—-]+|[\s,;.!–—-]+$',
 'filler':r"^(?:(?:and|but|well|oh|yes|yeah|yep|right|actually|also|apparently|ok|okay|by the way|for the record|turns out|it turns out|come to think of it|you know what|funny enough|as it happens)[, ]+)+",
 'tail':r"(?:,?\s+(?:at least(?:\s+[^,;]+)?|(?:for|at|in|on) (?:the|our|this) [\w '-]+|every (?:day|evening|morning|week|weekend)|at work|in town|by the way|as far as I know|last I checked)|\s*[,–—]\s*(?:to be fair|by the way|incidentally|I can confirm|actually|in fact|of course))$",
 'sep':r'\s*(?:,\s*(?:and |but |while |though |yet |although |whereas )?|[;—–]\s*|\s+(?:and|but|while|though|yet|whereas|although)\s+|\s+(?=as (?:do|does|is|am|are)\s)|\s+(?=so (?:do|does|is|am|are)\s))',
 'weak':r"\b(?:if|whether|maybe|might|perhaps|probably|may be|suppose|apparently|guess|rumou?r|possibly|could|would|almost|joking|pretend|apparently|hypothetical|never|neither|nor|not|no longer|unlikely|used to|formerly|previously|yesterday|retract|withdraw|forget|cancel|take back|ignore|didn't|doesn't|don't|isn't|wasn't|can't|wish|think|thinks|wonder)\b",
 'social':r"^(?:hello|hey|hi|cheers|thanks|thank you|good to know|fine|okay|ok|right|great|nice|wow|oh|got it|good morning|that's nice|interesting|good to hear|all right|cool|that makes sense)(?: everyone| very much| a lot)?$",
 'cue':r"\b(?:so (?:does|is|do|am|are)|(?:does|do|is|am|are) (?:both|too|as well|the same|the former|the latter)|the same (?:goes|holds|applies)|same here|me too|ditto|likewise)\b",
 'passive':r'\b(?:trusted|helped|assisted|followed|supported) by\b',
 'relative':r'\b(?:who|whom|whose|where)\b',
 'inside':r',\s*(?:who|whom|whose|where)\b[^,]+,',
 'predicate':r"\b(?:likes?|prefer[s]?|loves?|li(?:ve|ves)|call[s]?|based|works?|follows?|trusts?|helps?|assist[s]?|supports?|is|am|are|moves?|moved|relocated|has|[a-z]+ed by)\b",
 'be':r"\b(?:is|am|are|'s) (?:now |still |also )?(?:a |an |the |based |living |working |following |helping |trusting |in )",
 'list':r'^(?:both |all )?('+NAME+r'(?:,\s*'+NAME+r'){0,4},? and '+NAME+r') (?:all |each |both )?(.+)$',
 'intro':r"^(?:for|at|on|in|during|according to|when|as far as|from|with|about|regarding|even though|after|before) [^,]{1,86},\s*",
 'contrast':r'^(.+?),?\s+(?:but|whereas|while)\s+(.+)$',
 'shortnames':r'^('+G+r')(?:,\s*(?:on|at|in|for|during|with) (?:the|our|this) [^,.!?]{1,48})?$',
 'anaphora':r"\b(?:he|she|his|her|him|their|they|them|that|it)\b",
 'verb':r'^(?:they )?(?:both |all |each |also )?(live|like|love|prefer|work|help|trust|follow|assist|support|are) (.+)$',
 'pluraljob':r'^(?:a |as |as a )?(baker|pilot|teacher|nurse)s?$',
 'group':r'^(?:they|we) (?:both|all|each) (.+)$',
 'pair':r'^(?:they )?(?:both|all|each) (.+)$',
 'cut':r'\s*,?\s+(?:but|while|whereas|and|plus|then)\s+(?=(?:(?:they )?(?:both|each|all|also) )?(?:live|work|like|love|prefer|trust|help|follow|assist|support|are)\b)',
 'selves':r'^(?:each other|one another)$',
 'reply':r"^(?:yes|right|well|indeed|oh|certainly|and|so|sure|ok|yep|also|yeah|now),?\s+",
 'refuse':r"^(?:the|both|they|it|we|him|her|she|he|someone|anyone|everyone|either|that|nobody|you|us|not|there|people|unknown|conflict|them|somebody|all|these|such|too|ditto|same|both|also|me|mine|myself|you|one)$",
}
# Surface expansions, only when there is an explicit value in the same statement.
J=r'(baker|teacher|pilot|nurse)'; C=r'(red|green|blue|gold)'; L=r'(Perth|Hobart|Darwin|Sydney)'
JOIN=r'(?:,\s*(?:and |but |whereas |while )?| (?:and|but|whereas|while) )'
for i,(verb,article,value) in enumerate([
    (r'(?:likes?|prefers?|loves?) ','',C),
    (r'(?:(?:lives?|is based|are based) in )',r'(?:in )?',L),
    (r'(?:(?:works? as|is|are) (?:a )?)',r'(?:as )?(?:a )?',J+'s?')]):
    extra=JOIN+'('+G+') '+article+value
    PAT['gap'+str(i)]='^('+G+') '+verb+value+extra+'(?:'+extra+')?$'

def expand(s,src,group,pending):
    if pending and pending[1] in REL[3:]:
        m=match('shortnames',s)
        if m:
            names=[bearer(x,src) for x in re.split(' and ',m[1],flags=re.I)]
            actor,field,inverse=pending
            if all(names) and (inverse or len(names)==1):
                return [(x+' '+field+' '+actor if inverse else actor+' '+field+' '+x)+'.' for x in names]
    intro=match('intro',s)
    if intro and not match('predicate',intro[0]):s=s[intro.end():]
    for r in range(3):
        m=match('gap'+str(r),s)
        if not m:continue
        items=[(bearer(w,src),v) for owners,v in zip(m.groups()[::2],m.groups()[1::2]) if owners
               for w in re.split(' and ',owners,flags=re.I)]
        if all(p for p,v in items):return [p+' '+MARK[r]+' '+v+'.' for p,v in items]
    pair=match('contrast',s)
    if pair:
        listed=distribute(pair[1],src,group)
        if listed and match('predicate',pair[2]):return listed+[pair[2]+'.']
    return distribute(s,src,group)
REWRITE=[
 (r"^(?:as for|speaking of|about) "+N+r",\s*(?:he|she|they)\b",r'\1'),
 (r"^I(?:'m| am) a "+J+r" and (?:my )?(?:sister|brother|friend|cousin|colleague|neighbou?r) "+N+r' is a '+J+r'$',r'I work as a \1 and \2 works as a \3'),
 (r"^we (?:both )?live [^,]+, "+N+r' in '+L+r' and '+N+r' in '+L+r'$',r'\1 lives in \2 and \3 lives in \4'),
 (r"^"+N+r' (?:is|works as) a '+J+r',? (?:and|while|but|whereas) '+N+r' (?:as )?(?:a )?'+J+r'$',r'\1 works as a \2 and \3 works as a \4'),
 (r"^"+N+r' (?:lives|is based) in '+L+r',? (?:and|while|but|whereas) '+N+r' (?:lives )?(?:in )?'+L+r'$',r'\1 lives in \2 and \3 lives in \4'),
 (r"^"+N+r' (?:likes|prefers|loves) '+C+r',? (?:and|while|but|whereas) '+N+r' '+C+r'$',r'\1 likes \2 and \3 likes \4'),
 (r"^"+N+r' (trusts|helps|follows) '+N+r',? (?:and|while|but|whereas) '+N+r' '+N+r'$',r'\1 \2 \3 and \4 \2 \5'),
 (r"^"+N+r" and "+N+r" (?:both )?(?:are|work as) (?:a )?"+J+r' and (?:a )?'+J+r',? respectively$',r'\1 works as a \3 and \2 works as a \4'),
]
SING={'live':'lives','like':'likes','love':'loves','prefer':'prefers','work':'works','trust':'trusts','help':'helps',
      'follow':'follows','assist':'assists','support':'supports','are':'is'}
def match(k,s):return re.search(PAT[k],s,re.I)
def strip(t):return re.sub(PAT['trim'],'',t,flags=re.I)
def bearer(text,src):
    if normalize(text) in ('i','me','myself'):return src or ''
    if not text[0].isupper() or not ok(text) or match('refuse',text) or normalize(text) in STOP or normalize(text) in IDS:return ''
    return text

def request(text,src):
    if not text or len(text)>240 or '?' in text:return
    s=re.sub(PAT['filler'],'',strip(text),flags=re.I)
    if match('weak',text):return
    t=match('tail',s)
    if t and not match('predicate',t[0]):s=s[:t.start()].strip()
    for pat,aux,who,limit,nominal in FORMS:
        m=re.fullmatch(pat,s,re.I)
        if not m:continue
        names=[src] if who<0 else [bearer(x,src) for x in re.split(' and ',m[who],flags=re.I)]
        if not all(names):continue
        a=normalize(m[aux]) if aux else ''
        kind='do' if a in ('do','does','did') else 'be' if a else 'either'
        f=normalize(m[limit]) if limit>0 else 'both' if limit<0 else ''
        focus='first' if 'first' in f or 'former' in f else 'last' if re.search('second|last|latter',f) else 'both' if 'both' in f or 'all' in f else 'plain'
        field=-1
        if nominal:
            field=next(i for i,p in enumerate(FIELDS) if re.fullmatch(p,m[nominal],re.I));focus='field'
        return names,kind,focus,field

def distribute(s,src,group):
    m=match('list',s);g=match('group',s)
    if not m and not g:return
    names=[bearer(w,src) for w in re.split(r',\s*(?:and )?| and ',m[1],flags=re.I)] if m else group
    if len(names)<2 or not all(names):return
    phrases=[]
    for part in re.split(PAT['cut'],(m or g)[2 if m else 1],flags=re.I):
        v=match('verb',part)
        if not v or re.search(r'\b(?:and|or|respectively|while|but|whereas|who|which)\b',v[2],re.I):return
        verb=SING[normalize(v[1])];value=v[2]
        j=match('pluraljob',value)
        if j and verb in ('works','is'):verb='works as a';value=normalize(j[1])
        phrases.append((verb,value))
    if not phrases:return
    return [name+' '+verb+' '+(names[1-i] if len(names)==2 and match('selves',value) else value)+'.' for i,name in enumerate(names) for verb,value in phrases]

def split(text,src,depth=0):
    """Find complete echo spans before processing the remaining ordinary clauses."""
    s=strip(text)
    if not s or len(s)>600 or '?' in text or depth>=8:return [(text,None)]
    direct=request(s,src)
    if direct:return [(s,direct)]
    if match('deny',s):return [(s,())]
    cuts=list(re.finditer(PAT['sep'],s,re.I))
    for i,edge in enumerate(cuts):
        left=strip(s[:edge.start()])
        if not left:continue
        right=strip(s[edge.end():])
        if match('deny',right) and not match('weak',left):
            return split(left,src,depth+1)+[(right,())]
        for end in [None]+cuts[i+1:i+4]:
            mid=strip(s[edge.end():end.start() if end else None])
            req=request(mid,src)
            if not req:continue
            if match('weak',left) and not re.search(r'\b(?:not|rather than)\s+'+NAME+'$',left,re.I):
                return [(left,None),(mid,())]
            return split(left,src,depth+1)+[(mid,req)]+(split(s[end.end():],src,depth+1) if end else [])
    for edge in cuts:
        req=request(s[:edge.start()],src)
        if req:return [(strip(s[:edge.start()]),req)]+split(s[edge.end():],src,depth+1)
    return [(text,None)]

def plan(text):
    src,body=old.speaker(old.clean(text))
    out=[]
    for t in re.split(old.RULE['break'],body):
        if t.strip():out+=split(t.strip(),src)
    # Preserve 1.8's sentence-to-sentence mention resolver when a pronoun needs it.
    if not any(req is not None for _,req in out) and any(match('anaphora',t) and not match('group',t) for t,_ in out[1:]):
        return src,[(body,None)]
    return src,out
