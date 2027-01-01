"""Short contrastive conversations from the project's original topic examples.
The response label is an input to the writer and a target for the small policy.
"""
import sys
from pathlib import Path
sys.path.append(str(Path(__file__).resolve().parents[1]/'v68'))
from lessons68 import records
sys.path.append(str(Path(__file__).resolve().parents[1]/'v67'))
from conversation import TOPICS
tips={t:tip for t,done,q,tip in TOPICS}
tips.update({
    'pottery':'keep the clay centred while you shape it','sailing':'practise tying a knot on land',
    'my cat':'give the cat a quiet spot to hide','my dog':'teach the trick in short sessions',
    'the violin':'practise a slow scale','bread':'let the dough rest before shaping it',
    'puzzles':'sort out the edge pieces first','books':'start with a short chapter','walking':'choose a nearby park',
    'tea':'try a shorter steep','yoga':'start with a familiar pose','fishing':'ask a local about good spots'})
def pick(r,s):return r.choice(s.split('|'))
def topic(t):return t.replace('my ','your ')
def lesson(r,label):
    p=r.choice
    t,obj,opening,win,miss=p(records)
    alt=p([e for e in records if e[0]!=t])
    lead=pick(r,'I’ve been doing some|I’m getting into|I started with|I’m learning about|I’m interested in|I’m working on|I keep coming back to|I’m trying|I’ve taken up|We were talking about|Anyway, back to|Can we talk about|I’m keen on|I was telling you about')
    first=lead+' '+t+pick(r,'.|!| this month.| again.| at the moment.| with a friend.| on weekends.| lately.')
    q=first
    h=p([[],[('Hi there!','Hey! What’s up?')],[('Can we talk about '+alt[0]+'?',alt[2])],[('Today was a bit much.','I’m here. Take your time.')]])
    start=(first,opening)
    name=topic(t)
    if label in ('happy','sad'):
        good=label=='happy'
        h+=[start]
        if r.random()<.55:h+=[('I tried '+obj+' this time.',p(['How did it go?','What happened?','How did that turn out?']))]
        q=(pick(r,'I finally got it!|It turned out so well!|I actually managed it.|That went better than I expected.|Something went right at last.|It worked on the first try!|I did it!|I pulled it off!|It came together today.|I got a lovely surprise.|I think I nailed it.') if good else
           pick(r,'It all went wrong.|I tried again and it fell apart.|I couldn’t get it right.|I made a mess of it.|It’s been one thing after another.|It didn’t turn out well.|I hit a wall today.|I got stuck again.|The whole thing flopped.|I have to start over.'))
        q+=' '+(pick(r,'I’m proud of myself.|I’m thrilled!|I feel great.|I’m grinning.|I’m really pleased.|What a relief!|I’m so happy.|I can’t stop smiling.') if good else
                 pick(r,'It’s frustrating.|I’m disappointed.|I’m feeling pretty low.|I’m so annoyed.|It’s getting me down.|I feel awful.|I’m gutted.|That was rough.'))
        words=pick(r,'That’s great!|You did it!|Nice work!|That must feel good.|That’s exciting!|Well done!|I’m glad it worked out.') if good else pick(r,'That sounds frustrating.|That’s disappointing.|That’s rough.|I’m sorry it went that way.|What a letdown.|That sounds hard.')
        detail=win if good else miss
        if len(h)<2 or not h[-2]==start:
            detail=p(['What helped with '+name+'?','What went well with '+name+'?'] if good else ['Which part of '+name+' was hardest?','What went wrong with '+name+'?'])
        answer=p([words+' '+detail,words+' '+detail,words+' '+detail,words+' '+('It feels good to make progress with ' if good else 'It can be hard to keep going with ')+name+'.'])
    elif label=='ask':
        h+=[start]
        q=pick(r,'Ask me something about it.|What would you like to know?|You can ask now.|I’d like a question this time.|Could you ask one thing?|Ask away.|I’d be happy to answer something.|What are you curious about?|Let’s have a question.|A follow-up would be nice.|Can you ask me about that?|Go on, ask a question.|No tips, just a question please.|Forget the advice and ask me something.')
        if r.random()<.45:
            h=h[:-1]
            q=pick(r,'Could you ask me about|What would you like to know about|Ask me a question on|I’d love a question about|Can you ask me something about|One question please about|Please ask about')+' '+t+pick(r,'?| today?| please.| for a change.| now?')
        elif r.random()<.3:h+=[('Let me talk for a moment.','Sure, I’m listening.')]
        answer=p([opening,'What do you like most about '+name+'?', 'What got you interested in '+name+'?', 'How did you get started with '+name+'?', 'What’s been the hardest part of '+name+'?', 'Where would you like to go next with '+name+'?'])
        if h and h[-1][1]==answer:answer='What surprised you about '+name+'?'
    elif label=='suggest':
        h+=[start]
        if r.random()<.25:h+=[('I’d like to vent for now.','Of course. Go ahead.')]
        q=pick(r,'One practical suggestion, please.|Can you give me one idea?|Just one tip.|What should I try first?|How could I get started?|I’m ready for a tip now.|Give me a single suggestion.|What would you recommend?|Could I have some advice?|Is there a small step I could take?|Maybe a pointer this time?|What can I do differently?|Can you suggest something simple?|Just an idea, no questions.|I’d welcome one piece of advice.|What’s a good way to begin?')
        if r.random()<.48:
            h=h[:1] if len(h)>1 else []
            q=first+' '+q
        tip=tips.get(t,'try one small part at a time')
        answer=p(['For '+name+', '+tip+'.','With '+name+', '+tip+'.','For '+name+', '+tip+'.',tip[0].upper()+tip[1:]+'.'])
    elif label=='listen':
        h+=[start]
        q=pick(r,'Just listen for a bit.|No questions or suggestions, please.|Let me finish.|Please don’t try to fix anything.|Can I talk without getting advice?|I need a minute to vent.|Don’t ask me anything right now.|Let me get this out first.|I don’t need answers yet.|Will you just hear me out?|I only want to be heard.|No tips, no follow-up.|Just give me a little space.|Hold the advice for now.|I’m still talking, okay?|Just a little sympathy, please.')
        if r.random()<.5:q=p(['That was hard. ','I’m so tired. ',first+' ','It’s a long story. ','There’s more. '])+q
        if r.random()<.3:h+=[('I need to vent.',p(['I’m here.','I’m listening.','Take your time.']))]
        answer=pick(r,'Take your time.|Go on, I’m listening.|Of course. I’ll let you finish.|I hear you.|Sure. I’m all ears.|I’m here. Go ahead.|I’ll listen.|You can take your time.|Of course. No pressure.|I’m with you.|Go ahead.|That’s okay. I’m listening.')
        if h[-1][1]==answer:answer='Of course. Take your time.'
    elif label=='greet':
        h=[(first,opening),(p(['I’ll come back later.','I have to run.','Bye!']),'See you!')]
        q=pick(r,'Hey|Hey there|Hi|Hello|Hiya|Hi again|Howdy|Good morning|Hey you|G’day|Morning|Hello again')+pick(r,'!| :)| there!|, how’s it going?|, you around?|, can we chat?|, how are things?|, good to see you.|, what’s up?|, how are you doing?')
        answer=pick(r,'Hey! How’s it going?|Hi! What’s on your mind?|Hey there! How’s your day been?|Hello! Good to hear from you.|Hey! What’s up?|Hi! How are you doing?')
    elif label=='close':
        h+=[start]
        q=pick(r,'Gotta go|I’ll head out|Time for me to leave|Thanks, bye|See you later|Catch you tomorrow|I’m off now|That’s all for today|Talk soon|I’d better get going|I have to run|I should go|Goodnight|Bye for now|Thanks for the chat')+pick(r,'.|!| then.|, thanks.| :)')
        answer=pick(r,'Take care!|See you later!|Bye for now!|It was nice chatting. Take care!|Talk soon!|Thanks for chatting. Bye!')
    else:
        answer=p([opening,opening,'How are you getting on with '+name+'?', 'What first drew you to '+name+'?', 'What do you enjoy about '+name+'?'])
        if r.random()<.35:
            h+=[start];q='I tried '+obj+pick(r,' yesterday.| for the first time.| over the weekend.| this morning.| with a friend.| last night.')
            answer=win
    return h,q,answer
