"""Generate message roles and candidate-specific later references with overlapping facts."""
import random,re
from lnca.tokens import FIELDS,GROUPS,PERSON
from lnca.planner import EDGES
from train18 import TOKEN
from dialogue111 import (options, REG, NOUN, FIELDSAY, STRONGPRE, STRONG, WEAKPRE, WEAK,
                         NEG, NEGPRE, ORD, utterance, sample)

ROUTE=['FACT','FOLLOWUP','CHAT','QUESTION']
NAME={v:k for k,v in REG.items()}
REL=['trusts','helps','follows']
TOPICS={'city':'city|city|location|home city|residence|home|town|place of residence|address|whereabouts|living arrangement',
        'colour':'colour|colour|color|favourite colour|color preference|favourite color|shade|colour choice|preferred colour',
        'job':'job|job|career|occupation|work|profession|job title|role|line of work|employment',
        'trusts':'trust|trust|trusting|trust relationship|trust in someone|confidence in someone',
        'helps':'help|help|helping|support|assistance|helping out|help relationship',
        'follows':'following|following|follow|follow relationship|following someone'}
TOPICS={k:options(v) for k,v in TOPICS.items()}
BELIEVE=STRONGPRE+options("I still stand by|I checked and confirmed|I was spot on about|I know for a fact about|I'm confident on|no doubts about|I have no reservations about|I stand behind|I remain sure of|I trust my memory of")
MAYBE=WEAKPRE+options("I'm second guessing|I need to revisit|I may have mixed up|I have reservations about|I wouldn't swear to|I could be off on|I'm having second thoughts on|I am wavering on|perhaps I was wrong about|I'm not confident in|I am no longer certain about|I have a question mark over|I could be misremembering|I wasn't sure about|I have doubts regarding|I can't be sure of|I have to verify|I wasn't certain of|I'm unsure whether I got right|please double check|I might be mixing up|I have misgivings about|I am wondering if I remembered|I wouldn't bet on|I am on shaky ground with|I might be mistaken on|can we check|I'm starting to question|I should probably check|I'm a little unsure about")
DOUBTS=WEAK+options("could be off|is a bit of a guess|isn't verified|is not something I'd swear to|is something I might be wrong about|needs another look|is a question mark|is the only thing I'm unsure about|is the one I can't confirm|is a detail I am not sure about|is what I'm unsure of|is a little shaky|still bothers me|may be mistaken|isn't reliable|isn't clear to me|is one to check|is only a possibility|could use a second look|is what I'm questioning|is what I doubt")
FIRM=STRONG+options('is definitely right|is still valid|is a sure thing|I stand by|I know for certain|is beyond question|I am sure about|is something I can confirm')
def layout(r,kind):
    a,b=sample(r,2)
    if kind=='subject':b[2]=a[2]
    if kind=='field':
        b[3]=a[3]
        b[4]=r.choice([v for v in GROUPS[b[3]] if v not in (a[2],a[4],b[2])])
    if kind in ('object','role','chain','mutual'):
        a[3],b[3]=r.sample(REL,2)
        x,y,z=r.sample(PERSON,3)
        a[2],a[4]=x,y
        b[2],b[4]=z,y
        if kind=='object':b[3]=a[3]
        if kind in ('role','chain','mutual'):b[2],b[4]=y,z
        if kind in ('chain','mutual'):b[3]=a[3]
        if kind=='mutual':b[4]=x
        if r.random()<.5:a,b=b,a
    return [a,b]

def refer(r,ops,j,kind):
    _,_,p,f,v=ops[j]
    x=NAME[p];y=NAME.get(v,v)
    field=r.choice(TOPICS[f]);noun=r.choice(NOUN)
    about=r.choice(['the '+noun+' about ','what I said about ','my comment on ','the bit about ','the part about ',''])
    full=[x+"'s "+field,field+' for '+x,'the '+field+' '+noun+' for '+x,
          'the '+field+' of '+x,'the '+noun+' about '+x+"'s "+field]
    if f in REL:
        passive=f[:-1]+'ed'
        full+=['who '+x+' '+f,'who '+x+' '+f,'whom '+x+' '+f,'the person '+x+' '+f,
            'the person '+passive+' by '+x,'who is '+passive+' by '+x,x+' '+f[:-1]+'ing '+y,
            x+' '+f[:-1]+'ing someone',x+' and who they '+f[:-1],x+' '+f+' '+y]
        if kind!='object':
            full+=['who '+f+' '+y,'the person who '+f+' '+y,y+' being '+passive,
                   'who is '+f[:-1]+'ing '+y,'who '+y+' is '+passive+' by']
    else:
        full+={'city':['where '+x+' lives','where '+x+' lives',x+' living in '+y,x+' and the move'],
               'job':['what '+x+' does for work','what '+x+' does',x+' working as '+y],
               'colour':['which colour '+x+' likes','what '+x+' likes',x+' liking '+y]}[f]
    pool=[about+r.choice(full) for _ in range(7)]
    if kind in ('subject','role','plain'):pool.extend(['the '+field,'the '+field+' '+noun,'what I said about '+r.choice(FIELDSAY[f])])
    if kind in ('field','object','plain'):pool.extend([about+x,x+"'s "+noun,'the '+x+' '+noun,'the one involving '+x])
    if kind in ('field','subject','plain'):pool.extend([about+y,'the '+y+' '+noun])
    if kind=='role':
        unique=x if p!=ops[1-j][4] else y
        pool.append('the '+noun+' involving '+unique)
    return r.choice(pool)

def qualify(r,ops,kind):
    n=len(ops)
    t=r.random()
    if kind=='plain' and t<.68:return utterance(r,ops)
    if t<.13:return utterance(r,ops,r.choice(['all','ambiguous','other']))
    words=[];y=[0]*n;cue=[[] for _ in ops];ref=[[] for _ in ops]
    def add(s,target=None,which=()):
        for w in TOKEN.findall(s.replace("'",r.choice(["'","'","’"]))):
            if target is not None and w.isalnum():
                for j in which:target[j].append(len(words))
            words.append(w)
    if r.random()<.55:add(r.choice(['By the way,','On reflection,','As for those facts,','Wait a minute.','Oh,','Actually,','Just remembered.','Thinking back,','One correction,','Having thought about it,','About what I said before,','Just to be clear,','Looking at my notes,','A quick update.','Going back to that,','Hang on,','Now,','Sorry,']))
    a,b=r.sample(range(n),2)
    if kind!='plain' and t<.23:
        common=set(ops[0][2::2])&set(ops[1][2::2])
        if common and r.random()<.68:
            k=sorted(common)[0];target=r.choice(['the claim about ','the one involving ','what I said about ',''])+NAME.get(k,k)
        elif ops[0][3]==ops[1][3]:target='the '+r.choice(TOPICS[ops[0][3]])+' claim'
        else:target='one of those statements'
        clauses=[(list(range(n)),target,2)]
    else:
        s=r.choices([0,1,3],[.11,.83,.06])[0]
        clauses=[([a],refer(r,ops,a,kind),s)]
        if r.random()<.5:clauses.append(([b],refer(r,ops,b,kind),int(r.random()<.15)))
        r.shuffle(clauses)
    for i,(indices,text,status) in enumerate(clauses):
        if i:add(r.choice([', but ','. ',' and ', ', whereas ', ', yet ', '; ',' although ', ' — ', ', ', ' but ', '. However, ']))
        for j in indices:y[j]=status
        if r.random()<.55:
            add(r.choice([BELIEVE,MAYBE,MAYBE,NEGPRE][status]),cue,indices);add(text,ref,indices)
        else:
            add(text,ref,indices);add(r.choice([FIRM,DOUBTS,DOUBTS,NEG][status]),cue,indices)
    add(r.choice(['.','.','!','',' though.',' after all.']))
    return words,y,cue,ref

def binding(seed):
    r=random.Random(712001+seed)
    while True:
        kind=r.choices(['plain','subject','field','object','role','chain','mutual'],[20,20,17,14,17,8,4])[0]
        ops=layout(r,kind)
        if kind=='plain' and r.random()<.44:ops=sample(r,3)
        data=qualify(r,ops,kind)
        if len(data[0])<=48 and len(' '.join(data[0]))<=180:yield ops,*data

SMALL=options("Hello|Hi|Hey there|Hello P|Hi again|See you|Thank you|Thanks|Thanks for waiting|OK|Sure|Yes|No|Maybe|Right|Great|Interesting|Just a second|Just a moment|I'll be back|Back now|I had a call|What a day|What a long day|It's getting late|It is getting late|How time flies|Anyway, how time flies|Sorry for the delay|It's raining|Hope you are well|Give me a minute|Let's carry on|Never mind|Bye|Nice to meet you|That is funny|I have to go|I met P|I called P about Q|I saw P yesterday|I spoke to P|P waved at Q|P was here|P and Q are friends|P is visiting V|I once visited V|P went to V|P used to live in V|P is going to V|P wore C|P bought a C shirt|P drove a C car|P hired a J|P met Q|P knows Q|P helped me yesterday|P told me a joke|P says hi|Did you know, I am tired|V is lovely|I like the weather in V|The trip to V was nice|The train is late|Thank you for your help|I'm tired|My phone rang|Sorry about that|I need to go soon|Back again|Just checking my notes|Lunch is ready|I have been busy|I doubt it will rain|I'm not sure about lunch|I'm not sure whether to have tea|I don't know the time|One more thing|Good morning|OK P|Haha|That reminds me|Wow|Hang on|Let me check my notes|Happy Friday|I forgot my umbrella|What a nice surprise|Look at the time|All good|Have a great day|I met P in V")
ASK=options("Who does P trust|Who does P help|Who does P follow|Who trusts P|Who follows P|Who helps P|Who is trusted by P|Whom does P help|Where does P live|Where is P from|Where is home for P|Does P live in V|Does P trust Q|Did P say anything|Is P a J|What's P's job|What is P’s occupation|What does P do|Which city does P live in|What colour does P like|What is P's favorite color|Do you know P|What did I say|What did I tell you about P|How are you|How is P|Can you tell me where P lives|Can you recall P's job|Please tell me who P trusts|Remind me what P does for a living|I wonder where P lives|Tell me where P lives|Tell me about Q|Find the person P follows|Where does the person P trusts live|Who does the person P helps follow|Can you confirm that P lives in V|Do you remember the city|Which part was uncertain|Is that correct|Do you know if P follows Q|Can you recall that|What about P|And who helps P|What is the colour|Which one did I say|Show me what P likes|Give me P's city")
FACTS=options("P lives in V|P lives in V|P lives in V|P resides in V|P calls V home|P lives over in V|P is based in V|V is home to P|V is where P lives|P has moved to V|P works as a J|P works as a J|P is a J|P is employed as a J|P's job is J|P is a J by profession|P likes C|P likes C|P's favourite colour is C|C is P's favorite color|P favours C|P prefers C|P trusts Q|P helps Q|P follows Q|P trusts Q|P helps Q|P follows Q|Q is trusted by P|Q is helped by P|Q is followed by P|P gives Q a hand|P has faith in Q|P offers Q support|P is following Q|The person P trusts is Q|P is the one Q follows")
def routing(seed):
    r=random.Random(719008+seed)
    follow=binding(seed+257)
    while True:
        kind=r.choices(range(4),[.28,.29,.23,.20])[0]
        if kind==1:
            _,words,*_=next(follow)
        else:
            p,q=r.sample(list(REG),2)
            subs={'P':p,'Q':q,**{k:r.choice(GROUPS[f]) for k,f in [('J','job'),('C','colour'),('V','city')]}}
            text=r.choice([FACTS,[],SMALL,ASK][kind])
            for k,v in subs.items():text=re.sub(r'\b'+k+r'\b',v,text)
            text=text.replace('a artist','an artist')
            if kind==0 and r.random()<.35:
                text=r.choice(['I know that ','It is clear that ','Apparently ','I think ','Maybe ','I heard that ','It is false that ','I am certain that ','For the record, ','I can confirm that ','Actually, '])+text
            if r.random()<.3:text=r.choice(['Oh, ','By the way, ','Now, ','Well, ','Also, ','One thing. ','Hey, ','Sorry, '])+text
            text+=r.choice(['?','?','?','.',''] if kind==3 else ['.','.','!',''])
            words=TOKEN.findall(text)
        yield [],words,[kind],[[]],[[]]
