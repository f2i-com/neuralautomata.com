"""Parse a named comparison into two addresses, never into a predicted value.

The same ordered patterns and dictionaries feed the Python and browser readers.
Ordinary statements continue through the complete 1.9 reader.
"""
import re
from .previous.ellipsis import NAME, old, bearer, strip
from .previous.dialogue import REL, normalize

N='('+NAME+')'
P=r"(?:now |also |still |actually |apparently |usually |currently |even |just |really |both )*"
SAME=r'(?:(?:exactly |just )?(?:the )?(?:very )?same )'
V=r'(trusts?|helps?|follows?|assists?|supports?)'
VERB={w:field for group,field in [('trust','trusts'),('help assist support','helps'),('follow','follows')]
      for base in group.split() for w in (base,base+'s')}
OBJECT=r'(?:person|one|individual|colleague|friend|teammate|neighbou?r|contact|account|mentor|artist|musician|classmate|person online)'
M=r'(?:(?:the )?(?:very )?same )?'
NOUN=[r'(?:favou?rite )?(?:colou?r|shade|hue|colou?r preference)', r'(?:city|town|place|location|area|home city)',
      r'(?:job|role|occupation|profession|work|line of work|career)']
AUX=r'(?: (?:does|did|do|is|has|was|lives|works|likes|prefers|has got)(?: in)?)?'
END=r"(?:,? (?:too|as well|now|again|these days|still|actually|apparently|online|here|there|of course|after all|on weekends|every day|in fact|at work|it turns out|by the way|(?:for|in|on|at|during|with) (?:the|our|this) [^,;.!?]+))?"
LEAD=r'(?:^|[,\s:–—])'
# Pattern, recipient group, anchor group, destination and read field. Integer = captured verb.
FORMS=[]
def rule(pattern,who,anchor,write,read=None):
    FORMS.append((LEAD+pattern+END+'$',who,anchor,write,write if read is None else read))

# Explicit relative verbs may differ. "I help whoever Lu trusts" reads trust and writes help.
rule(N+' '+P+V+r' (?:just |exactly )?(?:whoever|whomever|who|whom) '+N+' '+V,1,3,2,4)
rule(N+' '+P+V+r' (?:the |that )?'+M+OBJECT+r' (?:as |who |whom |that )?'+N+' '+V,1,3,2,4)
rule(N+' '+P+V+r' '+SAME+r'(?:'+OBJECT+r' )?(?:as |that |whom |who )'+N+AUX,1,3,2)
rule(N+' '+P+V+r' '+SAME+OBJECT+' '+N+r' (?:does|did)',1,3,2)
rule(N+' '+P+V+r' (?:the )?(?:person|one) (?:that |whom |who )?'+N+r' (?:does|did)',1,3,2)
rule(N+' '+P+V+r' (?:the )?(?:person|one) (?:that |whom |who )?'+N+' '+V,1,3,2,4)
rule(r'(?:the )?(?:person|one) (?:that |whom |who )?'+N+' '+V+r' is (?:also )?(?:the )?(?:same )?(?:one|person) (?:that |who |whom )?'+N+' '+V,3,1,4,2)
rule(r'(?:whoever|whomever|the person|the one) '+N+' '+V+r',? '+N+' '+V+r'(?: too| as well)?',3,1,4,2)
for i,verb in enumerate(('trusted','helped','followed')):
    rule(N+' '+P+V+r' (?:the )?'+M+OBJECT+' '+verb+' by '+N,1,3,2,REL[i+3])
    rule(r'(?:the )?(?:person|one) (?:that |whom |who )?'+N+' '+V+' is (?:also )?'+verb+' by '+N,3,1,REL[i+3],2)

for i,(field,phrase) in enumerate(zip(REL,[
        r"(?:likes?|prefers?|loves?|likes? wearing|has|have|picks?|chooses?|favou?rs?|goes? for|is fond of)",
        r"(?:lives? in|resides? in|is based in|is in|lives? over in|comes? from|is from|moved to|is living in|is currently living in|calls?)",
        r"(?:works? in|works? at|has|have|has got|does|do|is in|holds?|is doing|took|got|works?)"])):
    noun=NOUN[i]
    rule(N+' '+P+phrase+' '+SAME+noun+r' (?:home )?(?:as |that )'+N+AUX,1,2,field)
    rule(N+r"'s "+P+r"(?:got |in |living in |based in |doing )"+SAME+noun+' as '+N+AUX,1,2,field)
    rule(N+r"'s "+noun+r" (?:is (?:the )?same as |matches |is just like |is like )"+N+r"(?:'s)?",1,2,field)
    rule(N+' '+P+r"shares? "+N+r"'s "+noun,1,2,field)
    rule(N+' '+P+r"shares? (?:the )?(?:same )?"+noun+' with '+N,1,2,field)
    rule(N+' '+P+r"has "+noun+r" (?:just )?like "+N+r"'s",1,2,field)
    rule(N+r',? (?:has |in )?'+SAME+noun+' as '+N+AUX,1,2,field)
    rule(N+' '+P+phrase+r' (?:just |exactly )?(?:what|where|whatever|wherever) '+N+' '+[r'(?:likes|prefers|loves)',r'(?:lives|is based)',r'(?:does|has)'][i],1,2,field)
rule(N+' '+P+r'(?:lives?|is based) (?:in )?'+SAME+r'(?:city|town|place) (?:as |that )?'+N+' (?:lives|is based)(?: in)?',1,2,'lives')
rule(N+' '+P+r'likes? '+SAME+NOUN[0]+r' (?:as |that )?'+N+r' (?:likes|prefers)',1,2,'likes')
rule(N+r"'s "+NOUN[0]+r' is '+SAME+r'as '+N+r"(?:'s)?",1,2,'likes')
rule(N+' '+P+r'(?:has|does|works in) '+SAME+NOUN[2]+r' (?:as |that )?'+N+r' (?:has|does)',1,2,'works')
rule(N+' '+P+r'(?:likes?|prefers?) (?:just )?(?:what|whatever) '+N+r' (?:likes|prefers|loves)',1,2,'likes')
rule(N+' '+P+r'(?:lives?|is based) (?:right )?(?:where|wherever) '+N+r' (?:lives|is based)',1,2,'lives')
rule(N+' '+P+r'does (?:the )?same (?:work|thing) (?:for a living )?as '+N+AUX+r' for a living',1,2,'works')

PAT={
 'cue':r"\b(?:same\b[^.!?]{0,90}\bas|same (?:person|one|city|job|colou?r)|(?:person|one) (?:followed|trusted|helped) by|(?:job|city|colou?r) like|whoever|whomever|wherever|whatever|shares?|(?:person|one) (?:that |who |whom )?"+NAME+r" (?:follows|helps|trusts|does)|(?:likes?|lives?|helps?|trusts?|follows?|does|works?) (?:who|whom|what|where)|(?:job|city|colou?r|occupation|profession) (?:matches|is like|is just like))\b",
 'weak':r"\b(?:if|whether|maybe|might|perhaps|probably|may|suppose|possibly|could|would|hypothetical|never|neither|nor|not|no longer|unlikely|used to|formerly|previously|retract|withdraw|cancel|take back|ignore|didn't|doesn't|don't|isn't|wasn't|can't|won't|wish|think|thinks|wonder|guess|unsure|doubt|rumou?r|pretend|denies|denied|asked|heard|someone said|they say|thought|no way|apparently|reportedly|seems|suspect|allegedly)\b",
 'split':r"\s*(?:,\s*(?:(?:and|while|but|then|whereas|plus) )?|[—–]\s*|\s+(?:and|but|while|whereas|plus|then)\s+)",
 'right':r"^(?:(?:and |then |also )?(?:"+NAME+r" (?:also |still |now )?)?(?:likes?|prefers?|lives?|works?|is|has|does|helps?|trusts?|follows?|shares?|moved|assists?|supports?)\b|(?:so|as) (?:do|does|is)\b)",
 'short':r"^(?:the )?same (?:(person|one|city|job|colou?r) )?as "+N+AUX+END+'$',
 'pronoun':r"^(?:she|he|they)$",
 'pair':r'^(?:both )?'+N+' and '+N+r' (?:both )?((?:like|prefer|live|have|work|help|trust|follow|share) .+)$',
 'strong':r"\b(?:same (?:person|one|contact|friend|colleague|job|city|place|town|colou?r|role|profession|occupation|shade) (?:as |that |who |whom )?|whoever|whomever|(?:follows?|helps?|trusts?|likes?|lives? in) (?:the )?same as |(?:follows?|helps?|trusts?) (?:the )?(?:person|one) )",
 'implied':r'^(?:also |now |still )?(?:likes|lives|works|helps|trusts|follows|has|does|prefers|shares|is) ',
 'denyname':r'^(?:same|someone|somebody|nobody|person|friend|whom|whoever|anyone|whatever|whomever|one|both|other|else|the|us|you|she|he|they|it|not|no|which|who|yes|nothing|mine|people|each|either|my|we|his|her|their)$',
 'other':r"\b(?:same (?:goes|applies|holds|here|story|for|with|(?:city|colou?r|job|place|one|town|person) (?:for|with))|(?:did|does|do) the same)\b",
}
RX={k:re.compile(v,re.I) for k,v in PAT.items()}
RULES=[(re.compile(p,re.I),*args) for p,*args in FORMS]

def person(w,src):
    w=re.sub(r"'s$",'',w,flags=re.I)
    if not w or RX['denyname'].fullmatch(w):return ''
    return bearer(w,src)

def candidate(s):
    for pat,who,anchor,write,read in RULES:
        m=pat.search(s)
        if m:
            field=lambda k:VERB[normalize(m[k])] if isinstance(k,int) else k
            return m[who],m[anchor],field(write),field(read)
    return None

def parse(s,src,topic,pending):
    if not RX['cue'].search(s):return
    if len(s)>600:return ('','','','',True)
    if topic and RX['implied'].search(s):s=topic+' '+s
    c=candidate(s)
    short=RX['short'].search(s)
    if not c and short and pending and not pending[2]:
        hint=normalize(short[1] or '')
        r=REL.index(pending[1])
        if hint and hint not in [('colour','color'),('city',),('job',),('person','one')][min(r,3)]:
            return ('','','','',True)
        c=(pending[0],short[2],pending[1],pending[1])
    if not c and (RX['other'].search(s) or short or not RX['strong'].search(s)):return
    if not c:return ('','','','',True)
    who,name,write,read=c
    p=topic if RX['pronoun'].search(who) else person(who,src)
    a=person(name,src)
    blocked=not p or not a or bool(RX['weak'].search(s)) or '?' in s
    return (p or '',a,write,read,blocked)

def divide(s,depth=0):
    """Separate adjoining finite clauses while keeping relative clauses intact."""
    if depth>=8 or '?' in s or not RX['cue'].search(s) or RX['weak'].search(s):return [s]
    pair=RX['pair'].search(strip(s))
    if pair and candidate(pair[1]+' '+pair[3]):
        return [pair[i]+' '+pair[3] for i in (1,2)]
    for m in RX['split'].finditer(s):
        a,b=strip(s[:m.start()]),strip(s[m.end():])
        if not a or not b or not (RX['right'].search(b) or RX['pair'].search(b)):continue
        if RX['cue'].search(a) or RX['cue'].search(b):
            if candidate(s) and not candidate(a) and not candidate(b):continue
            return divide(a,depth+1)+divide(b,depth+1)
    return [s]

def parts(text):
    src,body=old.speaker(old.clean(text))
    if not RX['cue'].search(body):return src,None
    if len(body)>1200:return src,[body]
    if not RX['strong'].search(body) and not RX['short'].search(strip(body)) and not any(candidate(strip(s)) for s in re.split(old.RULE['break'],body)):
        return src,None
    return src,[p for s in re.split(old.RULE['break'],body) if s.strip() for p in divide(s.strip())]
