"""English surface forms shared between the Python and JavaScript front ends."""
import re
from previous.comparison import NAME, person, strip, old, normalize
from previous.dialogue import REL

N='('+NAME+')'
PAIR=r'(?:(?:both|either) )?'+N+r'(?:,? (?:and|as well as|along with|&|plus) )'+N
MID=r' (?:(?:now|still|both|apparently|actually|really|each|also|currently|definitely|usually|always|reportedly|supposedly|probably|might|may|could|never|will|do|don\'t|not|no longer|are|were|did|would|must|seem to) ){0,5}'
SAME=r'(?:exactly |precisely |just )?(?:(?:the|that|one and the) )?(?:very )?same '
OBJ=r'(?:person|one|individual|contact|friend|colleague|teammate|mentor|account|artist|neighbou?r|client|musician|volunteer|guide|partner|classmate|somebody|someone)'
C=r'(?:favou?rite )?(?:colou?r|shade|hue|colou?r preference)'
L=r'(?:city|town|place|location|home city|area)'
J=r'(?:occupation|job|profession|role|line of work|work|career|trade)'
END=r'(?=$|\s*[,;.!?–—]|\s+(?:at|with|on|in|for|now|too|as well|after|these days|today|but|and|while|though|actually|according to|from)\b)'
FORMS=[]
for field,pattern in zip(REL,[
    r'(?:(?:like|love|prefer|choose|pick|have|favour|favor|share|want|go for|into) '+SAME+C+r'|share (?:a |one )?favou?rite colou?r)',
    r'(?:(?:live|reside|based|living|settled|stay|moved|located|are) (?:over )?in |(?:come|are) from |call |in |share )'+SAME+L+r'(?: home)?',
    r'(?:(?:work in|have|have got|do|hold|share|in|work|doing|got|work at|working in|do exactly) '+SAME+J+r'|do (?:the )?same thing for a living|share (?:a |one )?(?:job|profession))',
    r'(?:trust|trusting|put (?:their )?trust in|rely on) '+SAME+OBJ,
    r'(?:help|assist|support|helping|lend a hand to) '+SAME+OBJ,
    r'(?:follow|following|keep following|subscribe to) '+SAME+OBJ,
]):
    FORMS.append((r'(?:^|[\s,;:–—])'+PAIR+MID+'(?:'+pattern+')'+END,field))
for noun,idx in [(C,0),(L,1),(J,2)]:
    FORMS.append((r'(?:^|[\s,;:–—])'+PAIR+r"(?:'s)? "+noun+r"s? (?:match|are (?:both )?the same|is the same|are identical)"+END,REL[idx]))

PAT={
 'trigger':r"\b(?:same|identical|match|share)\b",
 'continue':r'^\s*,?\s+(?:and|plus|but|and also) (?:they )?(?=(?:also |both )?(?:like|love|prefer|have|share|live|work|do|trust|help|follow|assist|support|are)\b)',
 'block':r"\b(?:if|whether|might|may|maybe|possibly|perhaps|would|could|probably|allegedly|supposedly|rumou?r|hypothetical|imagine|suppose|apparently|guess|think|thinks|thought|wish|seem|seems|unsure|doubt|not sure|false|uncertain|unclear|wonder|wondering|pretend|denied|denies|joke|joking|unlikely|guessing|unconfirmed|not|nobody|neither|either|nor|never|no longer|used to|didn't|doesn't|don't|isn't|aren't|won't|can't|wasn't|weren't|cannot|will|formerly|previously|forget|wrong|mistaken)\b",
 'withdraw':r"^(?:(?:actually|sorry|please|wait|no|hang on|on second thought|okay|well)[, ]+)*(?:i )?(?:take back|retract|withdraw|cancel|drop|disregard|scratch|ignore|forget|was wrong about|am retracting|am withdrawing) (?:what i (?:said|told you)|(?:my |the )?(?:previous |earlier |last )?(?:note|claim|remark|report|statement|message|comment|bit|entry|part|information|answer|comparison|link)) (?:about |saying |that |where )?",
 'undo':r"^(?:(?:sorry|actually|please|wait|no|hang on|on second thought|okay|well)[, ]+)*(?:(?:i )?(?:take (?:it|that|that one|that comparison|that link) back|withdraw|retract|cancel|drop|disregard|scratch|forget|undo|take back)(?: (?:that|it|my (?:previous |last |earlier )?(?:comparison|claim|statement|link|report)|the comparison|that comparison|that link))?)$",
 'uncertain':r"\b(?:i'm not sure|not sure (?:if|whether|who)|i don't know|i do not know|nobody knows|no idea|can't (?:say|tell|confirm)|i can't remember|i wonder|unclear|unconfirmed|unsure|i'm guessing|a guess|only a guess|no evidence|no proof|no clue|could be wrong|don't know|we don't know)\b",
 'intro':r"^(?:for|on|at|during|in|according to|from|as for|about|regarding) [^,:;.!?]{1,56}[,:] +",
 'predicate':r"\b(?:trusts?|helps?|follows?|lives?|works?|likes?|prefers?|is|was|are|might|not|never|don't)\b",
 'report':r"^(?:(?:and|oh|well|actually|so|look|yes|now|apparently|okay|also|anyway)[, ]+)*(?:(?:i|we)(?:'ve| have)? (?:just |also |recently )?(?:heard|read|learnt|learned|was told|were told|had confirmation|have confirmation|found out|can confirm|remember|was informed|was just told)(?: (?:from|on|in) [^,;:.!?]{1,36}?(?= that |[,:]))?|(?:(?:my|the|our|a|this|that|one|his|her|their) )?(?:(?:new|latest|old|other|written|second|updated|printed|handwritten|pencil|paper|little|earlier|morning|first|club|last|blue|red|sign-up|team|staff) ){0,3}(?:note|notes|list|record|records|ledger|sheet|form|file|files|schedule|card|log|directory|chart|message|notebook|roster|paper|spreadsheet|register|board|report|email|text|entry|source|clipboard|copy) (?:also |clearly )?(?:says?|shows?|reads?|confirms?|indicates?|claims?|mentions?|states?|has it|tells? me)|(?:i|we)(?:'ve| have)? (?:found|saw|have|got|received|read|came across|am looking at|wrote|have got) [^,;:.!?]{1,65}? (?:saying|stating|showing|that says|says|which says|confirming|telling me|that reads|listing|that said)|(?:i was told|word is|someone (?:told me|said)|(?:it )?turns out|i can say|all i know is|i know|i'm told|i am told|i've been told|it says here|it says|i was informed|i have a report))[, :]+(?:that )?",
 'typed':r"^(?:(?:i|we)(?:'ve| have)? (?:got|have|put|listed|recorded|marked|wrote|noted|had)|(?:my|the|our|this|a) [^,.!?]{1,38}? (?:lists?|puts?|shows?|has|gives?|records?)) "+N+r" (?:down |listed |recorded |marked )?(?:as )?(living in|based in|in|working as|working as a|working as an|being a|being an|a|an|liking|preferring|trusting|helping|following) "+N+r"$",
 'lead':r'^(?:and|but|while|then|so|whereas|and then|plus|yet)\s+',
 'join':r'(?:\s*(?:[,;–—]\s*|\s+(?:and|but|while|whereas|then|plus)\s*))$',
 'next':r'^\s*[,;–—]?\s*(?:(?:and|but|while|whereas|then|plus)\s+)?(?='+NAME+r' (?:also |now |still )?(?:trusts|helps|follows|likes|works|lives|is|has|and)\b|(?:so|as) (?:does|do|is)\b)',
 'revoke_pair':r'^(?:please |actually,? |sorry,? )?(?:i )?(?:retract|take back|withdraw|cancel|drop|disregard|scratch|ignore) (?:that )?',
 'unsure_pair':r"\b(?:unless|no way|no reason|no evidence|no information|no confirmation|without (?:any )?(?:evidence|proof)|no one knows|no-one knows|far from certain|what if|let's say|supposing|hypothetically|i assume|i suspect|disputed|is it true|can anyone|supposed to|supposedly|i doubt|i misread|nonsense|false|mistake|different people|do not|retract|withdraw|take back|cancel)\b",
 'hearsay':r"\b(?:heard|told|reported)\b",
 'fact':r'^'+N+r' (?:now |still |actually |also )?(?:likes?|prefers?|lives?|works?|trusts?|helps?|follows?|is|has|supports?|assists?|loves?)\b',
}
TYPED={'living in':1,'based in':1,'in':1,'liking':0,'preferring':0,'trusting':3,'helping':4,'following':5}
MARK=['likes','lives in','works as a','trusts','helps','follows']
RX={k:re.compile(v,re.I) for k,v in PAT.items()}
RULES=[(re.compile(v,re.I),field) for v,field in FORMS]

def findpair(s):
    if not RX['trigger'].search(s):return None
    hits=[]
    for rule,field in RULES:
        m=rule.search(s)
        if m:hits.append((m,field))
    if hits:return min(hits,key=lambda x:x[0].start())

def plan(sentence,src,indirect=True,depth=0):
    s=strip(sentence)
    if not s or len(s)>600 or depth>6:return [('ordinary',sentence)]
    q='?' in sentence
    revoke=RX['withdraw'].match(s)
    pair=findpair(s)
    if pair:
        m,field=pair
        pre=s[:m.start()].strip()
        post=s[m.end():]
        a,b=person(m[1],src),person(m[2],src)
        tail=RX['next'].match(post) if post else None
        join=RX['join'].search(pre)
        if not q and join and RX['predicate'].search(pre[:join.start()]):
            return plan(pre[:join.start()],src,indirect,depth+1)+plan(s[m.start():].strip(),src,indirect,depth+1)
        if tail and not q and tail.end()>0:
            return plan(s[:m.end()],src,indirect,depth+1)+plan(post[tail.end():],src,indirect,depth+1)
        revoke=revoke or RX['revoke_pair'].match(s)
        blocked=(q or not a or not b or normalize(a)==normalize(b) or bool(RX['block'].search(s))
                 or bool(RX['uncertain'].search(s)) or bool(not revoke and RX['unsure_pair'].search(s)))
        extra=RX['continue'].match(post)
        if extra and not blocked and not revoke:
            rest=a+' and '+b+' '+post[extra.end():]
            if findpair(rest):return [('pair',([a,b],field,'link'))]+plan(rest,src,indirect,depth+1)
        return [('pair',([a or m[1],b or m[2]],field,'reject' if blocked else 'undo' if revoke else 'link'))]
    if RX['undo'].match(s) and not q:return [('undo',sentence)]
    if not indirect or q:return [('ordinary',sentence)]
    if revoke:
        body=s[revoke.end():].strip()
        if RX['fact'].match(body):return [('withdraw',body)]
        return [('ordinary',sentence)]
    if RX['uncertain'].search(s) and RX['predicate'].search(s):return [('blocked',sentence)]
    typed=RX['typed'].match(s)
    if typed:
        field=TYPED.get(normalize(typed[2]),2)
        return [('record',typed[1]+' '+MARK[field]+' '+typed[3]+'.')]
    intro=RX['intro'].match(s)
    if intro and not RX['predicate'].search(intro[0]):s=s[intro.end():]
    report=RX['report'].match(s)
    if report:
        content=s[report.end():]
        if RX['block'].search(s):return [('blocked',sentence)]
        if RX['hearsay'].search(report[0]) and RX['trigger'].search(content):return [('blocked',sentence)]
        if RX['fact'].match(content):return [('record',content+'.')]
    fact=RX['fact'].match(s)
    if intro and fact and person(fact[1],src) and not RX['block'].search(sentence):
        return [('record',s+'.')]
    return [('ordinary',sentence)]

def units(text,indirect):
    src,body=old.speaker(old.clean(text))
    result=[u for t in re.split(old.RULE['break'],body) if t.strip() for u in plan(t.strip(),src,indirect)]
    return src,result if any(k!='ordinary' for k,_ in result) else None
