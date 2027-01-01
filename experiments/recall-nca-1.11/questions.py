"""Recursive decomposition of outgoing, singular English questions. Pure syntax."""
import re
from previous.comparison import NAME
from previous.dialogue import REL
from previous.previous.ellipsis import old
WORDS={w:field for field,forms in zip(REL,[
  'like likes prefer prefers love loves colour color','live lives city home','work works job occupation',
  'trust trusts trusted','help helps helped assist assists assisted support supports supported','follow follows followed'])
  for w in forms.split()}
RELATIVE=r"(?:the (?:very )?(?:person|one|individual|friend|somebody|someone|contact)(?: (?:that|who|whom))?|whoever|whomever|whom|who|someone (?:who|that)) "
VERB=r'(trusts?|helps?|assists?|supports?|follows?)'
PASSIVE=r'(trusted|helped|assisted|supported|followed)'
NEST=[
  (r'^'+RELATIVE+r'(?:is |was )?'+PASSIVE+r' by (.+)$',2,1),
  (r'^'+RELATIVE+r'(.+?) (?:currently |now |also |still |usually )?'+VERB+r'$',1,2),
]
JOB=r'(?:job|occupation|profession|role|line of work)'
COLOR=r'(?:(?:favou?rite|preferred) )?(?:colou?r|shade)'
CITY=r'(?:home city|hometown|city|town|home|place of residence)'
OUTER=[
  (r'^(?:who|whom|which person|what person|who exactly) (?:does|do|did|would) (.+?) (?:currently |now |also |actually |usually )?'+VERB+r'$',1,2),
  (r'^(?:who|which person) (?:is|gets) '+PASSIVE+r' by (.+)$',2,1),
  (r'^(?:which |what )'+COLOR+r' (?:does|do) (.+?) (?:like|prefer|love)(?: most| best)?$',1,'likes'),
  (r'^(?:where|(?:in )?(?:which|what) (?:city|town|place)) (?:does|do) (.+?) (?:live|reside)(?: in| now)?$',1,'lives'),
  (r'^where (?:is|does) (.+?) (?:based|living|call home)$',1,'lives'),
  (r'^(?:what|which) '+JOB+r' does (.+?) (?:do|have|hold|work in|do for a living)$',1,'works'),
  (r'^what does (.+?) do(?: for work| for a living| as a job)?$',1,'works'),
  (r'^(?:what|which job|what job|what occupation) does (.+?) (?:currently |now )?(?:work as|do for work|do for a living|work at)$',1,'works'),
  (r'^(?:as what|in what role) does (.+?) work$',1,'works'),
  (r'^what (?:is|does) (.+?) (?:working as|do professionally)$',1,'works'),
  (r'^(?:what|which) city is (.+?) (?:based|living) in$',1,'lives'),
  (r'^(?:what|which) (?:city|town) does (.+?) call home$',1,'lives'),
]
for field,word in zip(REL,[COLOR,CITY,JOB]):
    OUTER+=[
      (r"^(?:what is|what's|which is|tell me) (?:the )?"+word+r" (?:of|for) (.+)$",1,field),
      (r"^(?:what is|what's|which is|tell me) (.+?)'s "+word+r"$",1,field),
    ]
PAT={
 'prefix':r"^(?:(?:please|so|and|then|now|hey|okay|right|by the way|quick question|just checking|remind me|tell me|can you tell me|could you tell me|do you know)[, :]+)+",
 'end':r'[.?!\s]+$',
 'name':r'^'+NAME+r'$',
 'arrow':r'\s*(?:->|→)\s*',
 'marker':r'\b(?:the (?:very )?(?:person|one|individual|friend|contact)|whoever|whomever|someone who|whose|that person)\b',
 'stem':r'\b(?:trusts?|follows?|helps?|assists?|supports?|trusted|followed|helped|assisted|supported|likes?|prefers?|live|lives|living|works?|colou?r|job|occupation|city|profession|home|based)\b',
 'cleft':r"^(?:who is|who's|(?:what is|what's) the name of|tell me who is) (.+)$",
 'unsafe':r"\b(?:not|never|neither|except|other than|doesn't|don't|without|maybe|if|didn't|might|wouldn't)\b",
 'badname':r'^(?:he|she|i|you|it|they|us|we|them|who|whom|someone|unknown|conflict|the|this|that|one|person|him|her)$',
}
LIMIT=6
PROBLEM='Use a single starting name and two to six outgoing fields. Only the last field can be a colour, city or job.'
RX={k:re.compile(v,re.I) for k,v in PAT.items()}
def valid(name):return RX['name'].fullmatch(name) and not RX['badname'].search(name) and len(name)<=32
def match(rules,s):
    for pattern,slot,verb in rules:
        m=re.fullmatch(pattern,s,re.I)
        if m:return m[slot].strip(),WORDS[m[verb].lower()] if isinstance(verb,int) else verb
def subject(s,depth):
    if depth>LIMIT:return
    if valid(s):return s,[]
    part=match(NEST,s)
    if part:
        head=subject(part[0],depth+1)
        if head:return head[0],head[1]+[part[1]]

def decompose(text):
    """None is ordinary 1.10 syntax. Refuse invalid paths instead of shortening them."""
    s=RX['end'].sub('',old.clean(text)).strip()
    arrow=RX['arrow'].search(s)
    if not arrow and not (RX['marker'].search(s) and len(RX['stem'].findall(s))>=2):return
    if len(s)>600 or RX['unsafe'].search(s):raise ValueError(PROBLEM)
    s=RX['prefix'].sub('',s)
    if arrow:
        name,*verbs=RX['arrow'].split(s)
        plan=[WORDS.get(v.lower()) for v in verbs]
    else:
        # The outer predicate is requested last. Peel each nested subject in turn.
        outer=match(OUTER,s)
        cleft=RX['cleft'].match(s)
        addr=subject(outer[0],1) if outer else subject(cleft[1],0) if cleft else None
        if not addr:raise ValueError(PROBLEM)
        name,plan=addr
        if outer:plan.append(outer[1])
    if not (valid(name) and 2<=len(plan)<=LIMIT and plan[-1] in REL and all(f in REL[3:] for f in plan[:-1])):
        raise ValueError(PROBLEM)
    return dict(start=name,fields=plan)
