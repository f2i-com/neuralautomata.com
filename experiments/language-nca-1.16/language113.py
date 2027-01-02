"""Train against one candidate address at a time, including plausible but irrelevant uncertainty."""
import random,re
from lnca.tokens import PERSON,FIELDS,GROUPS,VALUES
from train18 import TOKEN
from dialogue112 import REG,NAME,TOPICS,REL,MAYBE,DOUBTS,BELIEVE,FIRM,refer,layout,options,binding
from dialogue111 import FIELDSAY,OTHER
from routing.expand import generate

LABELS=['NONE','CHECK','UPDATE','TENTATIVE']
INTRO=options("Correction,|Actually,|Wait,|Sorry,|One correction.|I made a mistake.|I need to correct this.|For the record,|I got that wrong.|I checked again.|Update,|A correction for you.|I meant this.|Please correct the record.|Turns out,|I've double checked.|I have an update.|Let me fix that.|I was wrong earlier.|There's a change.|Scratch that.|It turns out|Just to clarify,|An update.|I need to fix what I said.|Replace the old detail.|I got it backwards.|Sorry about that,|Just checked my notes.")
HEDGE=options("Maybe|Perhaps|It's possible that|I think|I'm not sure but|I may be wrong, but|I'm uncertain whether|I might be mistaken, but|I believe|I have a feeling|I suspect|If I remember right,|I could be wrong,|I was told|It might be that|There is a chance that|I heard|If my memory is right,|I'm only guessing, but|I'm not certain if|As far as I remember,|I wonder if|I'm guessing|Someone thought|Apparently|Possibly|I can't confirm that")
TAIL=options("but I'm not sure|I think|maybe|perhaps|I could be wrong|possibly|that's just a guess|but I may be wrong|though I'm uncertain|as far as I know|but I can't be sure|if I remember correctly|or so I heard|I guess|probably|I haven't checked")
ELIDE=options("I meant N, not O|it was N rather than O|it should be N, not O|I said O but I meant N|I meant N instead of O|change O to N|please replace O with N|swap O for N|O should read N|not O, N|it's N, not O|O was wrong, it's N|N is correct, O is wrong|make that N, not O|I had O down but it's N|instead of O use N|O was a mistake. It should be N|scratch O and put N|replace O by N|O needs to be N|O is out of date. It is N now|I had it wrong. N, not O|it's actually N, rather than O|N was the right answer, not O|I got O wrong. The right one is N|O is incorrect, N is right|it changed from O to N|O is now N|read N for O|I meant N when I said O|it isn't O. It's N")
WRONG=options("where I parked|where we parked the car|where I left my keys|where P parked|where P works on Fridays|where P went yesterday|which street P lives on|P's street number|the house number|P's postcode|P's address number|the date of P's move|whether P visited V|when P went to V|if I can visit V|the weather in V|the way to V|where the train stops|the city council|the city bus|which town we met in|where I live|where we should stay|P's hours at work|the time P gets home|how P gets to work|P's salary|whether P is at work|the job interview|when I start work|the cost of the job|how the job went|which doctor I saw|my job|my work schedule|if P wants to hire a teacher|my favourite colour|the colour of my car|the colour of P's coat|what colour the door was|which C shirt P bought|whether P wore C|what colour we painted it|the colour of the sky|my new C shoes|what time P helped|why P trusts someone|when I can help|who helped me|whether P needs help|whether I can trust that bus|when they started following|who follows the news|the following day|my plans|lunch|P's birthday|who won|if the store is open|if it will rain|what time it is|the bus schedule|my phone|where I put that book|P's spelling|whether I called P|whether I closed the door|the meeting time|my appointment|the noise upstairs|how to fix this|when to leave|the ticket price|my keys|the date|my own memory of the trip|this afternoon|whether to call P|her middle name|if we should stay")
PHRASES={
 'city':'P lives in N|P lives in N|P now lives in N|P lives in N now|P actually lives in N|P resides in N|P calls N home|P moved to N|P is living in N|N is home to P|P is based in N|N is where P lives|P moved from O to N|P used to live in O but now lives in N|P lives in N rather than O|the city for P is N|P’s city is N|P lives in N, not O|P lives in N instead of O',
 'colour':"P likes N|P likes N|P likes N now|P likes N, not O|P prefers N|P's favourite colour is N|P's favorite color is N|P switched from O to N|N is the colour P likes|P likes N rather than O|P's colour is N|P actually likes N|P no longer likes O and now likes N|P prefers N to O|P likes N instead of O",
 'job':"P is A N|P works as A N|P works as A N|P works as A N, not B O|P's job is N|P is now A N|P became A N|P is A N by profession|P is employed as A N|P used to work as B O but now works as A N|P is A N instead of B O|P has a job as A N|P works as A N rather than B O|P is actually A N"}
for f in REL:
    PHRASES[f]='P F N|P F N|P now F N|P F N instead of O|P F N, not O|P F N rather than O|P really F N|N is D by P|N is the one P F|P no longer F O and now F N|the person P F is N|P actually F N|P F N now|it is N that P F|P F N these days|P F N, not O|it is N, not O, that P F'.replace('F',f).replace('D',f[:-1]+'ed')
PHRASES={f:options(s) for f,s in PHRASES.items()}

def fill(text,p,old,new):
    tokens={'P':NAME[p],'O':NAME.get(old,old),'N':NAME.get(new,new),'A':'an' if new=='artist' else 'a',
            'B':'an' if old=='artist' else 'a','V':'Sydney','C':'blue'}
    return re.sub(r'\b[PONABVC]\b',lambda m:tokens[m[0]],text)

def stream(seed):
    r=random.Random(113001+seed)
    pending=binding(seed+611)
    chatter=generate(seed+617)
    while True:
        style=r.choice(['plain','subject','subject','field','field','role','object'])
        ops=layout(r,style);a,b=r.sample([0,1],2)
        _,_,p,f,old=ops[a]
        new=r.choice([x for x in GROUPS[f] if x not in [p,old,ops[b][2],ops[b][4]]])
        mode=r.random()
        y=[0,0];targets=[[],[]];refs=[[],[]]
        if mode<.18:
            ops,words,status,cues,refs=next(pending)
            y=[int(k!=0) for k in status];targets=[[] for _ in ops]
        elif mode<.30:
            obj=fill(r.choice(WRONG+OTHER),p,old,new)
            text=r.choice([r.choice(MAYBE)+' '+obj,obj+' '+r.choice(DOUBTS)])
            words=TOKEN.findall(text+'.')
        elif mode<.36:
            while True:
                _,words,label,*_=next(chatter)
                if label[0] in (2,3):break
        elif mode<.54:
            desc=refer(r,ops,a,style)
            if style in ('subject','plain','role') and r.random()<.58:
                desc=re.sub(r'\b(?:they|she|he)\b',NAME[p],r.choice(FIELDSAY[f]))
                if f=='city':desc=r.choice(['where P lives','P’s city','the city','the city P lives in'])
                if f=='job':desc=r.choice(['what P does for work','P’s job','the job','the occupation'])
                if f=='colour':desc=r.choice(['what colour P likes','P’s colour','the colour','the colour P likes'])
                desc=fill(desc,p,old,new)
            y[a]=1
            words=TOKEN.findall(r.choice([r.choice(MAYBE)+' '+desc,desc+' '+r.choice(DOUBTS)])+'.')
            refs[a]=[i for i,w in enumerate(words) if w in TOKEN.findall(desc)]
        else:
            alt=r.random()
            short=alt<.25
            tentative=alt>=.25 and alt<.56
            reverse=alt>=.90
            possible=[q for q in PHRASES[f] if ' O' not in q]
            phrase=r.choice(ELIDE if short else possible if tentative else PHRASES[f])
            if reverse:
                phrase=phrase.replace('O','X').replace('N','O').replace('X','N')
            if tentative:
                if r.random()<.46:phrase=r.choice(HEDGE)+' '+phrase
                elif r.random()<.45:phrase+=', '+r.choice(TAIL)
                else:
                    verb={'city':'live in N','job':'be A N','colour':'like N'}.get(f,f[:-1]+' N')
                    phrase='P '+r.choice(['might ','may ','could ','might actually ','might now ','may well '])+verb
            if r.random()<(.9 if short else .65):phrase=r.choice(INTRO)+' '+phrase
            words=TOKEN.findall(fill(phrase,p,old,new)+r.choice(['.','.','!','']))
            if not reverse:
                y[a]=3 if tentative else 2
                targets[a]=[i for i,w in enumerate(words) if w==NAME.get(new,new)]
                refs[a]=[i for i,w in enumerate(words) if w in (NAME[p],NAME.get(old,old))]
        if len(words)>48 or len(' '.join(words))>180:continue
        yield ops,words,y,targets,refs
