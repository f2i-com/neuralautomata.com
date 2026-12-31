"""Fictional supervised dialogue. No evaluation fixtures or user transcripts."""
import random

from dialogues import generate as prior, ACTS
from lessons import NAMES, VALUES, HELD, ACK, corpus


# Openings and responses vary together. Randomly changing an answer while
# leaving the input identical taught the previous greedy model to repeat itself.
TOPICS = {
    'photography|taking photos|taking pictures|street photography|landscape photography':
        'What do you most enjoy photographing?|Do you take more photos of people or places?',
    'painting|sketching|drawing|art|drawing birds|watercolours|illustration':
        'What are you working on at the moment?|Do you draw from life or from your imagination?',
    'gardening|growing herbs|plants|gardens|growing vegetables':
        'What are you growing at the moment?|What’s been the most satisfying thing to grow?',
    'playing the piano|piano|guitar|violin|playing guitar|drums|playing the drums':
        'Is there a piece you’d love to play?|What are you practising at the moment?',
    'music|jazz|listening to music|listening to jazz|rock music|classical music|hip hop':
        'Who have you been listening to lately?|What kind of music do you put on to unwind?',
    'programming|coding|designing games|software development|building robots|making games':
        'What would you love to build next?|Are you working on a project at the moment?',
    'movies|films|watching movies|cinema|comedy|watching films|cartoons':
        'What’s the last thing you watched that stuck with you?|Is there a film you could watch again and again?',
    'reading|books|literature|novels|reading books|science fiction|fantasy':
        'What are you reading at the moment?|Is there a book you’d happily read twice?',
    'writing|writing poems|storytelling|writing stories|poetry|creative writing':
        'What are you writing at the moment?|Where do your ideas usually come from?',
    'travelling|travel|road trips|going on adventures|exploring new places':
        'Where would you love to go next?|Which place would you happily go back to?',
    'hiking|walking|cycling|running|kayaking|going for walks|mountain biking|nature walks':
        'Do you have a favourite route?|Do you prefer going on your own or with friends?',
    'baking|cooking|food|baking bread|baking cakes|trying new recipes':
        'What’s the last thing you made?|Is there a recipe you always come back to?',
    'chess|video games|games|playing games|playing chess|board games|gaming':
        'Do you prefer playing with friends or on your own?|What makes a game worth coming back to for you?',
    'space|astronomy|the night sky|watching the stars|stargazing':
        'What do you look for in the night sky?|What first got you curious about space?',
    'animals|wildlife|birds|birdwatching|bird calls|nature|the outdoors':
        'What have you spotted lately?|Is there something you’d love to see in the wild?',
    'football|footy|soccer|cricket|tennis|basketball|sport|sports':
        'Are you more into playing or watching?|Do you have a favourite team or player?',
    'languages|learning Spanish|learning French|learning Japanese|learning languages':
        'What was the first phrase you learned?|Do you get much chance to practise speaking?',
    'pottery|knitting|ceramics|crafts|woodwork|woodworking|crochet|origami|making jewellery':
        'What are you making at the moment?|What’s something you’d like to make next?',
}
PAIRS = {k:v.split('|') for keys,v in TOPICS.items() for k in keys.split('|')}
TRAIN = sorted(set(ACTS) | set(PAIRS) | set(
    'ocean life|ceramic glazing|clouds|drawing portraits|skateboarding|making bread|pottery wheels|robotics|beekeeping|maps|bushwalking|surfing|marine life|caves|windsurfing|old radios|mushrooms|trees|rock pools|watching storms|canoeing|geography|puzzles|sailing|languages|indoor plants|bicycles|castles|waterfalls|deep sea fish|trains|mosaics|ancient cities|bonsai|camping|trivia|rowing|flying drones|butterflies|comics|fossils|puzzle games|clay modelling|gardening books|building furniture|logic puzzles|winter sports|space travel|collecting shells|campfires|baking biscuits|hockey|animation|scuba diving|printing|short stories|windsurfing|submarines|model cars|ballet|geology|bird songs|juggling|cartography|coral reefs|digital art|meteorology|making maps|mountain climbing|sewing|martial arts|coastal walks|ceramic art|table tennis|computers'.split('|')))
DEV = 'making stained glass|railway history|climbing trees|paper sculpture|ancient coins|volcanic rocks|repairing watches|brewing tea|city planning|river boats|coastal birds|wood carving|making puppets|desert plants|hand lettering|winter swimming|urban design|aquariums|mountain trails|designing puzzles|street food|silent films'.split('|')
assert set(DEV).isdisjoint(TRAIN)

def conversations(r,dev,n):
    p=r.choice
    interests=DEV if dev else TRAIN
    def vocal(s):
        if r.random()<.45:s=s.replace('’',"'")
        if r.random()<.17:s=s[0].lower()+s[1:]
        if r.random()<.12:s=s.rstrip('.?!')
        return s
    def interest(t):
        idx=r.randrange(7)
        q=['I love {}.', 'I’ve been getting into {}.', 'I really enjoy {}.', 'I’m interested in {}.',
           'I like {}.', 'I’ve been learning about {}.', 'I’m a big fan of {}.'][idx]
        if dev:q=['{} is something I love.', 'Lately I’ve taken up {}.', 'I quite enjoy {}.',
                  'I’m curious about {}.', 'One thing I like is {}.', 'I recently started learning about {}.',
                  'I’m keen on {}.'][idx]
        elif r.random()<.33:
            q=p(['I’m really into {}.', 'I’ve taken up {}.', 'I enjoy {}!', 'I’ve been trying {}.',
                 'I got into {} recently.', 'I’m fascinated by {}.', 'I’m fond of {}.', 'I spend my weekends on {}.',
                 'My hobby is {}.', 'I’m getting into {}.', 'I’m into {}.', 'I just discovered {}.'])
        answers=['What first drew you to {}?', 'How are you finding {} so far?',
                 'What’s your favourite part of {}?', 'What sparked your interest in {}?',
                 'How did you get into {}?', 'What have you discovered about {} so far?',
                 'What got you hooked on {}?']
        # Specific questions are grounded in activity categories. For a new
        # interest the writer has to copy the words from the conversation.
        a=PAIRS[t][idx%2] if t in PAIRS else answers[idx].format(t)
        return vocal(q.format(t)),a
    def welcome():
        q,a=p([('Hi','Hi! How’s it going?'),('Hey','Hey! How’s your day going?'),
               ('G’day mate','G’day! How are things?'),('Hello','Hello! What’s on your mind?'),
               ('Hey there','Hey there! What have you been up to?'),('Heya','Hey! How are you going?'),
               ('Morning','Morning! How’s your day looking?'),('Yo','Hey! What’s up?'),
               ('How’s it going?','I’m here and ready for a chat. How are things with you?'),
               ('Can we talk?','Of course. What’s on your mind?'),('Are you there?','I’m here. What’s up?'),
               ('Hey, how are you?','Hey! I’m here and happy to chat. How are you?')])
        return vocal(q+p(['','!',' :)',''])) if '?' not in q else vocal(q),a
    for _ in range(n):
        t,u,v=r.sample(interests,3)
        h=[welcome()] if r.random()<.63 else []
        if r.random()<.25:h.append(interest(v))
        kind=r.randrange(24)
        if kind==0:
            yield 'hello',[],*welcome()
            continue
        a,b=interest(t)
        if kind<6:
            yield 'interest',h,a,b
            continue
        h.append((a,b))
        if kind<9:
            ix=r.randrange(4)
            q=['Can we talk about {} instead?','Let’s talk about {}.','Can we switch to {}?','How about {} instead?'][ix]
            if dev:q=p(['I’d rather discuss {} now.','Let’s move on to {} instead.','Can we chat about {} for a bit?'])
            elif r.random()<.34:q=p(['Actually, let’s talk about {} instead.', 'What about {}?', 'Can we chat about {}?',
                                     'Let’s change the subject to {}.', 'I’d like to talk about {}.','Let’s talk about {} instead.'])
            follow=['What interests you most about {}?', 'What comes to mind when you think about {}?',
                    'What got you curious about {}?', 'Where would you like to start with {}?'][ix]
            reply='Sure! '+(p(PAIRS[u]) if u in PAIRS else follow.format(u))
            yield 'switch',h,vocal(q.format(u)),reply
        elif kind<13:
            step=p([
                ('I just started.', 'What would you like to try first?'),
                ('I’m still learning.', 'Is there a part of {} you’d like to get better at?'),
                ('It’s harder than I expected.', 'What’s been the trickiest part of {} so far?'),
                ('It helps me relax.', 'It sounds like {} gives you a chance to unwind.'),
                ('It clears my head.', 'A bit of time for {} sounds like a good way to switch off.'),
                ('I’m not very good at it yet.', 'It takes time. What would you like to improve?'),
                ('Only on weekends.', 'How do you like to spend that time?'),
                ('Usually with friends.', 'How did you all get started with {}?'),
                ('Mostly by myself.', 'What do you enjoy about having that time to yourself?'),
                ('I don’t have much time for it.', 'What tends to get in the way?'),
                ('I’ve been doing it for years.', 'How has your interest in {} changed over the years?'),
                ('It’s just for fun.', 'That sounds like a good reason to keep going.'),
                ('I finally finished my first project!', 'That’s exciting! What did you make?'),
                ('I made a mistake.', 'That sounds frustrating. What happened?'),
                ('It didn’t go well.', 'I’m sorry to hear that. What went wrong?'),
                ('I’m a beginner.', 'What would you like to learn first about {}?'),
                ('It makes me happy.', 'What’s a favourite memory you have of {}?'),
                ('I watch videos.', 'Have you found any that really helped with {}?'),
                ('I took a class.', 'What was the most useful thing you learned?'),
                ('What about you?', 'I don’t have hobbies myself, but I’m happy to talk about {}.'),
                ('Do you like it too?', 'I haven’t tried {} myself. What would you show a beginner?'),
                ('None of that really.', 'I misunderstood. What did you have in mind?')])
            yield 'follow',h,vocal(step[0]),step[1].format(t)
        elif kind<16:
            person=p('aunt neighbour friend dad mum uncle brother sister teacher grandfather grandmother cousin partner'.split())
            q=p(['My {} got me into it.','My {} introduced me to it.', 'My {} taught me.', 'It was my {}.'])
            response=f'Do you still share your interest in {t} with your {person}?'
            if kind==13:
                yield 'family',h,vocal(q.format(person)),response
            else:
                h.append((vocal(q.format(person)),response))
                message,reply=p([('Sometimes, when we have time.', 'What do you enjoy most about that time together?'),
                    ('Yes, every weekend.', 'That sounds like a lovely tradition.'),
                    ('Not any more.', 'Do you miss sharing that with your {}?'),
                    ('Who introduced me to it?', 'You said it was your {}.'),
                    ('Yes, we do.', 'What do you two like to do together?')])
                yield 'continue',h,vocal(message),reply.format(person)
        elif kind<20:
            distractor=interest(u)
            recap=p(['What were we talking about?','Do you remember our topic?', 'What was the topic?',
                     'What did I mention?', 'What did I just bring up?', 'What was I talking about?'])
            if kind==16:
                h.append(distractor)
                recap=p(['What did I mention before that?', 'What was the first topic?', 'What was my earlier interest?'])
                h=h[-2:]
            elif kind==17:
                h.append(distractor)
                t=u
            elif kind==18:
                h.extend([distractor,('Let’s get back to that.', 'Of course.')])
                recap=a+'\n'+p(['What was my first topic?','What were we discussing earlier?', 'What did I mention before that?'])
            else:
                h.extend([('I’m just starting out.', 'How are you finding it?'),('Pretty good!', 'That’s good to hear.')])
            yield 'recap',h,recap,f'We were talking about {t}.'
        else:
            q,reply=p([
                ('I’ve had a long day.', 'Sounds tiring. How are you feeling now?'),
                ('I finally got it working!', 'That must feel good! What did the trick?'),
                ('I’m taking a break.', 'Enjoy the break. We can pick this up whenever you like.'),
                ('I’m having a rough day.', 'I’m sorry it’s been rough. Would you like to talk about it?'),
                ('I had a good day.', 'I’m glad to hear that. What was the best part?'),
                ('I feel a little stuck.', 'What part feels hardest right now?'),
                ('I just want to vent.', 'I’m listening. Take your time.'),
                ('No advice please.', 'Of course. I’ll just listen.'),
                ('Can you stop asking questions?', 'Of course. I’ll let you lead.'),
                ('Just listen.', 'I’m listening. Go ahead.'),
                ('I’d rather not talk about it.', 'That’s okay. We can leave it there.'),
                ('Never mind.', 'No problem.'),
                ('Thanks for listening.', 'You’re welcome. Thanks for sharing that with me.'),
                ('Cheers mate!', 'Cheers! Happy to chat.'),
                ('Thanks heaps!', 'You’re welcome!'),
                ('What do you mean?', 'I was asking about your experience with {}.'),
                ('Let’s change the subject.', 'Of course. What’s on your mind?'),
                ('Gotta go.', 'Take care! Thanks for chatting.'),
                ('Talk later.', 'See you later!'),
                ('Goodnight!', 'Goodnight! Sleep well.')])
            if kind==20:h=[]
            yield 'tone',h,vocal(q),reply.format(t) if h else (reply if '{}' not in reply else 'Which part should I explain?')


# Alternate assertions, questions, and the canonical supporting sentence.
SCENES={
    'city':('is based in @|calls @ home|resides in @|has settled in @|now lives in @|is living in @',
            'Where is # based?|Which city does # call home?|Where has # settled?|What town is # living in?|Where is home for #?|Which city is # in these days?',
            'lives in @'),
    'pet':('owns a @|has a pet @|looks after a @|keeps a @',
           'Which animal does # keep?|What sort of pet has # got?|Which animal belongs to #?|What does # have as a pet?',
           'has a @'),
    'job':('is a @|earns a living as a @|is employed as a @|works as a @',
           'What line of work is # in?|How does # earn a living?|What is #’s occupation?|What does # do for a living?',
           'works as a @'),
    'instrument':('plays the @|practises the @|is learning the @',
                  'Which instrument is # learning?|What can # play?|What instrument does # practise?|What does # play?',
                  'plays the @'),
    'hobby':('is into @|likes @|is fond of @|loves @|enjoys @|is keen on @',
             'What does # like doing?|What is # into?|What does # do in their spare time?|What does # like to do for fun?',
             'enjoys @'),
    'friend':('is friends with @|is a friend of @|has a friend called @',
              'Who is a friend of #?|Who is # friends with?|What is the name of #’s friend?',
              'is friends with @')
}

def facts(r,dev,n):
    p=r.choice
    people=NAMES if not dev else 'Emlyn Vinley Kathrin Manon Floyd Alysen Suzi Lainey Theodora Franklin Zennor Bernice Margot Silvio Raine'.split()
    def fill(text,x):
        return text.replace(' a @',' an @' if x[0] in 'aeiou' else ' a @').replace('@',x)
    def make(who,k,value,personal=False):
        forms,queries,normal=SCENES[k]
        src=p(forms.split('|'))
        q=p(queries.split('|'))
        if personal:
            src='I '+src.replace('is ','am ').replace('has ','have ').replace('calls ','call ').replace('works ','work ').replace('earns ','earn ').replace('owns ','own ').replace('looks ','look ').replace('keeps ','keep ').replace('plays ','play ').replace('practises ','practise ').replace('likes ','like ').replace('loves ','love ').replace('enjoys ','enjoy ').replace('lives ','live ').replace('resides ','reside ')
            normal={'city':'You live in @','hobby':'You like @','job':'You work as a @','pet':'You have a @','instrument':'You play the @','friend':'You are friends with @'}[k]
            q=q.replace('#’s','my').replace('is #','am I').replace('has #','have I').replace('does #','do I').replace('can #','can I').replace('their','my').replace('of #','of mine').replace('#','me')
        else:
            src=who+' '+src
            q=q.replace('#',who)
            normal=who+' '+normal
        if dev:q='Can you help me remember this? '+q
        elif r.random()<.6:q=p(['Quick question, ','Just to check, ','Hmm, ','Wait, ','Going back a bit, ','Remind me, ','Sorry, '])+q[0].lower()+q[1:]
        if r.random()<.45:q=q.replace('’',"'")
        return fill(src,value)+'.',q,fill(normal,value)+'.'
    for _ in range(n):
        k=p(list(SCENES)+['city','hobby','pet'])
        who,other,v,w=r.sample(people,4)
        if k!='friend':
            v,w=r.sample((HELD if dev else VALUES)[k],2)
        personal=r.random()<.36
        src,q,gold=make(who,k,v,personal)
        distract,_,second=make(other,k,w)
        h=[]
        rows=[src,distract]
        r.shuffle(rows)
        if r.random()<.65:h.append((p(['Hi','Hey!','Hello','hello mate']),p(['Hi there!', 'Hey! How are you doing?'])))
        if r.random()<.6:h.append((p(rows),p(ACK)))
        case=r.randrange(6)
        if case==0:
            yield 'reword',h,' '.join(rows)+'\n'+q,gold
        elif case==1:
            h.append((' '.join(rows),p(ACK)))
            yield 'paraphrase',h,q,gold
        else:
            if case==2:
                h.append((make(who,k,w,personal)[0],p(ACK)))
                h.append(('Correction. '+src,p(ACK)))
            if case==3:
                h.append((' '.join(rows),p(ACK)))
                h.append(('What about '+other+'?',second))
                q=p(['And ','What about ','How about '])+('me' if personal else who)+'?'
            if case>=4:
                h.extend((row,p(ACK)) for row in rows)
                for _ in range(r.randint(1,4)):
                    h.append(p([('I started a new project.', 'What are you working on?'),('Got a moment?', 'Of course.'),
                                ('I had a quiet afternoon.', 'How did you spend it?'),('I’m looking at my notes.', 'Take your time.'),
                                ('One more thing.', 'Go ahead.'),('Let’s go back a bit.', 'Sure. What would you like to revisit?')]))
                if not personal and r.random()<.3:q='Back to '+who+'. '+q
            yield ('revision','ellipsis','retained','retained')[case-2],h,gold+'\n'+q,gold

def generate(split='train',smoke=False):
    dev=split=='dev'
    r=random.Random(630098+int(dev))
    def size(n):
        return n//(500 if smoke else 50 if dev else 1)
    yield from conversations(r,dev,size(56500))
    yield from facts(r,dev,size(45000))
    # Keep a rehearsal sample from the previous tasks and a new set of old
    # graph problems with fresh seeds. No access to evaluation files.
    for k,h,q,a in prior(split,smoke):
        if k in ('new_topic','switch','listen','recap','interest','origin','beginner','signoff','return'):continue
        if r.random()<.43:yield 'prior/'+k,h,q,a
    for k,h,q,a in corpus(r,dev,size(30500)):
        yield 'proof/'+k,h,q,a
