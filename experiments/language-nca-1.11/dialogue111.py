"""Synthetic later turns with a labelled referent and qualifying words for each pending fact."""
import random
from lnca.tokens import FIELDS,GROUPS,PERSON
from lnca.planner import EDGES
from train18 import TOKEN

def options(s):return s.split('|')
REG=dict(zip('Ada Bea Cara Drew Eli Freya Gus Hale Ivy Jules Kir Lou'.split(),PERSON))
LABEL=['CLEAR','DOUBT','AMBIGUOUS','BLOCK']
ORD=options('first|second|third|fourth|fifth|sixth')
FIELDSAY={
 'city':'city|city|place of residence|residence|home|home city|location|address|town|where they live|where they live now|whereabouts|where she lives|where he lives|place they live|living situation|move|housing|home town|hometown',
 'job':'job|job|occupation|profession|role|work|employment|career|line of work|what they do|what they do for work|what he does|what she does|what they do for a living|position at work|job title|work situation|workplace',
 'colour':'colour|colour|color|colour preference|favorite color|favourite colour|colour choice|what they like|shade|preference|favourite|what colour they like|choice of colour|preferred color|colour they like',
 'trusts':'trust|trust|trusts|trusting|trusted|who they trust|who she trusts|who he trusts|who is trusted|trust relationship|trust detail|placing trust|reliance|who they rely on|who they confide in',
 'helps':'help|help|helping|helps|helped|support|who they help|who she helps|who he helps|who gets help|assistance|lending a hand|who they assist|who they support|helping out|help relationship',
 'follows':'following|following|follow|follows|followed|who they follow|who he follows|who she follows|who is followed|follower|follow relationship|who they are following|following relationship|who they keep up with'}
FIELDSAY={f:options(s) for f,s in FIELDSAY.items()}
NOUN=options('claim|statement|detail|fact|one|part|point|bit|report|thing|update|piece of information|item|message|remark|comment')
STRONG=options('is right|is correct|is true|is certain|is confirmed|checks out|is solid|stands|is fine|is accurate|is definite|is reliable|was correct|is for sure|is settled|is clear|is a fact|is spot on|is beyond doubt|is safe to record|is verified|is something I know|looks good|is sound|was verified|is the one I am sure about|I can confirm|is certain to me')
WEAK=options("is uncertain|is unclear|might be wrong|could be wrong|may be off|might be off|is a guess|is a rumour|is shaky|is questionable|is in doubt|is a maybe|is tentative|is unconfirmed|is doubtful|isn't certain|isn't confirmed|isn't clear|needs checking|still needs checking|needs confirmation|is up in the air|might be inaccurate|was a guess|was only a guess|is a bit fuzzy|escapes me|could be mistaken|is the one I doubt|is the part I'm unsure of|I can't confirm|I am less sure of|I may have got wrong|I could be wrong about|I'm not sure of|I am not certain of|I can't vouch for|might not be true|is hazy|is a little uncertain|may need checking|might have been a mistake|is hard to verify|is unverified|is less certain|is only hearsay|is just speculation|is the uncertain one")
STRONGPRE=options("I'm sure about|I'm certain of|I am confident about|I am sure of|I'm confident in|I can confirm|I'm positive about|I do know|I know|I verified|I checked|I stand by|I can vouch for|I was right about|I'm happy with|I have no doubt about|I have no doubts about|I can verify|I have confirmed|you can rely on|I double checked|there is no doubt about|I'm convinced about|I am certain about|I have proof of")
WEAKPRE=options("I'm not sure about|I am unsure about|I am not certain of|I'm unsure of|I'm uncertain about|I'm not confident about|I'm less sure about|I'm less confident in|I don't know about|I might be wrong about|I could be mistaken about|I'm having doubts about|I'm starting to doubt|I have my doubts about|I doubt|I'm questioning|I can't confirm|I cannot verify|I wouldn't rely on|I wouldn't count on|I'm guessing about|I guessed about|I was guessing about|I was hazy on|I can't remember|I am fuzzy on|I might have mixed up|I may have got this wrong about|I can't vouch for|I need to check|I need to double check|please check|we should verify|hold off on|I am not so certain about|maybe I misremembered|I'm on the fence about|I'm not too sure of|I may be wrong on|I only heard a rumour about|I am having second thoughts about|there's some doubt about|I don't trust my memory of|I can't be certain about|I have yet to confirm|take care with|I might have made a mistake with|I can't recall|I am doubtful about|I could be off about|I'm not convinced about|I am hazy about|I am wondering about")
NEG=options("is false|is definitely wrong|was incorrect|isn't true|is wrong|is incorrect|was a mistake|is untrue|was made up|is no longer true|is a lie")
NEGPRE=options("I take back|disregard|please ignore|I withdraw|I retract|I was wrong about|I made up|forget|please discard")
OTHER=options("the street|the time|the day|the spelling|my appointment|the date|the weather|the reason|the bus|the address number|the cost|the meeting|the details of lunch|the age|the weekend|the schedule|the phone number|the train|the restaurant|the order date|the year|the surname|the price|the timing|their birthday|the building number|the start date|the day of the week")
def ref(r,ops,j,style):
    _,_,p,f,v=ops[j]
    name={i:n for n,i in REG.items()}
    if style=='pos':
        a=[ORD[j]]*3
        if j==0:a+=['earliest','initial']+(['earlier','former'] if len(ops)==2 else [])
        if j==len(ops)-1:a+=['last','final','latest','most recent']+(['later','latter'] if len(ops)==2 else [])
        k=r.choice(a)
        return 'the '+k+r.choice(['','',' '+r.choice(NOUN),' '+r.choice(NOUN),' thing I said',' one I mentioned'])
    if style=='field':
        word=r.choice(FIELDSAY[f])
        return r.choice(['the '+word,'the '+word+' '+r.choice(NOUN),'what I said about '+word,'the part about '+word,word])
    word=name[p] if style=='person' else name.get(v,v)
    return r.choice([word,word,word+"'s "+r.choice(NOUN),'what I said about '+word,'the '+word+' '+r.choice(NOUN),'the '+r.choice(NOUN)+' about '+word,'the one about '+word,'the bit involving '+word,'my comment on '+word])

def utterance(r,ops,force=None):
    n=len(ops)
    mode=force or r.choices(['single','contrast','all','ambiguous','other','bothdoubt','negative'],[29,33,11,8,8,6,5])[0]
    style=r.choice(['pos','field','field','person','value'])
    i,j=r.sample(range(n),2)
    labels=[0]*n
    words=[];cues=[[] for _ in ops];refs=[[] for _ in ops]
    def add(txt,links=None,indices=()):
        txt=txt.replace("'",r.choice(["'","'","’","'"]))
        for w in TOKEN.findall(txt):
            if links is not None and w.isalnum():
                for k in indices:links[k].append(len(words))
            words.append(w)
    def say(targets,desc,status):
        for k in targets:labels[k]=status
        if r.random()<.54:
            add(r.choice([STRONGPRE,WEAKPRE,WEAKPRE,NEGPRE][status]),cues,targets)
            add(desc,refs,targets)
        else:
            add(desc,refs,targets)
            if r.random()<.16:add(r.choice(['actually','really','still','though',', well ,']))
            add(r.choice([STRONG,WEAK,WEAK,NEG][status]),cues,targets)
    if r.random()<.58:add(r.choice(['Oh,','On second thought,','Wait,','Actually,','By the way,','A quick follow-up.','Just coming back to this,','About what I said earlier,','One more thing,','Looking back,','Come to think of it,','Hang on,','Sorry,','I just remembered something.','Thinking it over,','To clarify,','I checked again.','Now that I think about it,','Before we move on,','Sorry to interrupt,']))
    if mode in ['all','ambiguous']:
        collective=['all the facts','all of them','everything I said','all those claims','all the details','everything','each claim','the whole thing','all of that']
        if n==2:collective+=['both','both of them','both of those','both statements','both facts','both claims','the two reports','both parts','both things I said','either of those']
        unclear=['one of them','one of those','one fact','one of those facts','one detail','one of the claims','one of those things','something I said','that','that bit','one statement','one part','something','it','one of my earlier points']
        say(range(n),r.choice(collective if mode=='all' else unclear),r.choice([1,1,1,0]) if mode=='all' else 2)
    elif mode=='other':
        say([],r.choice(OTHER),1)
    else:
        first=1 if mode in ['contrast','bothdoubt'] else 3 if mode=='negative' else r.choice([1,1,1,0])
        clauses=[([i],ref(r,ops,i,style),first)]
        if mode in ['contrast','bothdoubt'] or mode=='negative' and r.random()<.5:
            clauses.append(([j],ref(r,ops,j,style),int(mode=='bothdoubt')))
        elif mode=='single' and r.random()<.15:clauses.append(([],r.choice(OTHER),1))
        r.shuffle(clauses)
        for k,c in enumerate(clauses):
            if k:add(r.choice([', but ','. ',' and ', ', whereas ', ', yet ', '; ',' though ', ' — ', ', while ', ', ', ' but ', '. As for the rest, ']))
            say(*c)
    add(r.choice(['.','.','!','','. Sorry.',' though.',' after all.']))
    return words,labels,cues,refs

def sample(r,n):
    ids=r.sample(PERSON,n*2)
    fields=r.sample(FIELDS,n)
    return [['WRITE','S0',ids[i],f,ids[i+n] if f in EDGES else r.choice(GROUPS[f])] for i,f in enumerate(fields)]

def stream(seed):
    r=random.Random(111024+seed)
    while True:
        ops=sample(r,2 if r.random()<.78 else 3)
        words,labels,cues,refs=utterance(r,ops)
        if len(words)<=48 and len(' '.join(words))<=180:
            yield ops,words,labels,cues,refs
