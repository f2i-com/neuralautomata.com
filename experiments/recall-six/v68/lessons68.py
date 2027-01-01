"""Original conversations and evidence exercises. No evaluator imports."""
import unicodedata
# Topic, a concrete detail, neutral opener, success follow-up, setback follow-up.
records=[s.split('|') for s in """bread|a sourdough loaf|What kind of bread are you making?|How did the crust turn out?|Was the dough hard to handle?
guitar|a new riff|What do you like to play on guitar?|Which part of the riff clicked for you?|Is there a chord that keeps tripping you up?
photography|a nature photo|What do you like to photograph?|What made that photo stand out?|Was it hard to get the light right?
gardening|a patch of beans|What are you growing in the garden?|How are the plants coming along?|Have the plants had trouble getting started?
piano|a short tune|What have you been playing on the piano?|How does the tune sound now?|Is it the timing or the notes that feel tricky?
knitting|a woolly scarf|What are you knitting?|What colours did you pick for the scarf?|Was there a tricky bit in the pattern?
my bike|a loose chain|What have you been working on with the bike?|How does the bike feel on the road?|Which part of the bike is giving you trouble?
painting|a landscape|What do you like to paint?|Which part of the painting do you like best?|Is there a colour you’re having trouble with?
cooking|a pot of soup|What do you enjoy cooking?|How did the soup taste?|What would you change about the recipe?
singing|a song|What sort of music do you like to sing?|How did it feel to sing it all the way through?|Is there a note that’s hard to reach?
swimming|a new stroke|Do you usually swim indoors or outside?|How did your swim feel?|Is it the breathing or the movement that feels tricky?
music|a recording|What kind of music are you into?|What did you like about the recording?|What do you wish sounded different?
drawing|a pencil portrait|What do you like to draw?|Who did you draw?|Which part of the portrait was the hardest?
running|a new route|Where do you usually run?|How did you feel after the run?|Was the pace hard to keep up?
dancing|a routine|What kind of dance do you enjoy?|Which step was your favourite?|Which step is giving you trouble?
books|a mystery novel|What are you reading at the moment?|Did the ending surprise you?|What’s making it hard to keep reading?
hiking|a forest trail|What kind of trails do you like?|What was the view like on the trail?|Was the trail harder than you expected?
baking|a lemon cake|What do you like to bake?|How did the cake taste?|Did the cake come out the way you hoped?
writing|a story|What are you writing about?|Who is your favourite character?|Is there a part of the story you’re stuck on?
tennis|a serve|Who do you usually play tennis with?|What helped with your serve?|Which part of your serve feels awkward?
my dog|a trick|What’s your dog like?|How did your dog learn the trick?|Is there something your dog finds distracting?
pottery|a bowl|What would you like to make in clay?|How did the bowl turn out?|Was it hard to get the shape right?
sailing|a boat trip|Where do you like to sail?|What was the water like?|Was it hard to steer in that wind?
sewing|a jacket|What have you been sewing?|How does the jacket fit?|Was the fabric tricky to work with?
walking|a walk along the river|Where do you like to walk?|What caught your eye on the walk?|What made the walk difficult?
film|a short film|What kind of films are you into?|What was your favourite scene?|Which scene felt off to you?
birdwatching|a new bird|Where do you watch birds?|What was the bird like?|Did the bird move out of sight?
puzzles|a jigsaw|What kind of puzzles are you into?|What did the picture turn out to be?|Are there a lot of similar pieces?
my cat|a new toy|What’s your cat like?|How did your cat react?|Was your cat interested in the toy?
drums|a rhythm|What do you like to play on the drums?|How does the rhythm sound now?|Is it hard to keep the beat steady?
woodwork|a shelf|What are you building?|Where will the shelf go?|Was the wood difficult to cut?
tea|a new blend|What sort of tea do you like?|How did the tea taste?|Was the flavour too strong?
yoga|a pose|What do you enjoy about yoga?|How did you feel afterwards?|What part of the pose felt tricky?
camping|a trip|Where do you like to camp?|What was the campsite like?|What went wrong on the trip?
fishing|a river|Where do you like to fish?|What was the river like?|How were the conditions at the river?
the violin|a piece of music|How long have you played the violin?|What’s your favourite part of the piece?|Which passage is giving you trouble?""".splitlines()]
def opt(r,a):return r.choice(a.split('|'))
def cue(action,q):return '['+action+']\n'+q if action else q
def dialogues(r,group):
    p=r.choice
    (topic,obj,opening,win,miss),(other,obj2,start,win2,miss2),(third,*_)=r.sample(records,3)
    hello=(opt(r,'Hey!|Hi there.|Good morning.|Hi, can we chat?|Hey again.|Hiya!'),opt(r,'Hi! What’s up?|Hey!|How’s your day going?|What’s on your mind?'))
    def intro(t):
        return opt(r,'I want to talk about|I’ve been spending more time on|Lately I’m into|I just started with|I’m getting into|I’ve been busy with|I’ve decided to try|I finally got around to|I’ve been thinking about|My new hobby is|The thing on my mind is')+' '+t+opt(r,'.|!| lately.| this week.| these days.')
    q=intro(topic)
    h=p([[],[hello],[(intro(third),'How is that going?'),('Let’s change the subject.','Sure.')]])
    if group=='introduce':
        h+=p([[],[],[(intro(other),start)]])
        act=p(['','','','','','switch','acknowledge'])
        return h,cue(act,q),p([opening,opening,'What got you interested in '+topic+'?', 'How’s '+topic+' been going?', 'What do you enjoy most about '+topic+'?'])
    if group=='callback':
        # Ground the request in different prior subjects. Let the source prefix,
        # not a fixed turn offset, pick the requested one.
        h+=[(q,opening),('I gave it a try yesterday.','How did it go?'),('Let’s talk about '+other+' now.',start)]
        past=p([True,False])
        preference=p([True,False])
        name=topic if past else other
        if preference:
            h=[('I like '+topic+'.','Thanks for sharing.'),('I’m more into '+other+' now.','Okay.')]
            line='You '+('used to like ' if past else 'like ')+name+'.'
            ask=opt(r,'What did I like before?|What used to be my favourite?|What did I like first?') if past else opt(r,'What do I enjoy now?|What do I like these days?|What do I like?')
        else:
            line='You mentioned '+name+'.'
            ask=opt(r,'What was our first topic?|What did I bring up earlier?|Where did we start?|What was I interested in at the start?') if past else opt(r,'What are we talking about now?|What was my last topic?|What did I change the subject to?')
        if r.random()<.32:
            ask='Ask me about '+('the first topic.' if past else 'the current topic.')
            return h,line+'\n'+ask,'What do you enjoy about '+name+'?'
        return h,line+'\n'+ask,line
    h.append((q,opening))
    if group=='switch':
        change=opt(r,'Something else. I’m into|Now I want to discuss|Actually, can we chat about|Could we talk about|Anyway, let’s move on to|Forget that, I’d rather discuss|Can we talk about|Here’s a new subject,')+' '+other+opt(r,'?|.| instead?| now.')
        return h,cue(p(['switch','switch','','','acknowledge']),change),p([start,start,'What interests you about '+other+'?','How did you get into '+other+'?'])
    if group=='invite':
        h.append(('Give me a moment to finish.','Sure, take your time.'))
        ask=opt(r,'Ask me a question about|You can ask me about|I’d like a question about|Please ask about')+' '+topic+opt(r,', no suggestions.| but don’t give advice.| without offering advice.|. No tips, please.|, no advice.|. I don’t need any tips.')
        return h,cue(p(['listen','listen','ask','']),ask),p([opening,'What do you like most about '+topic+'?','How is '+topic+' going now?'])
    if group=='listening':
        ask=opt(r,'I need a moment, just listen.|Wait, don’t ask anything yet.|Please, no questions right now.|I just need to talk.|I need to let this out.|I don’t want tips or questions.|I’m not finished yet.|I only want you to listen.')
        return h,cue(p(['listen','listen','','']),ask),opt(r,'Take your time. I’m listening.|Of course. Go ahead.|I hear you. Go on.|I’m here with you.|Go ahead. I won’t interrupt.')
    if group=='detail':
        ask=opt(r,'I’ve been working on|Today it was|I spent the morning on|I was thinking of|Yesterday I tried|I had a go at')+' '+obj+'.'
        return h,ask,p([win,'How did that go?','What did you think of it?','What did you enjoy about it?'])
    h.append((p(['It’s about '+obj+'.','I tried something new.','I was practising yesterday.','I’ve been at it for a while.','I got back to it after a break.']),opt(r,'How did it go?|How did that work out?|What happened next?|How are you finding it?')))
    if group=='noRepeat':
        a,b=r.sample([opening,win,'What have you been trying lately?','What got you interested in '+topic+'?','What do you enjoy most about '+topic+'?','What would you like to try next?'],2)
        h[-1]=(h[-1][0],a)
        q=opt(r,'Can you ask me a different question?|You already asked that. Ask something else.|We covered that, another question please.|Something else about ' +topic+' please.|Could you ask a new question?|Ask a different one this time.')
        return h,cue(p(['','ask']),q),b
    if group=='low':
        ask=opt(r,'It didn’t work out.|I’m disappointed with how it turned out.|I’m getting frustrated.|I can’t seem to get it right.|That was harder than I thought.|I feel stuck.|I still can’t do it.|I’m worried I’ve messed it up.|I made a mess of it.|I’m unhappy about the result.|It’s been a struggle.|I’m feeling discouraged.|That didn’t go well.|I’ve had a terrible time with it.|I had to start again.')
        reply=opt(r,'That sounds frustrating.|That sounds tough.|I’m sorry it went that way.|That’s disappointing.|That’s rough.|I’m sorry to hear that.')+' '+p([miss,miss,'What happened?','Do you want to talk about it?','What part was the hardest?'])
    elif group=='high':
        ask=opt(r,'I did it!|I’m so pleased with it!|It worked out beautifully.|I managed it at last!|I got it right in the end!|I’m thrilled with how it turned out.|I’m really proud of myself.|It finally clicked!|I feel great about it.|That was a win!|It went better than I expected.|It turned out really well.|I was surprised how well it went.|That was exciting.|I’m happy with the result.')
        reply=opt(r,'That’s great!|Well done!|Nice work!|That must feel good.|I’m glad it worked out.|That’s exciting!')+' '+p([win,win,'What helped it click?','What was the best part?','What are you most proud of?'])
    else:raise ValueError(group)
    if r.random()<.4:ask=topic[:1].upper()+topic[1:]+' update. '+ask
    if r.random()<.2:
        ask+=' No questions, please.'
        reply=reply.split('?')[0].split('. ')[0].split('! ')[0].rstrip('!.')+'.'
    return h,cue(p(['','','','acknowledge']),ask),reply

def lexical(r):
    a=r.choice('Adr Aim Ér Ín Ath Ag Aur Ael Ana Ber Cla Chr Cé Dom Dav Dé Ele El Es Fél Fid Fr Ga Gi Gil Hé Il Ir Inés Jo Ju Ka Ká Leo Lé Luc Ma Mar Mél Nél Or Ós Od Pér Ra Rém Ré Ros Sof St Syl Thé Úr Val Ví Wil Yan Zo'.split())
    b=r.choice('a á án ío ía é e ea éa ene ère iya ena čka ik er ène ine öne ette an ias im ina io illa ić řa io ję ja lia ló lóne lya leïne lé na née né nès na no os rie ría rna son tta o úna una y ya øva ša üla zia'.split())
    return unicodedata.normalize('NFC',a+b)
def place(r):
    if r.random()<.4:return r.choice('Oslo Napier Darwin Málaga Québec Limoges Paris Austin Aachen Valencia Auckland Mâcon Boston Rome Milan Havana Nairobi Aarhus Łódź Brno Trondheim Belém Lisbon Perth Warsaw Graz Lund Nagoya Kyoto Antalya Bern Melbourne Toowoomba Wellington'.split())
    return r.choice('Öst Mar Glen Grand Ar Áv Lüne Grün Pen Schön Hü Al Gal Nant Län Kår Río Söl Fres Lau Cad Kir Ny Oka Mont Berg Pór'.split())+r.choice('field ford öra vík ville port burg berg gárd dorf dale ton more well water bourg óva haven ina land stead stone ét ria sted'.split())
def exact(r,kind):
    p=r.choice
    while True:
        n,m,b,c=[lexical(r) for _ in range(4)]
        x,y,z=[place(r) for _ in range(3)]
        if len({n,m,b,c})==4 and len({x,y,z})==3:break
    self_claim=p(['I live in '+z+'.',m+' lives in '+y+'.',m+' is from '+z+'.'])
    h=[(self_claim,p(['Okay.','Got it.','Thanks for telling me.']))]
    answer=n+' lives in '+x+'.'
    if kind=='greet':
        ask=p(['Hey','Hi','Hiya','Hey there','Hello','Hello again','Yo','Hi there','Good evening','Hey mate','Good morning','Hi again'])+p(['! ','. ', ', ',' '])+p(['How’s it going?','How are you doing?','How are things?','How have you been?','What’s up?','how are you?','How is your day going?','How are you?','How’s your day?','Can we chat?'])
        return p([[],h]),ask,p(['Hi! How’s your day going?','Hey! I’m here and ready to chat. How are you?','Hey! What’s on your mind?','Hello! How have you been?'])
    if kind=='leave':
        msg=p(['I live in '+x+'.',answer,'Actually, '+answer,'My name is '+n+'.'])
        if r.random()<.5:
            q=msg+' '+opt(r,'Bye for now!|That’s all. Bye!|Time to head off.|I should go now.|See you soon.|I have to run, bye.|I’ll talk to you later.|Take care!|I’m heading out now.')
            return h,cue(p(['close','close','','acknowledge']),q),opt(r,'Thanks for letting me know. Take care!|Got it. See you later!|Okay, bye for now!|Thanks for the update. Bye!')
        return h,msg,opt(r,'Got it.|Thanks for letting me know.|Thanks for sharing that.|Okay.|Thanks for the update.')
    links=[b,c,m,n][-r.randint(2,4):]
    path=[u+' is friends with '+v+'.' for u,v in zip(links,links[1:])]
    if kind=='copy' and r.random()<.3:path=[];links=[n]
    if kind=='friend':
        path=path[-2:];links=links[-3:]
    chain=links[0]+"'s friend"*(len(path)+int(kind=='friend'))
    question=p(['Where does '+chain+' live?', 'What is '+chain+"'s city?", 'Which city does '+chain+' live in?'])
    if kind=='copy':
        f=p([answer,answer,answer,' '.join(path+[answer])])
        reply=answer
        if r.random()<.5:path.append(answer)
    else:
        f='Missing '+kind+' for '+n+'.'
        reply='Where does '+n+' live?' if kind=='city' else 'Who is '+n+'’s friend?'
        h=[('I live in '+z+'.','Okay.')]
    h+=[(s,p(['Okay.','Thanks for telling me.','All right.'])) for s in path]
    if r.random()<.5:h+=[(p(['I’ve been out all afternoon.','I went to '+z+' today.','My next trip might be to '+z+'.','I have a new camera.']),p(['How did it go?','Tell me more.']))]
    return p([[],h,h,h[-2:]]),f+'\n'+question,reply
