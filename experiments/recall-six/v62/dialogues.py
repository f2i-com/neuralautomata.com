"""Fictional teaching conversations. No benchmark labels or prompts are read."""
import random
from lessons import ACK, NAMES, VALUES, HELD, corpus, social, cap

FIELDS=['city','pet','instrument','job','hobby','friend']
OTHER={'pet':'puppy hamster canary horse terrier kitten lizard snake frog rabbit dog cat parrot turtle mouse'.split()}
ACTS='kayaking|drawing birds|listening to jazz|flying kites|surfing|playing chess|hiking|camping|baking|growing herbs|building robots|writing stories|skating|watching movies|doing puzzles|collecting coins|writing poems|playing games|running|painting|cycling|cooking|dancing|rowing|taking pictures|bouldering|playing tennis|making jewellery|reading|repairing bikes|sketching|mountain biking|watching the stars|rock climbing|playing the piano|cycling to work|learning French|windsurfing|learning Spanish|swimming|photography|camping|woodwork|design|maths|stamps|trains|animals|drums|gardening|the ocean|space|fishing|footy|origami|movies|designing games|jazz|history|bees|ceramics|plants|music|bird calls|wildlife|comedy|road trips|computer graphics|languages|gardens|astronomy|travel|technology|video games|theatre|sports|modern art|art|maps|programming|tea|coffee|books|dogs|cats|games|football|architecture|crafts|cycling|nature|birds|food|roller skating|cards|animation|sailing|cars|fashion|cartoons|literature|chocolate|people|trees|sculpture|islands|motorbikes|volcanoes|insects|mythology|exercise|fabric|poetry|dinosaurs|buildings|the outdoors'.split('|')

def generate(split='train',smoke=False):
    dev=split=='dev'
    r=random.Random(622581+int(dev))
    p=r.choice
    chance=lambda f:r.random()<f
    def count(n):return max(6,n//(800 if smoke and dev else 240 if smoke else 50 if dev else 1))
    def invented():
        start=p(('ris wel hil orv mir ty sol ven ath kem zyl klai tuv nys dey' if dev else 'to rin ka eli win no lay ryo shi jac ner ell dex bri fer yun a ja ki ro bil nor tre shar se wan cat jor ter da fil al jev arc sil len vi jon cal me dom liv ha ann zo mae').split())
        end=p(('ith senley raine lot teg aly ut pex hee' if dev else 'ton lee ry lin ra tus it erin io son cer ette lon ley an tie ma bel vin ria ya brey is nley ian dar nen reen al ca re id ney va red ia ah os na ke jo ella ley tta el ly der').split())
        return cap(start+end)
    def person():
        x=invented() if dev or chance(.6) else p(NAMES)
        return x+' '+invented() if chance(.2) else x
    def value(k):
        if k=='friend':return person()
        if k=='city' and chance(.42):return invented()+p(['','ville',' Bay','burg','town',' Cove','ford','wick','ton',''])
        return p(HELD[k] if dev else OTHER.get(k,VALUES[k]))
    def unique(n,fn):
        arr=[]
        while len(arr)<n:
            x=fn()
            if x.split()[0] not in [a.split()[0] for a in arr]:arr.append(x)
        return arr
    def statement(s,k,v):
        article='an' if v[0] in 'aeiou' else 'a'
        if s=='You':
            return dict(name=f'Your name is {v}.',hobby=f'You like {v}.',city=f'You live in {v}.',
                pet=f'You have a {v}.',instrument=f'You play the {v}.',job=f'You work as {article} {v}.',
                friend=f'You are friends with {v}.')[k]
        return dict(city=f'{s} lives in {v}.',instrument=f'{s} plays the {v}.',pet=f'{s} has a {v}.',
            job=f'{s} works as {article} {v}.',hobby=f'{s} enjoys {v}.',friend=f'{s} is friends with {v}.')[k]
    def question(s,k):
        if s=='You':
            return p(dict(name=["What's my name?","Who am I?","What did I say my name was?","Do you remember my name?","What do you call me?"],
                city=['Where do I live?','What city do I live in?','Where am I based?'],
                instrument=['Which instrument do I play?','What do I play?'],
                pet=['What pet do I have?', 'Do you remember my pet?', 'Which animal do I own?'],
                job=['What do I do for a living?', "What's my job?",'What do I do for work?'],
                hobby=['What do I like?','What do I enjoy?',"What's my hobby?",'What do I like to do?'],
                friend=['Who is my friend?', "Who am I friends with?"])[k])
        return p(dict(city=[f'Where does {s} live?',f'Which city does {s} live in?',f'What city is {s} in?',f"What's {s}'s city?",f"Where is {s} based?",f'Tell me where {s} lives.'],
            instrument=[f'What instrument does {s} play?',f'Which instrument does {s} use?',f'What does {s} play?'],
            pet=[f'What pet does {s} have?',f'Which pet does {s} own?',f"What is {s}'s pet?",f'What animal does {s} have?'],
            job=[f"What is {s}'s job?",f'What does {s} do for work?',f'What job does {s} have?',f'What does {s} do?'],
            hobby=[f'What does {s} enjoy?',f'What does {s} do for fun?',f"What's {s}'s hobby?"],
            friend=[f"Who is {s}'s friend?",f'Who is friends with {s}?'])[k])
    def vary(q):
        if dev:return 'One question for you. '+q
        if chance(.15):q=q.replace("'","’")
        if chance(.28):q=p(['So, ','Now ','By the way, ','Remind me, ', 'Okay, ', 'Could you tell me, ', 'Please, ','Hang on, '])+q[0].lower()+q[1:]
        if chance(.13):q=q.replace('?','')
        return q
    def ack():return p(ACK)
    def context():
        x=[]
        if chance(.28):x.append((p(['hey','hello','gday','hey mate']),p(['Hi!','Hey there! How’s it going?','How’s your day?'])))
        if chance(.3):x.append((statement(person(),p(['city','city']),value('city')),ack()))
        return x
    def prompt(lines,q):
        return p([' ',' ',' ','\n']).join(lines)+p(['\n','\n','\n',' '])+q
    def add_group():
        n=p([2,3,3,3,4])
        k=p(FIELDS+['city','pet','job','city','instrument'])
        if dev and k!='friend':n=min(n,len(HELD[k]))
        people=unique(n,person)
        values=unique(n,lambda:value(k))
        facts=[statement(s,k,v) for s,v in zip(people,values)]
        # Ask about everyone in the same scene. Adjacent teacher examples
        # disagree on the required entity even when the premises are identical.
        hist=context()
        layout=r.randrange(5)
        order=p([' ',' ','\n'])
        text=order.join(facts)
        for i,s in enumerate(people):
            q=vary(question(s,k))
            if layout<3:
                yield 'person',hist,text+'\n'+q,facts[i]
            elif layout==3:
                yield 'person_history',hist+[(text,ack())],q,facts[i]
            else:
                h=hist+[(f,ack()) for f in facts]
                yield 'person_history',h,q,facts[i]
    for _ in range(count(16800)):yield from add_group()
    for _ in range(count(16500)):
        focus,other,friend=unique(3,person)
        k=p(FIELDS[:-1]+['city','city'])
        a,b=unique(2,lambda:value(k))
        lines=[statement(focus,'friend',friend),statement(friend,k,a),statement(other,k,b)]
        target=lines[1]
        if chance(.5):lines.pop()
        else:
            if chance(.5):lines[2]=statement(focus,k,b)
        r.shuffle(lines)
        yield 'link',context(),prompt(lines,vary(question(focus+p(["'s friend",'’s friend']),k))),target
    for _ in range(count(16000)):
        s,t=unique(2,person)
        k=p(FIELDS)
        k2=p([j for j in FIELDS if j!=k])
        u,v=unique(2,lambda:value(k))
        own=statement(s,k,u)
        another=statement(t,k,v)
        old=statement(s,k2,value(k2))
        rtype=r.randrange(4)
        h=context()
        if rtype==0:
            facts=[own,another,old];r.shuffle(facts)
            yield 'field',h,prompt(facts,vary(question(s,k))),own
        elif rtype==1:
            h.extend([(own,ack()),(another,ack()),(question(t,k),another)])
            q=p([f'How about {s}?',f'And {s}?',f'What about {s}?'])
            yield 'change_subject',h,(own+'\n' if chance(.68) else '')+q,own
        elif rtype==2:
            h.extend([(own+' '+old,ack()),(question(s,k2),old)])
            q=question(s,k).replace('does '+s, 'do they').replace(s+"'s", 'their').replace(s,'they')
            yield 'reference',h,own+'\n'+q,own
        else:
            h.extend([(statement(s,k,v),ack()),(another,ack()),('Actually, '+own,ack())])
            yield 'updated',h,own+'\n'+vary(question(s,k)),own
    for _ in range(count(23600)):
        k=p(FIELDS+['name','name','city','hobby'])
        v=person() if k=='name' else value(k)
        target=statement('You',k,v)
        first=target.replace('Your name is','My name is').replace('You are','I am').replace('You ','I ')
        q=vary(question('You',k))
        h=context()
        if chance(.67):
            h.append((first,ack()))
            if chance(.75):h.append((statement(person(),'city' if k=='name' else k,value('city' if k=='name' else k)),ack()))
        if chance(.14):
            yield 'personal_ack',context(),first,(f'Nice to meet you, {v}!' if k=='name' else p(['Thanks for telling me.', 'Got it. Would you like to tell me more?']))
        else:
            if chance(.22) and k!='name' and len(h)>1:
                other=person()
                record=statement(other,k,value(k))
                h+=[(record,ack()),(question(other,k),record)]
                q=p(['And me?','What about me?','How about me?'])
            yield 'personal',h,((target+'\n') if not h or not any(x==first for x,_ in h) or chance(.78) else '')+q,target
    for _ in range(count(6000)):
        s,t,u=unique(3,person)
        k=p(FIELDS);a,b=unique(2,lambda:value(k))
        h=context()+[(statement(s,k,a)+' '+statement(t,k,b),ack())]
        if chance(.45):
            q=question(s,k).replace('does '+s,'do they').replace(s+"'s",'their').replace(s,'they')
            yield 'clarify',h,q,p(['Who do you mean?',f'Do you mean {s} or {t}?'])
        else:
            yield 'missing',h,question(u,k),p(["I’m not sure. Could you tell me?","I don’t know that yet."])
    yield from corpus(r,dev,count(25800))
    yield from social(r,dev,count(12200))
    yield from chat(r,dev,count(20000))

def chat(r,dev,n):
    p=r.choice
    interests='gliding|reading maps|tango dancing|bookbinding|paddleboarding|watchmaking|basket weaving|film editing|playing squash|snooker|storytelling|wind instruments|botany|event planning|languages|pencil drawing|medieval history'.split('|') if dev else ACTS
    for j in range(n):
        topic,other=r.sample(interests,2)
        intro=p(["I like ", "I really enjoy ","I love ","I'm into ","I'm getting into ","I just started learning about ","I've been trying ","I've been learning about ","I spend a lot of time on ","My favourite thing is ","I’m interested in ","I got into ","I want to try ","I've taken up "])
        start=p(["hey","hello","hey!","can we chat?","are you around?","morning!","hi there","hey mate"])
        h=[] if r.random()<.35 else [(start,p(["Hey! How’s it going?", "Hello! What’s on your mind?","Of course! What’s up?"]))]
        talk=p([f'What do you like about {topic}?',f'How did you get into {topic}?',f'What got you interested in {topic}?',f'What’s your favourite part of {topic}?'])
        ask=intro+topic+p(['.','!',' lately.',' these days.',''])
        turn=r.randrange(12)
        if turn<4:
            if turn==0:h.append((f'I usually enjoy {other}.',f'How did you get into {other}?'))
            yield 'new_topic',h,ask,talk
        elif turn==4:
            h.append((intro+other+'.',f'What do you like about {other}?'))
            q=p([f'Can we talk about {topic} instead?',f'Actually, let’s talk about {topic}.',f'What about {topic}?',f'Can we switch to {topic}?',f'How about we chat about {topic} now?'])
            yield 'switch',h,q,p([f'Sure! What interests you about {topic}?',f'Of course. What would you like to know about {topic}?'])
        elif turn==5:
            h.append((ask,talk))
            yield 'listen',h,p(["Can I just talk for a while?", "No advice please", "Just listen", "I'd just like to vent","I don't really want a suggestion right now."]),p(["I’m listening. Take your time.","Of course. Go ahead, I’m listening."])
        elif turn==6:
            h.append((ask,talk))
            q=p(['Just started', 'I’m a beginner','Not long, only a week.','Only recently.',"I'm still learning.","I’m very new to it."])
            yield 'beginner',h,q,p([f'What would you like to learn first about {topic}?',f'How are you finding {topic} so far?'])
        elif turn==7:
            h.append((ask,talk))
            yield 'recap',h,p(['What did I just mention?','What were we talking about?','What was I saying?', 'Do you remember the topic?','What was the topic?']),f'We were talking about {topic}.'
        elif turn==8:
            person=p(['brother','sister','mum','uncle','aunt','dad','cousin','friend','partner','grandmother','grandfather','neighbour'])
            h.append((ask,f'How did you get into {topic}?'))
            yield 'origin',h,p([f'My {person} got me into it.',f'My {person} showed me.',f'My {person} taught me.',f'It was my {person}.']),f'Do you still share your interest in {topic} with your {person}?'
        elif turn==9:
            h.append((f'I really like {topic}.',talk))
            yield 'interest',h,p(['It helps me relax.', 'It clears my mind.', 'It makes me happy.', 'It gets me away from work.', 'It’s relaxing.']),p([f'It sounds like {topic} gives you a little time for yourself.', f'How often do you get time for {topic}?'])
        elif turn==10:
            h.append((f'I enjoy {topic}.',talk))
            yield 'return',h,p(['what about you?', 'and you?', 'do you like it?', 'how about you?', 'are you into it too?']),p([f'I don’t have hobbies of my own, but I’m happy to chat about {topic}.',f'I haven’t tried it myself. What would you tell a beginner about {topic}?'])
        else:
            h.append((ask,talk))
            yield 'signoff',h,p(["Anyway I'd better go.","Thanks, I have to get going.","Gotta run.","Bye!","Catch you later.","Night!"]),p(["See you later! Thanks for chatting.","Take care! It was nice chatting with you."])
