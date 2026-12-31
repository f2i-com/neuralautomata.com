"""Synthetic English with anonymised slots. The generator never reads the evaluation set."""
from itertools import product
import random
import re

LINKS = ("friend", "mentor")
FIELDS = LINKS + ("city", "job", "preference")
# $ is the subject, % is the span supplied as a value and ^ is an optional source.
def tokenize(text):
    return re.sub(r"'s\b", " 's", text.lower().replace("’","'")).replace(","," ").split()

def options(s):
    return s.split("|")

DIRECT = {
    "city": "where does {} live|which city does {} live in|what city does {} live in|where is {} based|where is {} living|where does {} currently live|where does {} live now|what city is {} in|where does {} reside|where is {} living now|what city is {} based in|which city is {} living in|which town does {} live in|where is {} based now|where is {} currently living|in which city does {} live",
    "job": "what does {} do|what job does {} have|what does {} do for a living|what does {} do for work|what does {} work as|what work does {} do|what does {} do professionally|what does {} do as a job|which job does {} have|what occupation does {} have|what does {} do for a job|what kind of work does {} do",
    "preference": "what does {} like|what does {} like best|what does {} like most|what does {} enjoy|what does {} enjoy the most|what does {} like the most|what does {} love|what does {} prefer|what does {} love most|what does {} enjoy most|what does {} prefer most|what is {} fond of",
    **{r:"who is a "+r+" of {}|who is the "+r+" of {}|what is the name of a "+r+" of {}|what is the name of the "+r+" of {}|who does {} call a "+r+"|what is {}'s "+r+" called|what is {}'s "+r+"'s name|who is {}'s "+r+"|who is the person that is {}'s "+r for r in LINKS}
}
EMBED = {
    "city":"where {} lives|where {} is based|where {} is living|where {} lives now|which city {} lives in|what city {} lives in|where {} currently lives|where {} resides|what city {} is based in",
    "job":"what {} does|what {} does for work|what {} does for a living|what {} works as|what job {} has|what work {} does",
    "preference":"what {} likes|what {} enjoys|what {} prefers|what {} likes best|what {} likes most|what {} loves|what {} likes the most",
    **{r:"who {}'s "+r+" is|who is a "+r+" of {}|the name of {}'s "+r+"|who is {}'s "+r+"|what {}'s "+r+" is called|the name of the "+r+" of {}|who the "+r+" of {} is" for r in LINKS}
}
ALIASES = dict(city="city|home city|hometown|town|home town|location|place of residence",
               job="job|occupation|profession|career|work", preference="favourite thing|preference|favorite thing|top choice",
               friend="friend", mentor="mentor")
ASK = options("tell me|can you tell me|could you tell me|remind me|can you remind me|do you know|please tell me|i want to know|i would like to know|could you remind me|would you tell me|can you say|tell me again|could you please tell me")
START = options("||and|so|please|also|then|ok|now|by the way|hey|again")
BAD = options("is {} a mentor|is {} a friend|does {} like %|did {} move|what city does {} work in|where does {} work|which city does {} prefer|what city does {} prefer|where was {} born|is {} in the city|how old is {}|what is {}'s birthday|why does {} live there|is {} a %|who is {}'s sister|what does {} look like|where did {} live before|what did {} do|what is {}'s favourite city|what was {}'s job|does {} live in %|what is {}'s favourite job|how is {}|where does {} want to live|what does {} dislike|when did {} move|is {}'s friend a mentor|which place does {} want to visit|what is {}'s favourite food")
STATEMENTS = {
    "city":"$ lives in %|$ is based in %|$ is living in %|$'s city is %|$'s home is %|$'s town is %|% is $'s city|$'s location is %",
    "job":"$ works as a %|$ works as an %|$ is a %|$ is an %|$ works as %|$'s job is %|$'s occupation is %|$'s profession is %|$ is working as a %|$'s work is %|$'s career is %",
    "preference":"$ likes %|$ prefers %|$ loves %|$ enjoys %|$ adores %|$ is fond of %|$ is a fan of %|$'s preference is %|$ likes % best|$ likes % most|$'s favourite thing is %|$'s favorite thing is %|$'s top choice is %",
    **{r:"$'s "+r+" is %|% is $'s "+r for r in LINKS}
}
CORRECTIONS = options("actually|no|correction|in fact|i meant|i mean|i confirm|confirm|to correct that|now|these days|right now|i meant to say")
SOURCES = options("^ says|^ said|^ told me|^ claims|^ thinks|^ reported|^ reports|^ says that|^ believes|according to ^|^ tells me")
def generate(seed):
    rng = random.Random(seed)
    pick = rng.choice
    def entity(path,form):
        # English can put the links before the name, after it, or on both sides.
        n = len(path)
        split = n if form==0 else 0 if form==1 else rng.randrange(n+1)
        s = "$" + "".join("'s "+k for k in path[:split])
        for r in path[split:]:
            s = pick(["the ","the ","a ",""])+r+" of "+s
        return s
    rows = {}
    def add(text, out, family):
        prompt = tuple(tokenize(text))
        if len(prompt)>31: return
        if prompt in rows:
            assert rows[prompt][0]==out, (text,out,rows[prompt])
        rows[prompt]=(out,family)
    for n in range(6):
        for path in product(LINKS, repeat=n):
            for k in FIELDS:
                for i in range(240 if n<4 else 150):
                    s = entity(path,i%4 if i%4<3 else 0)
                    alias = pick(options(ALIASES[k]))
                    obj = pick([s+"'s "+alias, "the "+alias+" of "+s])
                    if i%5==0:
                        t = pick(["what is ","who is " if k in LINKS else "what is ",pick(ASK)+" ","how about ","what about ","and ",""])+obj
                    elif i%5 in [1,2]:
                        t = pick(options(DIRECT[k])).format(s)
                    else:
                        t = pick(ASK)+" "+pick(options(EMBED[k])).format(s)
                    if " of " in s and s+"'s " in t: continue
                    if rng.random()<.23: t=pick(START)+" "+t
                    if rng.random()<.13: t+=" "+pick(["please","again","now"])
                    add(t, ("read",*path,k) if n<5 else ("reject",), "read" if n<5 else "limit")
            for i in range(72):
                s=entity(path,i%3)
                add(pick(BAD).format(s), ("reject",),"negative")
            # Anchor common possessive forms at every depth.
            for k in FIELDS:
                for t in options(DIRECT[k])+["what is {}'s "+k, "who is {}'s "+k] + ["tell me "+s for s in options(EMBED[k])]:
                    add(t.format(entity(path,0)), ("read",*path,k) if n<5 else ("reject",), "read" if n<5 else "limit")
    for k, forms in STATEMENTS.items():
        for t in options(forms):
            for intro in ["","please remember","remember","remember that","please remember that",*SOURCES,*CORRECTIONS]:
                add(intro+" "+t, ("correct" if intro in CORRECTIONS else "write",k),"write")
            for intro in ["maybe","perhaps","i wonder if","is it true that","i heard that","what if","suppose","if","i think","i am not sure","i doubt"]:
                add(intro+" "+t, ("reject",), "negative")
    for t,k in [("$ has moved to %","city"),("$ moved to %","city"),("$ now lives in %","city"),("$ is now living in %","city"),("$ currently lives in %","city"),("$ now likes %","preference"),("$ now works as a %","job"),("$ is now a %","job")]+[("$'s "+k+" is now %",k) for k in FIELDS]:
        for intro in ["",*CORRECTIONS,*SOURCES]:
            add(intro+" "+t, ("write" if intro in SOURCES else "correct",k),"write")
    return rows
