"""Type names and values, use both learned pointers, emit short claims in source order."""
import re
from . import expansion as chain
from .baseline import dialogue as old
from .baseline.base.first_pass import NAME,IDS,FIXED,REL,normalize,ok
from .grammar import PIVOTS,L

# Lexical typing is shared across learned and positional controls. Verb identity
# and all spelling information stay in a side table, invisible to the pointer.
LEX={
    'like':'likes like loves love enjoys enjoy prefers prefer picks chooses favours favors adores',
    'live':'live lives moved relocated resides reside settled based calls call makes staying',
    'work':'works work working employed earns hired became practises practices',
    'is':'is are am becomes being',
    'visit':'visits visit visiting visited travels travelled traveled spending spends headed flies trip weekend holiday',
    'no':"not neither never without cannot doesn't don't isn't can't won't hasn't wouldn't",
    'old':'formerly former was were yesterday previously once past',
    'doubt':'maybe might perhaps probably supposedly think thinks apparently wants hopes could plans wishes reportedly',
    'pron':'they she he his their', 'obj':'her him them',
    'pref':'colour color shade favourite favorite',
    'repair':'sorry actually correction instead meant',
    'and':'and plus also', 'while':'while whereas', 'but':'but yet however',
    'then':'then later', 'one':'one person', 'a':'a an', 'by':'by', 'who':'who',
    'whom':'whom', 'whose':'whose', 'where':'where', 'with':'with','in':'in',
    'the':'the', 'as':'as', 'it':'it', 'that':'that', 'from':'from',
    'home':'home', 'gets':'gets receives', 'has':'has', 'for':'for',
    'both':'both', 'each':'each', 'so':'so',
}
VERBS=[
    ['trust trusts relies depends confides','trusted','trusting'],
    ['help helps assists assist aids aid supports support','helped assisted supported','helping assisting supporting'],
    ['follow follows subscribes tracks','followed','following']]
LEXICON={w:k for k,ws in LEX.items() for w in ws.split()}
ACTIONS={w:(kind,r) for r,verbs in enumerate(VERBS,3) for kind,vs in zip('vpg',verbs) for w in vs.split()}
# These are common introductory words wrongly treated as new people by title case alone.
STOP=set(('this these here there those up down next back after before every monday tuesday wednesday thursday friday saturday sunday '+
          'tomorrow evening morning today earlier later also over out near between alongside regarding across through despite under '+
          'about according around among three two four another look everyone now hi hey yes yeah yep nope right great nice news interesting '+
          'meet remember quick fun guess give put tell try sure wait actually funny fine speaking knowing when where turns just correction '+
          'no first finally secondly really please without meanwhile besides unlike once from because again note seeing having living working '+
          "still apparently only sometimes recently originally well roster directory team i'd i'll i've i'm we'd we're we'd he'll she'll").split())|set(old.FILLER)
PROTECTED=r"\b(?:would|could have|suppose|imagine|perhaps if|unless|if|or|wish|joking|pretend|unclear|wonder|doubt|hypothetical|unconfirmed|uncertain|rumou?r|not sure|whether|guess|suspect|possibly|no longer|didn't|false|lied|mistakenly|retract|withdraw|disregard|ignore|forget|take back|scratch|what i said)\b"
START=r"^(?:maybe|perhaps|possibly|apparently|i (?:think|believe|heard)|someone said|i'm guessing|rumou?r|supposedly|they say|who|what|which|why|does|did|do|can|is|are|has|where)\b"
REFUSE=r"^(?:unknown|conflict|nobody|everyone|someone|somebody|anyone|narrator)$"
GLOSS=[
 (r"\b(he|she|who|that|it)'s\b",r"\1 is"),
 (r"'s\b(?= (?:a|an|the|in|now|trusted|helped|followed|based|working|following|helping)\b)",' is'),
 (r"'s\b",''),
 (r"\b(?:used to|last year|last month|last week)\b",'formerly'),
 (r"\b(?:works|working) (?:full time |part time )?as\b",'works as'),
 (r"\b(?:puts?|places?) (?:his |her |their )?(?:trust|faith|confidence) in\b",'trusts'),
 (r"\b(?:can )?(?:count|counts|rely|relies) on\b",'trusts'),
 (r"\b(?:has|have) (?:faith|confidence) in\b",'trusts'),
 (r"\b(?:lends?|gives?) ("+NAME+r") a (?:helping )?hand\b",r'helps \1'),
 (r'\b(?:gets|receives) (?:a (?:helping )?hand|help|support) from\b','is helped by'),
 (r'\b(?:works|serves|earns a living|makes a living) as\b','works as'),
 (r'\b(?:is )?(?:based|residing|living) in\b','lives in'),
 (r'\bteaches for a living\b','works as a teacher'),
 (r'\bbakes for a living\b','works as a baker'),
 (r'\s*,\s*not\s+'+NAME+r'\s*,\s*(?=and\b)',', '),
 (r'\b(?:his|her|their) (?:favorite|favourite)\b','their favourite'),
 (r'\b(?:also|still|usually|often|just|really|currently|now|also|actually|always|directly|in turn|both)\b',' '),
 (r"\s+",' ')]
# Expand only subjects explicitly paired at the start of a report.
PAIR=r'^('+NAME+r') and ('+NAME+r') (?:both )?(live|work|like|prefer|help|trust|follow|are) (.+)$'
EACH=r'^('+NAME+r') and ('+NAME+r') (live in|work as|like|prefer|help|trust|follow|are) (?:a )?('+NAME+r') and (?:a )?('+NAME+r'),? respectively[.!]?$'
SINGULAR={'live':'lives','live in':'lives in','work':'works','work as':'works as a','like':'likes','prefer':'prefers',
          'follow':'follows','help':'helps','trust':'trusts','are':'is'}
FIX={normalize(v):(i//4,v) for i,v in enumerate(FIXED)}
MARK=['likes','lives in','works as a','trusts','helps','follows']
TOKEN=NAME+r"|[,;—–]"
PREFACE=r'^(?:in|at|on|for|from|according to|when|as|with|after|by|during|of|about|among)\b[^,]{1,70},\s*'
REMOTE=r'\b(?:strike|withdraw|drop|ignore|retract|disregard|forget|scratch)\s+(?:my |the )?(?:earlier |last |previous )?(?:answer|note|information|claim|report|statement|comment|what i told you|what i said|bit)\s+(?:about|on|regarding|for)\s+(.+)$'
SAID=r"\b(?:ignore|retract|drop|strike|withdraw)\s+my\s+(colour|color|job|address|city)\s+(?:report|claim|answer)\s+(?:for|about)\s+("+NAME+r")"
MENTION=r"^(?:(?:try|meet) ("+NAME+r") (?:for|at|on) .+|(?:give|pass|show) [^,.!?]{1,45} to ("+NAME+r")[.!]?)$"

def simplify(t):
    for pat,rep in GLOSS:t=re.sub(pat,rep,t,flags=re.I)
    return t.strip()

def wordmap(s):
    types=[];words=[];kinds={}
    tokens=re.findall(TOKEN,s)
    for i,w in enumerate(tokens):
        low=normalize(w)
        if low in FIX:
            field,w=FIX[low]
            kind='clj'[field]
            kinds[len(types)]=field
        elif low in ACTIONS:
            kind,field=ACTIONS[low];kinds[len(types)]=field
        elif low in LEXICON:kind=LEXICON[low]
        elif w in ',;—–':kind=','
        elif w[0].isupper() and ok(w) and low not in STOP and low not in IDS and not re.match(REFUSE,low):
            kind='n'
        else:continue
        if kind in ('and','pref',',') and types and types[-1]==kind:continue
        types.append(kind);words.append(w)
    return types,words,kinds

def grounded(types,i):
    before=types[:i]
    start=next((j+1 for j in range(i-1,-1,-1) if types[j] in PIVOTS),0)
    local=types[start:i]
    end=next((j for j in range(i+1,len(types)) if types[j] in ('and',',','while','but','who','where') or types[j] in PIVOTS),len(types))
    if 'old' in types[i+1:end]:return False
    if 'but' in local or 'and' in local or 'while' in local:
        local=local[max(j for j,t in enumerate(local) if t in ('and','but','while'))+1:]
    if any(x in local for x in ('doubt','old','no')):return False
    if types[i]=='p' and 'by' not in types[i+1:end]:return False
    if types[i]=='c':
        return 'like' in local or 'pref' in local or 'pref' in types[i+1:i+6]
    if types[i]=='l':
        return 'live' in local or 'home' in local or 'home' in types[i+1:i+3] or local[-2:]==['is','in']
    if types[i]=='j':
        return 'work' in local or 'is' in local or before[-1:] in (['a'],['the']) or types[i+1:i+2] in (['is'],['n'])
    return True

def projection(net,body,mode='learned',speaker='',topic=''):
    """Return zero or more atomic statements, or None to use the prior parser."""
    if '?' in body or len(body)>600:return
    m=re.search(REMOTE,body,re.I)
    if m and not re.search(r'\b(?:that|saying)\b',m[1],re.I):
        return [('I retract my claim about '+m[1],'Withdrawal',None)]
    m=re.search(SAID,body,re.I)
    if m:return [("I retract my claim about "+m[2]+"'s "+m[1]+'.','Withdrawal',None)]
    if re.search(PROTECTED,body,re.I) or re.match(START,body,re.I):return
    m=re.match(EACH,body,re.I)
    if m and all(ok(v) and v[0].isupper() for v in (m[1],m[2])):
        v=SINGULAR[normalize(m[3])]
        if v=='is' and all(normalize(m[j]) in FIX and FIX[normalize(m[j])][0]==2 for j in (4,5)):v='is a'
        return [(m[i]+' '+v+' '+m[i+3]+'.','Paired list',None) for i in (1,2)]
    m=re.match(PAIR,body,re.I)
    if m and all(ok(v) and v[0].isupper() for v in (m[1],m[2])) and not re.search(r'\b(?:and|who|but|while|respectively)\b',m[4],re.I):
        return [(m[i]+' '+SINGULAR[normalize(m[3])]+' '+m[4],'Shared predicate',None) for i in (1,2)]
    s=simplify(body)
    if re.match(r'^(?:he|she|they|i)\b',s,re.I) and len(wordmap(s)[2])<2:return
    if speaker:s=re.sub(r'\bI (?=(?:help|trust|follow|am|live|work|like|prefer)\b)',lambda _:speaker+' ',s,flags=re.I)
    if topic:s=re.sub(r'^(?:he|she|they)\b',lambda _:topic,s,flags=re.I)
    prefix=re.match(PREFACE,s,re.I)
    if prefix and not wordmap(prefix[0])[2]:s=s[prefix.end():]
    types,words,events=wordmap(s)
    if 'n' not in types or not events or len(types)>L:return
    if len(events)>=2 and not topic and types[0]=='pron':return [(None,'Unclear antecedent',None)]
    if 'doubt' in types and types.index('doubt')<min(events) and 'but' not in types:return [(None,'Unconfirmed',None)]
    # Keep ordinary single reports on the established path. Invoke the pointer
    # for combined reports and single reports with intervening material.
    if len(events)<2:
        if len(types)<5 and not re.search(r'\b(?:put|whom|when|where|orders|on|formerly|according|every|weekend|says|turns out|work as)\b',body,re.I):return
        if any(t in types for t in ('no','old','doubt','visit')) or old.has('repair',body):return
        if len(types)>1 and types[0] in ('c','j','l') and 'who' not in types:return
    if any(t in types for t in ('no','old','doubt')) and 'but' not in types and 'while' not in types and 'and' not in types:return
    if any(v in s.lower() for v in ['follows the advice','follows advice','trusts nobody','follows orders']):return
    result=[]
    for (i,r),((a,pa),(b,pb)) in zip(events.items(),net.predict(types,list(events),mode)):
        if a==L or pa<.55 or not grounded(types,i):continue
        if r>=3 and (b==L or b==a or pb<.55):continue
        value=words[b] if r>=3 else words[i]
        subject=words[a]
        label='Linked fact' if len(events)>1 else 'Context'
        if r>=3 and a>b:label='Reversed roles'
        if len(events)>1 and i and types[i-1]=='who':label='Relative clause'
        if len(events)>1 and 'where' in types[:i]:label='Place clause'
        result.append((subject+' '+MARK[r]+' '+value+'.',label,round(min(pa,pb) if r>=3 else pa,6)))
    if result:return result
    if len(events)>=2:return [(None,'No clear report',None)]

def units(net,text,mode='learned',topic=lambda:''):
    src,body=old.speaker(old.clean(text))
    prefix=src+': ' if src else ''
    mention=''
    for sentence in pieces(body):
        s=sentence.strip()
        if not s:continue
        m=re.match(MENTION,s,re.I) or re.match(old.INTRO,old.revise(s),re.I)
        if mention and ok(mention):
            s=re.sub(old.POSSESSIVE,lambda _:mention+"'s",s,count=1,flags=re.I)
            s=re.sub(old.SUBJECT,lambda _:mention,s,count=1,flags=re.I)
        mention=next((m[i] for i in (1,2,4) if i<=len(m.groups()) and m[i]),'') if m else ''
        z=projection(net,s,mode,src,topic())
        if z:
            for word,label,prob in z:yield src,word,False,label,prob
        else:
            for source,t,implied in old.clauses(prefix+s):yield source,t,implied,'',None

def pieces(body):
    for part in re.split(old.RULE['break'],body):
        s=part.strip()
        if not s:continue
        m=re.match(chain.CUT,s,re.I) if len(s)<=600 else None
        if m and re.search(chain.SCOPE,m[1],re.I) and '?' not in s:
            actors=[word for token,word in zip(*wordmap(simplify(m[1]))[:2]) if token=='n']
            s=re.sub(r'^(?:for now|now|actually|in fact|in reality)[, ]+','',m[2],flags=re.I)
            if actors:s=re.sub(r'^(?:she|he|they)\b',lambda _:actors[0],s,flags=re.I)
        yield from chain.expand(s)
