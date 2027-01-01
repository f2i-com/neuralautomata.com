"""Synthetic grammar for 1.6. No evaluation transcript is imported."""
import random
import re
from .frozen.language import WORDS, QUERY, FIELD, VAL, REL, normalize
from pathlib import Path

ROOT=Path(__file__).resolve().parent
ACTS=['report','withdraw','aside','ask','repair']
LENGTH=32
CLAIMS=[
 ['P like V','P likes the colour V','P always picks V','P has a preference for V','P is fond of V','P is into V',
  'P prefers the color V','P goes for V','P chooses V','P top choice is V','P favorite shade is V','for P it is V','V is the colour P likes','P loves the color V'],
 ['P live in V','P is in V','P stays in V','P has settled in V','P moved over to V','P relocated to V','P lives down in V',
  'P has moved to V','P settled in V','P is a resident of V','P lives out in V','P has a place in V','P home town is V',
  'P is based out of V','V is home for P','P moved back to V','P is at home in V'],
 ['P work as a V','P am a V','P is working as a V','P works as the V','P was hired as a V','P is now a V',
  'P has become a V','P makes a living as a V','P is the V','P earns money as a V','P is a V by trade','P profession is V','P took a job as a V'],
 ['P trust V','P counts on V','P can count on V','P can rely on V','P has confidence in V','P puts faith in V','P puts their trust in V',
  'P confides in V','P depends upon V','P placed trust in V','P is trusting V','P trusts in V','V is trusted by P'],
 ['P help V','P is helping V','P lends V a hand','P is supporting V','P helps out V','P helps V out','P assists with V',
  'P looks after V','P aids V','P gives support to V','V is helped by P'],
 ['P follow V','P follows along with V','P still follows V','P has started following V','P started following V',
  'P is subscribed to V','P subscribes to V','P follows V on social media','P began following V','V is followed by P']]
QUESTIONS=[
 ['which color does P prefer','what is P top colour','what colour is P into','what is P favourite shade','what shade does P like',
  'what color is P favorite','which colour does P like most','what colour for P','what is P colour preference','what color would P pick'],
 ['where is P home','what city is P in','which city is home to P','where has P moved','where is P located','where does P stay',
  'what city does P call home','where is P residing','what is P home town','what is P location','where can I find P','where did P settle'],
 ['what does P do for a job','what kind of work does P do','what work does P do','what is P profession','what is P trade','what does P work as',
  'what job is P doing','how does P make a living','what job has P got','what is P role','how does P earn a living'],
 ['who can P count on','who does P have faith in','who is trusted by P','who can P rely on','who does P depend on','who is P trusting',
  'who has P put their trust in','who does P confide in'],
 ['who is helped by P','who gets support from P','who does P assist','who is P giving a hand to','who does P help out','who is P looking after'],
 ['who is followed by P','who is P subscribed to','who does P follow on social media','who does P keep up with','who has P started following']]
MORE_FIELDS=[
 ['P colour','P color','P favorite shade','which colour P likes','P preference'],
 ['P city','P home town','P address','P move','P residence'],
 ['P work','P employment','P profession','P role'],
 ['P trust','who P relies on','P trusts'],['who P is helping','P helps'],['who P is following','P follows']]
CORRECTIONS=['make that V','actually V','sorry V','V instead','correction V','I meant V','sorry I meant V',
 'no I mean V','I got that wrong it is V','wait it should be V','no V','it is V','that should be V','let me correct that V',
 'scratch that V','change that to V','I should have said V','rather V','no wait V','my mistake V','V is right','I was wrong it is V',
 'make that V for P','for P make it V','I meant V for P','switch P to V','P should be V','P actually V']
REMOVAL=['I retract my claim about X','I withdraw my report about X','forget what I said about X',
 'I take back what I said about X','please disregard my comment about X','I retract that statement about X',
 'I was wrong about X','ignore my report on X','I withdraw what I said about X','please forget my claim about X',
 'I am taking back my claim about X','I was mistaken about X','I retract the report about X','I no longer stand by X',
 'disregard what I said about X','scratch my claim about X','I got X wrong','I cannot confirm X']
BACK=['I take it back','take that back','I take that back','scratch that','ignore that','withdraw that','I retract that','I withdraw that',
 'never mind','forget my last statement','forget what I just said','I was wrong','cancel my last report','I retract my last claim',
 'please ignore what I said','I take back my last report','I withdraw my last statement','I withdraw it','I was mistaken']
HEAD=['','','','','actually','sorry','turns out','correction','just to clarify','so','to be clear','as it happens',
      'by the way','as of today','well','for the record','right now','update','as far as I know','I can confirm that','just so you know',
      'wait','let me correct that','I got it wrong','no actually','now','these days','to correct myself','as of now','my mistake']
ASKHEAD=['','','','','tell me','can you tell me','please tell me','could you remind me','do you know',
 'remind me','hey','so','I want to know','I was wondering','can you remember','any idea','please remind me','quick question']
TAIL=['','','','','now','instead','these days','at the moment','right now','today','as of now','by the way','again','currently',
      'in case you were wondering','apparently','nowadays','at present','for now','though','lately','in fact','anymore','really','most']
TENTATIVE=['maybe X','perhaps X','what if X','I wonder if X','it is a rumour that X','I doubt X','X just kidding','I am joking X',
 'I think X','is it true that X','I am not sure if X','apparently someone thinks X','I am guessing X','I wish X','if X',
 'I heard a rumour that X','I guess X','pretend X','I cannot confirm that X','not sure X','might be that X','what about X',
 'someone joked that X','it is only a guess that X','I could be wrong but X','I wonder whether X','suppose X','do you think X']
NOISE=['hello','okay then','thanks','nice to meet you','let us move on','good morning','great','anyway','how are you','what a day','it is raining']
FILL=['really','finally','already','now','often','still','just','actually','recently','certainly','also','normally','currently','typically','always','only']
SPECIAL=['<pad>','<name>','<ref>','<self>','<color>','<city>','<job>','<other>']
RESERVED=['whose','she','he','they','his','her','him','their','them','theirs','our','ours','you','your','we','it','myself',
 'anyone','everything','someone','nobody','anything','everybody','anybody','what','whom','us','i','my','mine','you','the',
 'a','an','did','has','have','at','am','is','do','does','of','and','or','to','yes','no','not','was','were','but','rather','than',
 'sorry','instead','that','as','in','about','for','like','live','work','works','working','move','moved','move','such','past',
 'favorite','favourite','colour','occupation','location','said','can','where','what','who','tell','trust','help','follow',
 'if','when','would','might','could','should','before','ago','used','last','whether','possibly','guess','maybe','probably',
 'yesterday','once','willfully','then','from','went','too','over','town','job','online','one','day','me','up','whereabouts','please']
def terms(s):
    return re.findall(r"[A-Za-z]+",s.replace('’s','').replace("'s",''))
vocab=set(RESERVED)
for group in WORDS+CLAIMS+QUERY+QUESTIONS+FIELD+MORE_FIELDS+[CORRECTIONS,REMOVAL,BACK,HEAD,ASKHEAD,TAIL,TENTATIVE,NOISE,FILL]:
    for line in group:vocab.update(t.lower() for t in terms(line) if t not in ('P','V','X','D'))
VOC=SPECIAL+sorted(vocab)
IDS={w:i for i,w in enumerate(VOC)}


def instance(rng):
    r=rng.randrange(6)
    a=rng.choices(range(5),[38,14,13,25,10])[0]
    pick=rng.choice
    if a==4:
        s=pick(CORRECTIONS)
        if r>2:r=6
    elif a==1:
        if rng.random()<.25:s=pick(BACK);r=6
        else:s=pick(REMOVAL).replace('X',pick(FIELD[r]+MORE_FIELDS[r]))
    elif a==3:
        s=pick(ASKHEAD)+' '+pick(QUERY[r]+QUESTIONS[r])
    else:
        s=pick(WORDS[r]+CLAIMS[r])
        if a==2:
            if rng.random()<.08:s=pick(NOISE);r=6
            else:s=pick(TENTATIVE).replace('X',s)
        else:
            s=pick(HEAD)+' '+s
            if rng.random()<.12:
                s+=pick([' not D',' instead of D',' rather than D'])
            elif rng.random()<.09:
                s=s.replace('V','D sorry V')
    if r!=6 and rng.random()<.65:s+=' '+pick(TAIL)
    seq=[];tags=[]
    ptype=pick([1,1,1,2,2,3])
    for token in terms(s):
        if token=='P':
            x=ptype;tag=1
        elif token in ('V','D'):
            x=r+4 if r<3 else 1
            tag=2 if token=='V' else 0
        else:
            x=IDS[token.lower()];tag=0
        if token=='P' and rng.random()<.09:
            seq.append(7);tags.append(0)
        seq.append(x);tags.append(tag)
        if token=='P' and rng.random()<.37:
            seq.append(pick([7,IDS[pick(FILL)]]));tags.append(0)
        elif token!='P' and rng.random()<.055:
            seq.append(7);tags.append(0)
    assert len(seq)<=LENGTH
    return seq,tags,a,r


def corpus(seed,n):
    rng=random.Random(seed)
    for _ in range(n):yield instance(rng)
