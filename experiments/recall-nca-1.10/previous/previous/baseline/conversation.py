"""Ordered surface rewrites shared with JS. No facts are read here."""
import re
from .base.first_pass import NAME

# Each rule applies once per sentence. Capture groups are words from the input.
N='('+NAME+')'
REL=r'(trusts?|helps?|follows?|assists?|supports?)'
JOB=r'(baker|teacher|nurse|pilot)'
PLACE=r'(Perth|Sydney|Hobart|Darwin)'
RULES=[
    (r'^(?:hey|oh|well|now|right|actually|nope|ah|nah|yep|oops|look|so|okay|ok|fine|listen|by the way|hang on|hold on|wait a minute|wait a second|one more thing|you know what|tell you what|for what it.s worth|and|but)[ ,–—-]+(?!.+\?$)',r''),
    (r'^(?:as for |speaking of |about )?'+N+r',\s*(?:he|she|they)(?= |\'s )',r'\1'),
    (r"^"+N+r",\s*(?:for (?:his|her|their) part|in turn|incidentally|on the other hand|meanwhile|by contrast|as it turns out),",r'\1'),
    (r"^(?:with|for) [a-z ]{2,40},\s*(?=the (?:one|person)\b)",r''),
    (r"^(?:of the |from the |among the )[^,]+,\s*(?="+NAME+r" (?:is|works|lives|likes|helps|trusts|follows)\b)",r''),
    (r"'s\s+(?=(?:a|an|in|the|trusted|helped|followed|based|now)\b)",r' is '),
    (r"\b(the )?(?:colour|color)'s ",r'colour is '),
    (r"\b(red|green|blue|gold)'s ",r'\1 is '),
    (r'\s*,\s*(?:you.re right|right|in fact|though|actually|as it turns out|mind you)[.!]?$',r'.'),
    (r'^(?:scratch|drop|ignore|forget|disregard|take back|i (?:withdraw|retract|take back|cancel|recant|drop)) (?:what i said|my (?:whole |earlier |previous |last )?(?:bit|statement|claim|comment|report|note)|the bit|that bit) (?:about|regarding|on) (.+)$',r'I retract my claim about \1'),
    (r"^I retract my claim about "+N+r"'s (?:address|city|home|location|residence)\b",r'I retract my claim about where \1 lives'),
    (r"^I retract my claim about "+N+r"'s (?:occupation|job|profession|work)\b",r"I retract my claim about \1's job"),
    (r"^(?:as for )?"+N+r" and "+N+r",?\s+(?:they )?(?:live|are based|reside) in "+PLACE+r" and "+PLACE+r",?\s+respectively[.!]?$",r'\1 lives in \3 and \2 lives in \4.'),
    (r'\b'+N+r' is a '+JOB+' and '+N+' (?:a |an )?'+JOB+r'\b',r'\1 is a \2 and \3 is a \4'),
    (r'\b'+N+r' bakes for a living\b',r'\1 works as a baker'),
    (r'\b'+N+r' teaches for a living\b',r'\1 works as a teacher'),
    (r'^the '+JOB+' is '+N+r'[.!]?$',r'\2 is a \1.'),
    (r'\b'+REL+' '+N+r',\s*who '+REL+' '+N+r'\b',r'\1 \2 and \2 \3 \4'),
    (r'\b'+REL+' '+N+r',\s*(?:but|and|though|even though) it(?: is|\'s) '+N+r' (?:that )?(?:she|he|they) '+REL+r'\b',r'\1 \2 and \4 \3'),
    (r'\b'+N+r' (?:is the one|is who) '+N+' '+REL+r',\s*(?:but|and|though|even though) it(?: is|\'s) '+N+r' (?:that )?(?:she|he|they) '+REL+r'\b',r'\1 is the one \2 \3 and \2 \5 \4'),
    (r'\b'+N+r' is the one '+N+' '+REL+' and '+REL+r'[.!]?$',r'\1 is the one \2 \3 and \2 \4 \1.'),
    (r'\b'+N+r' (was (?:helping|following|trusting)|used to (?:help|follow|trust)) '+N+r',? but now '+REL+' '+N+r'\b',r'\1 now \4 \5'),
    (r'\b'+N+r' (calls?|makes?) '+PLACE+r' home,\s*'+N+r' (calls?|makes?) '+PLACE+r' home\b',r'\1 \2 \3 home and \4 \5 \6 home'),
]
# A nonassertive mention can introduce the subject of the next sentence only.
INTRO=r"^(?:I (?:just |finally |recently )?(?:heard from|ran into|met|saw|spoke (?:with|to)|talked to|bumped into) "+N+r"(?: (?:in|at|on) "+NAME+r")?(?: yesterday| today| last night)?|"+N+r" is in "+PLACE+r" (?:for the weekend|on holiday|for a visit|on vacation|for the day)|the (?:one|person) (?:with|wearing) [^,.?!]+ is "+N+r")[.!]?$"
SUBJECT=r'\b(?:he|she|they|him|them)\b'
POSSESSIVE=r'\b(?:his|her|their)\b(?= (?:favou?rite|job|occupation|address|home))'

def revise(body):
    for pattern,replace in RULES:body=re.sub(pattern,replace,body,count=1,flags=re.I)
    return body
