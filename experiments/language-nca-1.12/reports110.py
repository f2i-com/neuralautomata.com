"""Independent two-clause reports with labelled evidence, doubt and denial spans."""
import random,re
from lnca.tokens import GROUPS,FIELDS
from lnca.planner import EDGES
from language18 import pool
from language19 import DETAILS,ASIDES,BODIES,PAST
from train18 import TOKEN

POLICY=['REVIEW','ASK','HOLD']
NAMES=('Ada','Bea','Cara','Drew')
REG={s:'P'+str(i+2) for i,s in enumerate(NAMES)}
BASE={
'city':pool('P lives in V|P lives in V|P resides in V|P calls V home|V is home to P|P is based in V|P is a resident of V|V is where P lives'),
'job':pool('P works as A V|P works as A V|P is A V|P is employed as A V|P earns a living as A V|The V is P|The V’s name is P'),
'colour':pool("P likes V|P likes V|P prefers V|P's favourite colour is V|V is P's favourite colour|P likes V best|P favours V|P loves V"),
'helps':pool('P helps V|P helps V|V is helped by P|P helps V out|P assists V|P lends V a hand|P is helping V|V gets help from P'),
'trusts':pool('P trusts V|P trusts V|V is trusted by P|P has faith in V|P relies on V|V is the one P trusts|P puts trust in V|V has the trust of P'),
'follows':pool('P follows V|P follows V|V is followed by P|P trails V|P walks behind V|V is the one P follows|P follows the lead of V|P is following V')
}
BARE=dict(city='live in',job='work as A',colour='like',helps='help',trusts='trust',follows='follow')
SURE=pool('I know|I am sure|I am certain|I can confirm|I am positive|I am confident|I checked|I have confirmed|I know for sure|I remember|I verified|we know|it is certain|we agree|it is confirmed|it is clear|the record confirms|it is true|the evidence shows|we have verified|I have no doubt|we are certain|I can verify|we confirmed|I’m sure|I’m certain|I can vouch|I am convinced|it is a fact|we are sure')
MAYBE=pool("I think|I suspect|it seems|I gather|I've heard|I cannot confirm|I am unsure|I believe|I am not certain|I am uncertain|I am not sure|I guess|I am guessing|I wonder if|I wonder whether|I don't know whether|I am told|I am not convinced|my guess is|I doubt|it's possible|I hear|it is rumoured|I have a hunch|I'd guess|I would guess|I'm not sure|people say|they say|the rumour is|the gossip is|a stranger said|the story goes|a friend told me|I have heard|an anonymous source claims|I vaguely remember|I have a feeling|I seem to recall|it is unclear whether|there is a chance|I was told|it's possible|I assume|it looks like|it sounds like|it is possible|someone says|there's talk|there is a rumour|we suspect|we are unsure|we think|we don't know if|I’m unsure|we heard|someone told me|a source suggests")
DENY=pool("it's false that|it is not true that|I deny that|it's untrue that|it isn't true that|it isn't the case that|it's not the case that|it is false that|it is wrong to say that|it's not true that|it's a lie that|it is untrue that|I can rule out that|I know it is false that|we deny that|there is no truth to the claim that|it's incorrect that|it was a mistake to say|I was wrong to say that|I was mistaken when I said|I was wrong about the claim that")
TENTATIVE=pool("might|could|may|may well|might just|may possibly|could well|might well|would probably|might not|may not|would|could possibly|could conceivably|will probably")
NEGATIVE=pool("does not|doesn't|doesn’t|does not actually|did not|didn't|can no longer|does not even|does not really|does not in fact")
ADVERB=pool("perhaps|maybe|allegedly|supposedly|apparently|possibly|probably|reportedly|presumably|most likely|likely|potentially|quite possibly|almost certainly|seemingly")
HEDGE=pool("as far as I know|if I remember correctly|if memory serves|unless I'm mistaken|to the best of my knowledge|to the best of my recollection|if I recall correctly|if the rumour is true|from what I hear|or so I hear|so I'm told|if I'm not mistaken|but I could be wrong|but I can't confirm it|I think|I suspect|I suppose|I'm told|I believe|or so they say|by the sound of it|by all accounts|as I recall|it seems|maybe|apparently|I guess|though I am unsure|but I'm not sure|but I am not certain|but that's just a guess|but that is hearsay|according to a rumour|according to an unreliable source|according to an anonymous tip|at a guess|I hear|or so it seems|perhaps|probably|but this is unconfirmed|as I understand it|if I've got that right|but that's only a rumour|but that is speculation")
PRE=ADVERB+pool("as far as I know,|if I remember correctly,|I could be wrong, but|unless I am mistaken,|if memory serves,|according to an anonymous tip,|according to a rumour,|if the rumours are true,|word has it that|there's a chance that|at a guess,|from what I hear,|I might be wrong, but|if I'm not mistaken,|I can't be sure, but|according to gossip,|as I understand it,")
LAYER=pool("the first|the first part|the first one|the first fact|the first claim|the first statement|the former|the former claim|the first report|the earlier part|the first point|the first bit|the first detail|the first assertion|claim one|statement one")
LATER=pool("the second|the second part|the second one|the second fact|the second claim|the second statement|the latter|the latter claim|the second report|the last part|the last point|the second bit|the second detail|the final assertion|claim two|statement two")
WEAK=pool("is uncertain|is just a guess|is a rumour|is in doubt|is unconfirmed|is hearsay|might be wrong|could be wrong|is unclear|is only tentative|is speculation|isn't certain|is only a guess|needs checking|is doubtful|is not confirmed|remains uncertain|isn't verified")
EXPLICIT=pool("is confirmed|is certain|is definite|is true|has been verified|is a fact|is beyond doubt")
JOIN=pool(" and |, but |, and |. |. Meanwhile, |, while |, whereas |, though | but |. Also, |, yet |. However, |. As for the rest, | and |, and |. |, but |. |; |; however, |, although |. On the other hand, |, as well as the fact that ")
CLAIM=re.compile(r'\b[PVA]\b')

def fact(r,i,f,common=False):
    p=NAMES[i*2]
    v=NAMES[i*2+1] if f in EDGES else r.choice(GROUPS[f])
    def fill(s):
        return CLAIM.sub(lambda m:{'P':p,'V':v,'A':'an' if v=='artist' else 'a'}[m[0]],s)
    t=r.choice(BASE[f]) if common or r.random()<.77 else r.choice(BODIES[f] if r.random()>.17 else PAST[f])
    return fill(t),p,fill(BARE[f]+' V'),v

def decorate(r,body,kind,f):
    text,p,pred,v=body
    # Piece triples (words, claim membership, linked cue). Only targets use these annotations.
    def claim(x):return (x,True,False)
    def cue(x):return (x,False,True)
    def skip(x):return (x,False,False)
    def inner(s):
        return [claim(p), (s,True,True),claim(pred)]
    mode=r.random()
    if kind==0:
        if mode<.40:return [claim(text)]
        if mode<.63:return [skip(r.choice(SURE)+r.choice([' that',''])),claim(text)]
        if mode<.75:return [claim(text),skip(r.choice([', for sure',', for a fact',', definitely',', as I can confirm',', according to the official record',', without a doubt']))]
        side=r.choice(ASIDES).replace('#',r.choice(DETAILS))
        if mode<.9:return [skip(side+', but'),claim(text)]
        return [claim(text),skip(r.choice([', but ', ', though ', ', although '])+side)]
    if kind==2:
        if mode<.41:return inner(r.choice(NEGATIVE))
        if mode<.62:
            t='P is not A V' if f=='job' else ('P never '+f+' V' if f in EDGES else 'P never '+('lives in' if f=='city' else 'likes')+' V')
            return [claim(p),('is not' if f=='job' else 'never',True,True),claim(('an ' if v=='artist' else 'a ')+v if f=='job' else t.split('never ')[1].replace(' V',' '+v))]
        if mode<.82:return [cue(r.choice(DENY)),claim(text)]
        return [claim(text),cue(r.choice([', but that is false',', which is untrue',', which is false',', but that is not true',', but this is incorrect']))]
    if mode<.24:return inner(r.choice(TENTATIVE))
    if mode<.42:
        if ' is ' in text:
            a,b=text.split(' is ',1)
            return [claim(a),(r.choice(['may be','might be','could be','is probably','is perhaps','is reportedly','is possibly']),True,True),claim(b)]
        verb=f if f in EDGES else {'city':'lives in','colour':'likes','job':'works as '+('an' if v=='artist' else 'a')}[f]
        return [claim(p),(r.choice(ADVERB),True,True),claim(verb+' '+v)]
    if mode<.61:return [cue(r.choice(PRE)),claim(text)]
    if mode<.80:return [claim(text),cue(', '+r.choice(HEDGE))]
    prefix=r.choice(MAYBE)
    if not prefix.endswith(('if','whether')) and r.random()<.56:prefix+=' that'
    return [cue(prefix),claim(text)]

def reference(r,kind,who):
    if kind==1:
        return r.choice([who+' '+r.choice(WEAK),r.choice(['I am unsure about ','I am not certain of ','I doubt ',"I'm not sure about ",'I have doubts about ','I could be wrong about ','I am uncertain about ','we cannot confirm ','I can’t verify '])+who])
    if kind==2:return who+' '+r.choice(['is false','is not true','is untrue','is wrong','is incorrect'])
    return who+' '+r.choice(EXPLICIT)

DISTRACT={
    'city':pool("P visited V|P visits V|P works in V|P used to live in V|P travelled to V|P likes V|P grew up in V|P went to V|P is on the way to V|P is from V|P is visiting V|P left V|P was born in V|P is spending a week in V|P wants to move to V|P flew to V|P might visit V|P is going to V|P is on holiday in V"),
    'job':pool("P needs A V|P is looking for A V|P works with A V|P knows A V|P was talking to A V|P is studying to be A V|P wants to be A V|P saw A V|P hopes to become A V|P likes A V|P hired A V|P knows the V|P spoke to A V|P might hire A V"),
    'colour':pool("P wore V|P wears V|P bought a V shirt|P has a V jacket|P drives a V car|P owns a V bag|P painted the house V|P is wearing V|P has a V pen|P dislikes V|P hates V|P is dressed in V|P bought a V car|P picked up a V book|P might buy a V scarf"),
    'other':pool("P met V|P knows V|P greeted V|P called V|P spoke with V|P works for V|P talks to V|P likes V|P visited V|P was hired by V|P works with V|P is a friend of V|P misses V|P is older than V|P is related to V|P admires V|P sits near V|P meets V|P saw V|P watched V|P emailed V|P might see V|P is talking about V|P and V met")}

def stream(seed,n):
    r=random.Random(110267+seed)
    decoy=random.Random(seed+55478)
    for _ in range(n):
        size=1 if r.random()<.19 else 2
        fields=[r.choice(FIELDS) for i in range(size)]
        if size==2 and r.random()<.22:fields[1]=fields[0]
        kind=r.choices([0,1,2],[.47,.40,.13],k=size)
        mode=r.random()
        bodies=[fact(r,i,f,mode<.37) for i,f in enumerate(fields)]
        parts=[decorate(r,b,k,f) for b,k,f in zip(bodies,kind,fields)]
        extra=[]
        if size==2 and mode<.25:
            parts=[[(b[0],True,False)] for b in bodies]
            if mode<.055:
                kind=[r.choice([1,1,0,2])]*2
                subject=r.choice(['both','both facts','both claims','both statements','both parts','the two reports'])
                t=reference(r,kind[0],subject).replace(' is ',' are ')
                if r.random()<.4:t=r.choice(['I think that','I heard that','maybe','perhaps','it is possible that']) if kind[0]==1 else t
                extra=[(t,[0,1])]
            else:
                j=r.randrange(2)
                refs=[r.choice(LAYER),r.choice(LATER)]
                if mode<.18:
                    kind[1-j]=0
                    kind[j]=r.choice([1,1,1,2])
                for k in (j,1-j):
                    if k==j or mode>=.18:extra.append((reference(r,kind[k],refs[k]),[k]))
        unsupported=set()
        if not extra:
            for j,f in enumerate(fields):
                if decoy.random()<.092:
                    unsupported.add(j)
                    template=decoy.choice(DISTRACT['other' if f in EDGES else f])
                    _,p,_,v=bodies[j]
                    alt=CLAIM.sub(lambda m:{'P':p,'V':v,'A':'an' if v=='artist' else 'a'}[m[0]],template)
                    parts[j]=[(alt,True,False)]
                    kind[j]=2
        words=[]
        labels=[dict(status=k,field=FIELDS.index(f),claim=[],cue=[]) for f,k in zip(fields,kind)]
        def add(s,claims=(),cues=()):
            for w in TOKEN.findall(s):
                for j in claims:labels[j]['claim'].append(len(words))
                if w.isalnum():
                    for j in cues:labels[j]['cue'].append(len(words))
                words.append(w)
        if r.random()<.16:add(r.choice(['For the record,','Here is my update.','Actually,','Two things,','For my notes,','As far as the records go,','Update.','By the way,']))
        front=extra and r.random()<.12 and len(extra)==1
        if front:
            add(extra[0][0],(),extra[0][1] if kind[extra[0][1][0]] else ())
            add(r.choice([', ','. ',': ']))
        for i,part in enumerate(parts):
            if i:add(r.choice(JOIN) if not extra else r.choice([' and ','. ', ', and ', '; ']))
            for s,claim,cue in part:add(s.strip(),[i] if claim else (),[i] if cue else ())
        if not front:
            for e,(txt,targets) in enumerate(extra):
                add(r.choice(['. ',', but ','; ',' — ']) if e==0 else r.choice([', but ',' and ','. ']))
                add(txt,(),targets if kind[targets[0]] else ())
        add(r.choice(['.','.','.','','!']))
        if len(words)>80 or len(' '.join(words))>300:raise ValueError(words)
        for i,b in enumerate(bodies):
            if i in unsupported:
                labels[i].update(field=6,reverse=-1)
                continue
            labels[i]['reverse']=int(words.index(b[3])<words.index(b[1])) if fields[i] in EDGES else -1
        yield words,labels
