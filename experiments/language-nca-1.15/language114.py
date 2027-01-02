"""Train the direction of an edit independently from the speaker's ledger."""
import random,re
from language113 import (ELIDE,INTRO,HEDGE,TAIL,WRONG,OTHER,REG,NAME,TOKEN,REL,TOPICS,
                         MAYBE,DOUBTS,FIELDSAY,fill,layout,binding,refer,generate)
from lnca.tokens import GROUPS,PERSON

ROLE=['NONE','CHECK','CONFIRM','BLOCK']
EDIT=['NONE','UNCLEAR','CHANGE','TENTATIVE']

def options(s):return s.strip().split('|')

CHANGE=ELIDE+options("""N, not O|N not O|not O but N|from O to N|O to N|O → N|O -> N|O becomes N|N replaces O|N in place of O|N instead of O|N rather than O|N is right, not O|it is N and not O|N was correct. O was wrong|you want N, not O|N should be there, not O|N is what I intended when I put O|I misspoke. N, not O|my mistake, N instead of O|I wrote O in error. N is right|I put O. That should say N|O was a typo for N|O was my error. Make it N|O is wrong. N is correct|O isn't right, it's N|O was incorrect. Write N|O was the old one. Now N|O is no longer right. It's N|O was before. Now it's N|O is outdated, N is current|O no longer applies. Use N|not O anymore, N now|previously O, now N|formerly O, currently N|O out, N in|out with O, in with N|N in, O out|substitute N for O|put N where it says O|put N in place of O|cross out O and write N|forget O. Use N|scratch O. Make that N|drop O and add N|erase O and enter N|replace O with N|replace O with N|change O into N|change that from O to N|switch O to N|update O to N|swap out O for N|I mixed it up. It should be N not O|I meant N when I told you O|I said O in error, I meant N|it says O and should say N|where I wrote O I meant N|I was wrong to say O, N is right|N is what I meant by O|N is what I should have said instead of O|N was the one I meant. O was my mistake|I had O but it should have been N|when I said O I should have said N|I confused N with O. N was right""")
SOURCE=options("O is wrong|O was a mistake|forget O|ignore O|I was wrong about O|O was my first answer|I put O|I had O written down|I said O|it used to be O|I had O|I wrongly wrote O|it isn't O|it isn't O anymore|O was my error|O is false|I didn't mean O|I mistakenly said O|I crossed off O|I shouldn't have said O|O is out|I misread it as O|not O")
DEST=options("it's N|N was right|make it N|use N|the right answer is N|N is correct|N is the correct one|it should be N|put N|I meant N|I really meant N|now it's N|N is the new value|N is the right one|N is accurate|I can confirm N|N is the one|change it to N|N is up to date|N is what I intended|my answer is N|it must read N|record N|I should have said N|please enter N")
NONE=options("O likes N|O helps N|N follows O|N trusts O|O is trusted by N|O knows N|N met O|O visited N|O and N were there|N called O|O went to see N|I saw O and N|I went from O to N|I took a flight from O to N|O and N are friends|N lives in O|N is a O|O moved to N|I'm unsure about O and N|I spoke with N about O|I'm certain about O and N|O was talking to N|I wrote to O about N|I wonder if O trusts N|O works with N|I'm not sure who helps O or N|I don't know whether O follows N|I heard O helps N|I mentioned O before N|O or N came by")
AMB=options("O or N|it's either O or N|I can't tell O and N apart|could be O, could be N|O, N|I mixed up O and N|I meant O or N|I got N and O confused|maybe O or N|I don't know whether it's N or O|could it have been O or N|not sure if O or N|I can't decide between N and O")
LEADS=options("Just checked|Correction|Quick correction|Update|My mistake|Whoops|Wait|Actually|No|Oops|Hang on|Please|Small fix|Looking again|I checked the file|Let me fix that|I made a typo|Sorry|One change|I just verified it|My notes were wrong")
JOIN=[', ','. ',' — ','; ',' and ', ' but ', ', ','. ']

def direction(seed):
    rng=random.Random(114070+seed)
    pick=rng.choice
    while True:
        p=rng.random()
        label=0 if p<.17 else 1 if p<.26 else 3 if p<.41 else 2
        if label<2:text=pick(AMB if label else NONE)
        else:
            if rng.random()<.5:
                a,b=pick(SOURCE),pick(DEST)
                text=pick([a+pick(JOIN)+b,b+pick(JOIN)+a])
            else:text=pick(CHANGE)
            if label==3:text=pick([pick(HEDGE)+' '+text,text+', '+pick(TAIL)])
        if rng.random()<.52:text=pick(LEADS)+pick([', ',': ','. ',' — ',' '])+text
        if rng.random()<.19:
            text=re.sub(r'\b([ON])\b',lambda m:pick(['a ','an ','in ',''])+m[0],text)
        text=text.replace("'",pick(["'","'","’"]))+pick(['.','!','','.'])
        words=TOKEN.findall(text)
        if words.count('O')!=1 or words.count('N')!=1 or len(words)>48 or len(' '.join(words))>180:continue
        # Both values share one reserved embedding and neutral marker. The network
        # cannot see whether a token matches the saved event, or even its type.
        src,dst=words.index('O'),words.index('N')
        words[src]=words[dst]='Perth'
        yield [['WRITE','S0','P0','city','Hobart']],words,[label],[[dst] if label>=2 else []],[[src] if label>=2 else []]

UNCERTAIN=options("I might be wrong about|I'm unsure about|I can't remember|I mixed up|I am less certain about|I could have made a mistake about|I'm having doubts about|I don't recall|I may have got confused about|I could be mistaken about|I was guessing about|I can't confirm|I don't trust my memory of|Don't rely on what I said about|I need to double check|I might have confused|I was only guessing about|I'm beginning to question|I no longer remember|I seem to have forgotten|I can't be certain of|I'm not convinced about|I lost track of|I'm questioning|I may have got the wrong idea about|I'm a bit hazy on|I don't feel confident about")
EXTRA=options("where I parked|where I put the car|when P left|the city where the concert was|the city we visited|the city map|where P was born|the name of that city|P's next visit|what city the bus goes to|where that person works on Sundays|P's last job|the job opening|what colour the job form was|P's work hours|the colour of the book|the colour P wore|the colour of P's bike|who fixed my car|who helped me move|who trusts the report|who will be helping tomorrow|the trust fund|who P follows online|who will follow me|what follows next|when P joins us|my favourite film|what I ate|the time of the meeting")
def follow(seed):
    r=random.Random(114040+seed)
    prev=binding(seed+114)
    chat=generate(seed+1614)
    while True:
        p=r.random()
        if p<.48:
            ops,words,labels,cues,refs=next(prev)
            yield ops,words,[3 if v==3 else 1 if v else 2 if a or b else 0 for v,a,b in zip(labels,cues,refs)],cues,refs
            continue
        style=r.choice(['subject','subject','subject','field','plain','role','chain','object'])
        ops=layout(r,style)
        a=r.randrange(2)
        _,_,sub,f,old=ops[a]
        y=[0,0];refs=[[],[]];cues=[[],[]]
        if p<.58:
            while True:
                _,words,label,*_=next(chat)
                if label[0]!=1:break
        else:
            if p<.77:obj=fill(r.choice(WRONG+EXTRA+OTHER),sub,old,old)
            else:
                obj=refer(r,ops,a,style)
                if style in ('subject','plain','role') and r.random()<.65:
                    obj=re.sub(r'\b(?:they|she|he)\b',NAME[sub],r.choice(FIELDSAY[f]))
                    if r.random()<.4:obj=r.choice(['the ','what I said about the ',NAME[sub]+'’s '])+r.choice(TOPICS[f])
                y[a]=1
            s=r.choice([r.choice(UNCERTAIN)+' '+obj,r.choice(MAYBE)+' '+obj,obj+' '+r.choice(DOUBTS)])
            if r.random()<.37:s=r.choice(['Wait, ','Thinking back, ','About that, ','Actually, ','By the way, ','Sorry, ','Let me check. '])+s
            words=TOKEN.findall(s.replace("'",r.choice(["'","’"]))+r.choice(['.','!','','.']))
            if y[a]:
                refs[a]=[j for j,v in enumerate(words) if v in TOKEN.findall(obj) and v.isalnum()]
                cues[a]=[j for j,v in enumerate(words) if j not in refs[a] and v.isalnum()]
        if len(words)<=48 and len(' '.join(words))<=180:yield ops,words,y,cues,refs

def stream(kind,seed):return (direction if kind=='dir' else follow)(seed)
