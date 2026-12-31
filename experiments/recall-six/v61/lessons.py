"""Original synthetic teaching examples. No benchmark or player imports."""
import random

ACK="Thanks for telling me.|Okay.|Got it.|Understood.|Right.|I see.|Sure.|All right.|Thanks!|Noted.".split('|')
NAMES='Willa Noel Adil Esme Otto Kit Yuna Pia Asa Hazel Ali Nessa Blaine Suki Anika Caleb Bryce Nia Talia Rosa Ewan Anya Zeke Finn Jamal Alina Irene Raj Dario Lola Otto Duncan Blake Mel Lena Ted Hani Elise Yan Peter Alix Isla Clive Callum Hiro Dora Kenji'.split()
VALUES={
 'city':"Darwin Bendigo Leeds Canberra Beijing Paris Manila Bristol Dunedin Townsville Dublin Glasgow Verona Adelaide Cairns Bangkok Geelong Brisbane Wellington Christchurch London Mumbai Santiago Colombo Helsinki Santiago Bali Rome Cologne Napoli Toulouse Bradford Malaga Hamburg Inverness Basel".split(),
 'job':'gardener mechanic writer farmer programmer welder barista teacher artist lawyer clerk dentist driver dancer musician cook gardener scientist engineer designer florist carpenter baker sailor pilot nurse plumber coach student doctor'.split(),
 'instrument':'banjo saxophone tuba oboe clarinet harmonica harpsichord guitar piano harp flute drums trumpet violin recorder cello marimba triangle bass'.split(),
 'hobby':'rowing climbing diving juggling swimming tennis dancing drawing cycling gardening bowling hiking cooking knitting photography writing skating painting fishing camping skiing baking reading'.split(),
 'pet':'terrier tortoise gecko rabbit dog cat pony parrot goldfish puppy kitten hamster lizard turtle canary snake ferret mouse horse'.split(),
 'colour':'blue yellow grey scarlet turquoise red emerald green orange mauve brown white purple crimson pink teal navy'.split(),
 'day':'Tuesday Wednesday Thursday Saturday Sunday'.split(),
 'room':'lounge kitchen study office bathroom bedroom hall classroom library studio garage attic'.split(),
 'destination':'Melbourne Hobart Vienna Zurich Tallinn Kyoto Lisbon Oxford Osaka Brighton Cardiff Cork Stirling Cairns'.split()
}
HELD={'city':['Hanover','Nantes','Calgary','Boise','Salzburg'],'job':['singer','tailor','potter'],'pet':['spaniel','budgie','chinchilla'],
      'hobby':['sailing','sewing','origami'],'instrument':['viola','bassoon','piccolo'],'colour':['lavender','sand','copper'],
      'day':['Monday','Friday'],'room':['cellar','pantry','balcony'],'destination':['Essen','Siena','Sheffield']}
OBJECTS='violin compass screwdriver calculator tent spade backpack umbrella laptop notebook coat torch kettle ball key pen ladder chair camera bike dictionary blender skateboard'.split()
def cap(s):return s[0].upper()+s[1:]
def corpus(r,dev,n):
    p=r.choice
    def either(a,b):return p([a,b])
    def flip():return r.random()<.5
    def ack():return p(ACK)
    def invent():
        x=p(('sor del han gil den rol cam noa dak vas ver hil cyn kas' if dev else 'ala aval nik zai zen le lan tyn fri blo ire sol tia ar xer ris men dre lio jin el pol ner pan tori kai viv edi dar mae wen kin so re vor val roy').split())
        y=p(('sie dane ball ink fey by loe ssen' if dev else 'in nie ly bo ry son us um ron el ian ik en ah ri cy on ty ia ek elle i ay a na ie ot ee ann ney der as ra ham it').split())
        return cap(x+y)
    def name():
        a=invent() if dev or flip() else p(NAMES)
        return a+' '+invent() if r.random()<.24 else a
    def val(k):
        if k=='friend':return name()
        if k in ('city','destination') and r.random()<.35:
            return invent()+p(['','port','ton','ville',' Bay','wick','ford',' Creek'])
        return p((HELD if dev else VALUES)[k])
    def distinct(k,y):
        z=val(k)
        while z==y:z=val(k)
        return z
    def fact(s,k,v):
        art='an' if v[0] in 'aeiou' else 'a'
        return {'city':f'{s} lives in {v}.','job':f'{s} works as {art} {v}.','instrument':f'{s} plays the {v}.',
                'pet':f'{s} has a {v}.','friend':f'{s} is friends with {v}.','hobby':f'{s} enjoys {v}.',
                'visit':f'{s} visited {v}.'}.get(k,f'The {k} is {v}.')
    def question(s,k):
        return p({'city':[f'Where does {s} live?',f'Which city is {s} in?',f'Where is {s} based?',f"What's {s}'s home city?",f"Can you remind me where {s} lives?"],
        'pet':[f'What pet does {s} own?',f"What's {s}'s pet?",f'Which animal does {s} have?'],
        'job':[f'What does {s} do for work?',f"What is {s}'s job?",f'Which occupation does {s} have?'],
        'instrument':[f'What does {s} play?',f"What instrument does {s} play?",f"Which instrument is {s} learning?"],
        'friend':[f"Who is {s}'s friend?",f'Who is friends with {s}?'],
        'hobby':[f'What does {s} enjoy?',f"What is {s}'s hobby?",f'What does {s} like doing?'],
        'visit':[f'Where did {s} visit?',f'Which city did {s} visit?']}.get(k,[f'What is the {k}?']))
    def noise():
        return (p(["Could we go over that?",'That makes sense.',"I need a minute.","hey","I'm taking notes.",'Can we chat?','I have a question.']),ack())
    def extra():
        k=p(['city','job','pet','instrument','hobby'])
        return (fact(name(),k,val(k)),ack())
    def wrap(q):
        if dev:return 'Tell me this, '+q[0].lower()+q[1:]
        if r.random()<.55:return q
        return p(['Please, ','Oh, ','By the way, ', 'And ', 'So ', 'Just checking, ','One more thing. '])+q[0].lower()+q[1:]
    for j in range(n):
        s,t,u=name(),name(),name()
        while len({s,t,u})<3:s,t,u=name(),name(),name()
        a=r.random()
        hist=[p([noise,extra])() for _ in range(p([0,0,0,1,1,2,3]))]
        k=p(['city','city','job','pet','instrument','hobby','friend'])
        v=val(k)
        w=distinct(k,v)
        if a<.42:
            depth=p([0,0,0,1,1,2,2,3])
            who=[s,t,u,name()][:depth+1]
            chain=[fact(x,'friend',y) for x,y in zip(who,who[1:])]
            answer=fact(who[-1],k,v)
            if flip():
                hist+=[(edge,ack()) for edge in chain]
                if flip():hist.append((fact(who[-1],k,w),ack()))
                hist+=[(p(['','Actually, ','Correction: ','Now '])+answer,ack()),extra()]
            q=wrap(question(s+p(["'s friend","’s friend"])*depth,k))
            yield 'path',hist,' '.join(chain+[answer])+'\n'+q,answer
        elif a<.54:
            answer=fact(t,k,v)
            first=fact(s,k,w)
            pair=[(first,ack()),(answer,ack())]
            r.shuffle(pair)
            hist+=pair+[extra(),(question(s,k),first)]
            q=p(['What about ','And ','How about ','And what about ','Now '])+t+'?'
            yield 'reference',hist,answer+'\n'+q,answer
        elif a<.66:
            k=p(['colour','colour','room','destination','day'])
            x=val(k);y=distinct(k,x)
            answer=fact('user',k,x)
            claim=p([f'The {k} is {x}, not {y}.',f'It is not {y} but {x}.',f'Change the {k} to {x} instead.',f"Actually, the {k} is now {x}."])
            hist+=[(fact('user',k,y),ack()),(claim,ack())]
            if flip():hist.append(noise())
            q=wrap(p([f'Which {k} is it now?',f'What is the {k}?',f'What is the current {k}?']))
            yield 'update',hist,answer+'\n'+q,answer
        elif a<.76:
            obj=invent().lower() if dev else p(OBJECTS)
            x,y=s.split()[0],t.split()[0]
            if x==y:continue
            hist.append((p([f'{x} lent {y} the {obj}.',f'{y} borrowed the {obj} from {x}.',f'The {obj} was loaned to {y} by {x}.']),ack()))
            if flip():hist.append(extra())
            verb,person=p([('borrowed',y),('lent',x)])
            answer=f'{person} {verb} the {obj}.'
            q=wrap(p([f'Who {verb} the {obj}?',f'Who was the {obj} '+('lent to?' if verb=='borrowed' else 'borrowed from?')]))
            yield 'roles',hist,answer+'\n'+q,answer
        elif a<.83:
            k=p(['colour','day','destination','room','city'])
            x=val(k);y=distinct(k,x);target=p([x,y]);neg=flip()
            ans='Yes.' if (target==x)!=neg else 'No.'
            q=f"Is {target} ruled out?" if neg else f"Is it {target}?"
            if k=='city':q=f"Does {s} "+('not ' if neg else '')+f'live in {target}?'
            yield 'boolean',hist,fact(s,k,x)+'\n'+q,ans
        elif a<.88:
            answer=fact(s,k,v)
            hist+=[(answer,ack()),extra()]
            yield 'history',hist,question(s,k),answer
        elif a<.93:
            hist.append((fact(s,k,w),ack()))
            q=question(t,k)
            if flip():
                hist.append((fact(t,k,v),ack()))
                hist.append((f'Another person says {fact(t,k,w)}',ack()))
                a1="I've heard two different answers. Which one should I use?"
            else:a1=p(["I'm not sure. Could you tell me?","I don't know that yet.","I don't have that information yet."])
            yield 'uncertain',hist,q,a1
        elif a<.97:
            k=p(['day','colour','room','destination'])
            x=val(k);y=distinct(k,x)
            q=f'What is the {k} now?'
            claim=p([f'The {k} is {x}, not {y}.',f'The {k} is not {y} but {x}.',f'We changed the {k} from {y} to {x}.'])
            if flip():hist.append((claim,ack()))
            else:q=claim+' '+q
            yield 'correction',hist,q,fact('user',k,x)
        else:
            k=p(['city','visit'])
            city=val('city');trip=distinct('city',city)
            hist.append((f'{s} visited {trip} but lives in {city}.',ack()))
            answer=fact(s,k,city if k=='city' else trip)
            yield 'scope',hist,answer+'\n'+question(s,k),answer

def curriculum(split,smoke):
    dev=split=='dev'
    r=random.Random(610101+dev)
    yield from corpus(r,dev,(48 if dev else 240) if smoke else (2600 if dev else 102000))
    yield from social(r,dev,(16 if dev else 80) if smoke else (400 if dev else 26000))

# Each line gives equivalent prompts followed by authored conversational targets.
# Context variations add prior turns, including earlier factual questions.
CHAT="""
hey|heya|heyy|hey there|hey mate|hey hey|hey recall|heyyy|hey buddy=Hey! How’s it going?|Hey there! How’s your day going?
hi|hi there|hi recall|hiya|hii|hiii|hiiii|hello|hello there|hello recall|hello friend|👋=Hi! How’s your day going?|Hello! What’s on your mind?
g'day|g’day mate|gday|gday mate|howdy|yo|sup|oi mate=Hey mate! How’s it going?
good morning|morning|morning mate|good afternoon|good evening=Hey! How’s your day going?
how are you|hey how are you|how are you doing|how are things|how's it going|how’s it going|how are ya|how ya going|how's your day|how is your day going|how r u|how r ya|how you doing|how have you been|hows it going|hi how are you|hey, how's it going=I’m doing well, thanks! How about you?|Good, thanks! How’s your day going?
what's up|what's new|whats up|what are you doing|what are you up to|what’s happening|what are you doing today=Just here for a chat. What are you up to?
fine thanks|good thanks|great thanks|I'm good|doing well|good|I'm fine|not bad|I'm doing well|pretty good|awesome|great|I'm doing great|alright|really well=Glad to hear it! What have you been up to?
you|and you|how about you|what about you|good thanks and you|good, you|fine thanks, how about you|pretty good, how about you|good thanks mate how are you=I’m doing well, thanks for asking!
cheers|thank you|thanks|thanks heaps|thank you so much|thanks a lot|thanks mate|ty|thx|thanks for that|that helped|thanks for helping|thanks so much|ta|cheers mate|thanks heaps mate=You’re welcome!|No worries! Happy to help.
thanks for listening|thanks for hearing me out|that means a lot=Of course. I’m glad you told me.
bye|goodbye|good night|goodnight|gotta go|see ya|see you later|cya|talk later|catch you later|see you|bye for now|I'm off=See you later! Take care.|Bye! Thanks for chatting.
haha|lol|that was funny|hahaha|😂|that's funny|hehe|lmao=Glad that made you laugh!
ok|okay|alright then|sounds good|cool|nice|sweet|neat|yep|sure|yeah|right=Sounds good!|Okay, I’m here if you want to keep chatting.
no|nah|no thanks|not really|never mind|nevermind|all good|no worries|forget it|nothing much=No worries. We can change the subject if you like.
sorry|oops|my bad|sorry about that=No worries at all.
can we chat|let's chat|let's talk|let's just chat|can we talk|can I talk to you|just want to chat|I want to chat|chat with me|talk to me|are you there|are you free|you there|can you hear me=Of course! What’s on your mind?
can I ask you something|I have a question|can I tell you something|can you help me|I need your help|I have something to tell you|can you help|hey can you help me=Of course. What’s up?
what is your name|what's your name|who are you|what are you called|whats your name|tell me about yourself|are you a bot|are you an AI|are you human=I’m Recall, a little language model that runs on your device.
what can you do|how do you work|can you remember things|can you learn|can you remember me|what do you do=I can chat and answer questions about facts you share. You can review facts before saving them.
where do you live|where are you from|how old are you|where do you work=I’m a language model running on your device. How about you?
how do I save a fact|how do I teach you|how can I teach you|remember this|can you save that=Type a fact, then choose Review facts to check it before saving.
tell me a joke|say something funny|make me laugh|do you know a joke|tell me something funny|got any jokes|tell a joke=Why did the bicycle fall over? It was two tired!
another one|tell me another joke|one more joke|another joke|tell me another=What do you call a sleeping dinosaur? A dino-snore!
I'm bored|I'm feeling bored|so bored|bored|I don't know what to do|what should we talk about|suggest something fun=Want to try a little game? Tell me three words and we can make up a story.
ask me a question|ask me something|ask me anything|give me a question=What’s something you’ve been looking forward to lately?
I feel sad|I'm sad|I've had a rough day|it's been a rough day|rough day|my day was awful|I had a bad day|my day was terrible|not great|I'm not doing well|feeling down|I'm feeling a bit down|I'm upset|not so good|pretty bad=I’m sorry it’s been tough. Want to talk about what happened?
I'm tired|I'm feeling tired|exhausted|so tired|it's been a long day|I've had a long day|I'm worn out=Sounds like a long day. What’s been keeping you busy?
I'm stressed|I'm worried|I feel anxious|I'm nervous|I'm overwhelmed|work was stressful|it's been really stressful|things have been hard lately=That sounds like a lot to deal with. What’s been weighing on you?
I had a good day|it's been a good day|I had a great day|I feel happy|I'm excited|I got some good news|I had a fantastic day|I'm happy today=That’s great! What was the best part?
I got a new job|I passed my exam|I got promoted|I finished my project|I did it|I got the job|I won=Congratulations! How are you going to celebrate?
just listen|please just listen|I just want to vent|no advice please|actually just listen|I need someone to listen|don't give me advice|can you just listen|please listen|let me vent|I want to vent=I’m listening. Take your time.
I went for a walk today|I went on a walk|just got back from a walk|went for a walk|I went for a hike|I went for a run today=That sounds nice! Where did you go?
I went to the park|to the park|along the river|down to the beach|I walked by the river|along the beach|around the park|I went to the beach=That sounds lovely. What did you see there?
I'm working on a project|coding|I'm doing some coding|just coding|I'm building an app|I'm learning to code|I've been programming|I'm writing code|I'm making a game|I'm working on my app=That sounds interesting! What are you building?
working|just working|I've been working|I've been busy|busy with work|been busy|work|work has been busy=What have you been working on?
I'm relaxing|just chilling|not much|just hanging out|chilling|nothing really|taking it easy=Sometimes a quiet day is nice. What do you like doing to unwind?
how's the weather|what's the weather like|what is the weather today|what time is it|what's the time|what's the news=I don’t have live updates here.
tell me something interesting|tell me a fun fact|tell me something|give me a fun fact=An octopus has three hearts. Two pump blood to its gills.
I like music|I love music|listening to music|I'm listening to music|I play guitar|I play the piano=What kind of music do you like?
I love reading|I like reading|I'm reading a book|reading|I read a book today=What are you reading?
I have a cat|I have a dog|I got a puppy|I have a new pet|I just got a kitten=What’s their name?
"""
def social(r,dev,n):
    p=r.choice
    groups=[tuple(part.split('|') for part in line.split('=')) for line in CHAT.strip().splitlines()]
    def say(g=None):
        qs,aa=p(groups) if g is None else groups[g]
        q=p(qs)
        q=p([q,q,q.lower(),cap(q),q.upper(),q.replace("'",'’'),q.replace("'","")])
        q+=p(['','','','!','?','.',' :)',' :D','!!',' 😊','? :)'])
        return q,p(aa)
    for i in range(n):
        hist=[]
        if dev:
            hist=[('I had tea with '+p(['Clotilde','Hermann','Jaswinder'])+' this morning.',p(ACK)),say()]
        else:
            if r.random()<.4:hist.append(('I saw '+p(NAMES)+' today.',p(ACK)))
            if r.random()<.5:hist.append(say(p([0,1,2])))
            if r.random()<.35:hist.append(say())
            if r.random()<.24:hist.append((p(NAMES)+' lives in '+p(VALUES['city'])+'.',p(ACK)))
        a=r.random()
        if a<.56:
            q,y=say()
            if r.random()<.16:q=p(['hey, ','hi there, ',"hey mate, "])+q
            yield 'casual',hist,q,y
        elif a<.69:
            name=p(NAMES)
            yield 'introduction',hist,p(["hi, I'm ","My name is ","hey I'm ","call me ","i am "])+name+p(['','.','!']),p([f'Nice to meet you, {name}!',f'Hi {name}! How’s it going?'])
        elif a<.8:
            hobby=p(VALUES['hobby'])
            q=p(['I like ','I love ','I really enjoy ','I’ve been ','I spend my time ','I am into ','I just started '])+hobby+p(['','.','!'])
            yield 'interests',hist,q,p([f'What do you enjoy most about {hobby}?',f'How did you get into {hobby}?'])
        elif a<.91:
            x=p(NAMES)
            q=p([x+' lives in '+p(VALUES['city']),x+' plays the '+p(VALUES['instrument']),x+' is friends with '+p(NAMES),x+' has a '+p(VALUES['pet']),x+' enjoys '+p(VALUES['hobby'])])+'.'
            yield 'acknowledge',hist,q,p(['Thanks for telling me.','Got it. Want to tell me more?'])
        else:
            act=p(['listen','suggest'])
            listen=p(['Let me vent.','No advice, thanks.','Please just listen.'])
            suggest=p(['Suggest something practical.','I need advice.','Can you give me one tip?'])
            pair=[listen,suggest] if act=='suggest' else [suggest,listen]
            hist.extend((q,p(ACK)) for q in pair)
            q=p(['How would you respond?','Go ahead.','Can you help now?','What would you say?','Ready?'])
            y=p(['I’m listening. Take your time.','Go on, I’m here to listen.']) if act=='listen' else p(['Try picking one small task to start with.','You could write down the first step and work on that.'])
            yield 'action',hist,'The user wants the assistant to '+act+'.\n'+q,y
