"""Shared language rules for ellipsis, explicit corrections and contrast clauses.
Each replacement expands into ordinary English. A newline starts another
subclause under the same speaker. No values or names are inserted from memory.
"""
import re
from .baseline.base.first_pass import NAME

N='('+NAME+')'
JOB=r'(baker|teacher|nurse|pilot)'
CITY=r'(Sydney|Hobart|Perth|Darwin)'
COLOUR=r'(red|green|blue|gold)'
PRED=r'(trust|help|follow|assist|support)'
OBJ=r'(?:likes?|loves?|prefers?|works? as|lives? in|is|helps?|trusts?|follows?)'
SCOPE=r'^.*?\b(?:if|might|perhaps|would|hypothetical|suspect|unsure|rumou?r|guess|whether|apparently|used to|jok(?:ed|es|ing)|may be|fictional)\b'
CUT=r'^(.+?),?\s+(?:but|though|although|however|whereas)\s+(.+)$'
# Report withdrawals get their own scope, even if the speaker goes on to
# confirm another field in the same sentence.
BACK=r'^((?:I )?(?:take back|retract|withdraw|disregard|ignore|strike|drop|forget) .+?),?\s+(?:but|while|and now|and instead|although)\s+(.+)$'
BACKPAIR=r'^((?:I )?(?:take back|retract|withdraw|disregard|ignore|strike|drop|forget) .+?) and (?:also )?about (.+)$'
RULES=[
 (r"^(?:well|actually|wait|right|no|sorry|correction|to clarify|for the record|hang on|my mistake|one correction|let me correct that),\s*",r''),
 (r"^I (?:got|had) [^,]*\bwrong, (?:as|so|because) ",r''),
 (r"\b(?:as it happens|I know(?: that)?|it turns out(?: that)?|in fact) ",r''),
 (r"\b(?:put|mark|list) "+N+r" (?:down )?(?:for|in) "+CITY+r"\b",r'\1 lives in \2'),
 (r"\b(?:put|mark|list) "+N+r" (?:down )?as (?:a )?"+JOB+r"\b",r'\1 works as a \2'),
 (r"^the "+JOB+" "+N+r" (helps|follows|trusts) is "+N+r'\b',r'\4 is a \1 and \2 \3 \4'),
 (r"^"+N+r" (?:and|&) "+N+r" (?:both |each )?"+PRED+r" (?:one another|each other)\b",r'\1 \3s \2 and \2 \3s \1'),
 (r"^"+N+" and "+N+r" (.+?) (?:, )?respectively,? and (?:they )?(?:both |each )?(.+)$",r'\1 and \2 \3 respectively.\n\1 and \2 \4'),
 (r"^"+N+" and "+N+r" (.+?), respectively,? and (?:they )?(?:both |each )?(.+)$",r'\1 and \2 \3 respectively.\n\1 and \2 \4'),
 (r"^"+N+r" (is a "+JOB+r"), as is "+N+r",? and (?:they )?(?:both |each )?(.+)$",r'\1 \2.\n\4 \2.\n\1 and \4 \5'),
 (r"^"+N+r' (.+?),? and '+N+r" (?:does|is) too[.!]?$",r'\1 \2.\n\3 \2.'),
 (r"^"+N+r" (.+?),? and so (?:does|is) "+N+r"(?:,? (?:though|but|while) (.+))?[.!]?$",r'\1 \2.\n\3 \2.\n\4'),
 (r"^"+N+r" (.+?) and "+N+r" (.+?),? and (?:they )?both (.+)$",r'\1 \2 and \3 \4.\n\1 and \3 \5'),
 (r'^'+N+r' and '+N+r' (?:both |each )?(.+?), (?:but|while|whereas|although) (.+)$',r'\1 and \2 \3.\n\4'),
 (r"^"+N+" and "+N+r" (?:both |each )?(?:work as|are) "+JOB+r"s([.!]?)$",r'\1 works as a \3 and \2 works as a \3\4'),
 (r'\b'+N+r' (?:likes|prefers) '+COLOUR+r', '+N+r' '+COLOUR+r' and '+N+r' '+COLOUR+r'\b',r'\1 likes \2, \3 likes \4 and \5 likes \6'),
 (r'\b'+N+r' (?:likes|prefers) '+COLOUR+r'(?:, | and | while | but )'+N+r' '+COLOUR+r'\b',r'\1 likes \2 and \3 likes \4'),
 (r'\b'+N+r' lives in '+CITY+r'(?:, | and | while | but )'+N+r' (?:(?:in|for) )?'+CITY+r'\b',r'\1 lives in \2 and \3 lives in \4'),
 (r'\b'+N+r' (?:works as|is) a '+JOB+r'(?:, | and | while | but )'+N+r' (?:as )?(?:a )?'+JOB+r'\b',r'\1 works as a \2 and \3 works as a \4'),
 (r'\b'+N+r' (?:works as|is) a '+JOB+r', as is '+N+r'\b',r'\1 works as a \2 and \3 works as a \2'),
]

def expand(text):
    if '?' in text or len(text)>600:return [text]
    m=re.match(BACK,text,re.I)
    if m:return expand(m[1])+expand(m[2])
    m=re.match(BACKPAIR,text,re.I)
    if m:return [m[1],'I retract my claim about '+m[2]]
    if re.search(r'\b(?:retract|withdraw|disregard|ignore|strike|drop|forget|take back)\b',text,re.I):return [text]
    if re.search(r'\b(?:if|might|would|possibly|could|never|either|not|perhaps|maybe|rumou?r|joking|think|thinks|wonder|or|suppose)\b',text,re.I):return [text]
    rows=[text]
    for p,r in RULES:
        rows=[part.strip() for s in rows for part in re.sub(p,r,s,flags=re.I,count=1).splitlines() if part.strip()]
    return rows
