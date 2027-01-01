"""Author long dialogues independently of the evaluator and retrieval implementation.
Each tuple is (user message, assistant reply, training family, optional writer cue).
"""
import sys
from pathlib import Path
sys.path.append(str(Path(__file__).resolve().parent.parent/'v70'))
from lessons70 import SCENES, Scene

EXTRA="""printmaking|a linocut of a harbour|The first print came out crisp.|The ink left little blobs on the page.|Which part printed most clearly?|Where did the extra ink collect?|How did you choose the harbour view?|roll a thinner layer of ink onto the block|test the ink on scrap paper first
book repair|an old sketchbook|The loose pages are secure again.|The covers got out of line.|How does it feel to use it again?|Did the cover slip as you closed it?|Which pages were you hoping to keep?|line the edges up against a square before pressing|mark the top edge of each cover lightly in pencil
playing bass|a new bass line|I stayed in time with the drummer.|I lose the beat during the chorus.|What helped you find the pulse?|Where does the chorus start getting tricky?|What kind of groove are you after?|play the chorus against a slow click|clap the chorus rhythm before picking up the bass
illustration|a book cover|My characters look expressive.|I can't tell the characters apart from a distance.|How did you get their expressions right?|What looks similar when you stand back?|What sort of story is it for?|give each character a different silhouette|check the shapes at thumbnail size
bird photography|a photo of a finch|The eye came out perfectly sharp.|The bird is a blur in every picture.|Did the finch stay still for long?|What was the light like when you took the picture?|Where did you spot it?|try a faster shutter speed to freeze the bird's movement|photograph the bird while it is perched
photography|a set of twilight pictures|The lights reflected beautifully.|My pictures turn blurry as the light gets dim.|Which colours stood out?|Does the blur affect the entire picture?|What are you trying to photograph?|steady the camera on a tripod in low light|use the timer to avoid shaking the camera
pastry making|a tray of biscuits|The shapes stayed neat in the oven.|The pastry sticks to the rolling pin.|Did you use a cutter?|Is the pastry getting warm as you roll it?|Which shape are you making?|roll the pastry between sheets of baking paper|dust the rolling pin lightly with flour
bread making|a homemade loaf|The crust is just how I wanted it.|The dough clings to my fingers when I fold it.|What did you change about the bake?|How does the dough feel after a rest?|What kind of bread do you like?|wet your hands lightly before folding the dough|use a dough scraper to lift the sticky dough
watercolours|a river scene|The reflections look convincing.|The colours run into one another.|Which part of the reflection worked best?|Was the paper still damp?|What colours are in the water?|let one colour dry before adding the next|use a drier brush near the edges
game design|a card game|My friends wanted a second round.|The rules confuse new players.|Which part did they enjoy most?|Where do players start getting lost?|How many people can play?|show one sample turn before explaining the full rules|put a short reference card next to each player
learning Spanish|a café conversation|I ordered lunch without switching languages.|I forget words when I speak out loud.|What did you order?|Is it easier to remember them when you read?|Who do you practise with?|rehearse a short exchange aloud with a friend|keep a few useful phrases on a card
paddle boarding|a quiet morning on the water|I found a comfortable rhythm.|I keep drifting to one side.|What made the rhythm click?|Do you notice it on both sides?|What was the water like?|alternate your paddle strokes evenly on both sides|keep the paddle close to the board
paper craft|a paper lantern|The lantern folds flat.|My folds are always crooked.|How did you get it to fold up?|Do the corners line up at the start?|Where will you put it?|match the corners before pressing the fold|use a ruler to guide the crease
film photography|a black and white portrait|The contrast turned out well.|The shadows hid half the face.|How did you light the portrait?|Where was the light coming from?|What mood did you want?|bounce light onto the shadow side with a white card|turn the subject slightly towards the window
map drawing|a map of my neighbourhood|My friends recognised all the streets.|The labels cover the little streets.|Which landmarks did you include?|Which part of the map is busiest?|How did you choose the scale?|move the labels outside the crowded area with guide lines|shorten the street labels and add a key
learning violin|a short duet|I played the whole duet in time.|My bow keeps bouncing on the strings.|How was it playing with someone else?|Does it happen on long notes too?|Which part are you playing?|try slower bow strokes on an open string|practise one long even stroke at a time
making jam|a jar of blackberry jam|The jam set just right.|The jam is much sweeter than I expected.|How did the berries taste?|Were the berries sweet to begin with?|What do you like to put it on?|pair the sweet jam with plain yoghurt|serve a smaller spoonful over unsweetened porridge
knitting|a striped scarf|The stripes line up now.|My stitch count keeps changing between rows.|Which colours did you pick?|What happens near the end of a row?|Who is the scarf for?|count the stitches at the end of each row|put a stitch marker at each edge
building models|a tiny station|The roof finally fits.|I glued the walls at an angle.|What made the roof fit in the end?|When did you notice the walls leaning?|How small is the station?|use a square to line up the walls before gluing|hold the pieces together with tape for a dry fit
making comics|a funny strip|The last panel got a laugh.|My speech bubbles hide the faces.|Which character got the laugh?|How much dialogue is in the panel?|Where does the story take place?|place the speech bubbles before drawing the faces|split a long speech across two panels
basketball|a free throw routine|I made six shots in a row.|Most of my shots fall short.|How did it feel when the sixth one went in?|How far from the hoop do you practise?|Do you have a favourite spot on the court?|practise closer to the hoop first|check whether your follow through stops early
making videos|a holiday film|The last cut feels smooth.|The music drowns out the voices.|What helped the edit flow?|Is it hard to hear every speaker?|Which part of the trip did you keep?|turn the music down under the dialogue|listen to a short clip with just the voices first
drawing|a pencil portrait|I got the eyes right.|My hand keeps smudging the pencil lines.|How did you draw the reflections?|Which part gets smudged first?|Who are you drawing?|rest your hand on a clean sheet of paper|work across the page away from your drawing hand
urban gardening|a balcony herb garden|I picked my first basil leaves.|The pots dry out before lunch.|What did you use the basil for?|How much morning sun do they get?|Which herbs did you choose?|move the pots into afternoon shade|try a larger pot that holds moisture longer""".splitlines()
ALL=SCENES+tuple(Scene(*s.split('|')) for s in EXTRA)
NAMES="Acorn Blossom Wattle Citrus Crane Spring Indigo Breeze Delta Echo Feather Lantern Juniper Peach Harbour Spark Meadow Cedar Dune Finch Wren Coral Quill Cove Pearl Fern Morning Island Ripple Vista Tulip Leaf Hill Bright Star Fox Drift River Stone Field Mist Pebble Fern Whisper Forest Silk Tulip Frost Sky Moon Petal Wave Pine Reef Rain Moss Night Compass Nest Cloud Sail Lake Blossom Coast Warm Aqua Frost Song Lark Light Gate Path Leaf Ridge Firefly Brook Coast Iris Sea Green Kite Bay Mist Garden Bridge Tide Silver Blue Gold Violet Orange Red White".split()
LOCATIONS="my kitchen table|the local library|the spare room|a little studio|my desk at home|a shared workspace|my neighbour’s place|my cousin’s house|the community centre|my living room".split('|')

def dialogue(r,n):
    assert 10<=n<=30
    pick=r.choice
    def say(s,**args):return pick(s.split('|')).format(**args)
    a,b=r.sample(ALL,2)
    while a.topic==b.topic:b=pick(ALL)
    def topic(s):return s.topic.replace('my ','your ')
    def cue(s,request='ask',force=False):
        if not force and r.random()<.62:return '['+request+']'
        return '['+request+']\nTopic: '+s.topic
    def ask(s):
        return say("How did you get into {t}?|What’s your favourite part of {t}?|What drew you to {t}?|What got you interested in {t}?|What would you like to try next with {t}?|What do you enjoy about {t}?|How long have you been working on {t}?|What first caught your attention about {t}?|Who introduced you to {t}?|What has surprised you about {t}?|What are you hoping to learn about {t}?|What do you look forward to most about {t}?|What made you want to start {t}?",t=topic(s))
    def suggest(s,other=False):
        idea=(s.idea,s.alternative)[opposite^other]
        return say("You could {i}.|One option is to {i}.|It might help to {i}.|You might {i}.|I’d {i}.|{c}.|{c}.|{c}.",i=idea,c=idea[0].upper()+idea[1:])
    def title():
        return pick(NAMES)+(' '+pick(NAMES) if r.random()<.43 else '')
    opposite=r.randrange(2)
    old,new=title(),title()
    while old==new:new=title()
    def named(x):return say("You called it {x}.|You named it {x}.|It’s called {x}.|The name is {x}.|You called it {x}.",x=x)
    def recall(s):
        return say("You mentioned {t}.|You were talking about {t}.|You mentioned {t}.|It was {t}.|We talked about {t}.",t=topic(s))
    person=pick(['sister','neighbour','old friend','brother','aunt','cousin','grandad','workmate','friend from school'])
    day=pick('Monday Tuesday Wednesday Thursday Friday Saturday Sunday'.split())
    # Complete dialogs are generated even when the eventual writer window
    # retains only a suffix. Cues use exactly the earlier subject or label.
    episodes=[]
    def add(u,y,k,c=''):episodes.append((u,y,k,c))
    intro=say("I wanted to chat about {t}.|I've recently got into {t}.|I’ve been spending time on {t}.|My latest interest is {t}.|I’m trying my hand at {t}.|I started {t} on {day}.|I’ve been getting into {t} lately.|I’ve picked up {t} as a hobby.|I gave {t} a go last week.|The thing I’m excited about is {t}.|I want to tell you about {t}.",t=a.topic,day=day)
    if n>=12:
        add(say("Hey, can I run something by you?|Hello! Fancy chatting for a little while?|Hi again, how are things going?|Hey, you around for a quick chat?|Hiya! How’s everything going?|Can we have a bit of a chat?|Hi, I’ve got some time to talk.|Hey there, could I tell you something?|Hey, I just got home.|Hi, how’s your afternoon going?"),
            say("Hey! What’s on your mind?|Hi! How’s your day going?|Hey, I’m here. What’s up?|Of course. What’s been happening?|Hi there! How are you doing?|Sure, I’m listening.|Hey! What’s new?"),'welcome','[greet]')
    add(intro,say("How’s {t} going?|What got you started with {t}?|How are you finding {t} so far?|What’s new with {t}?|I’d love to hear about it. How’s it going?|What have you been doing with {t}?",t=topic(a)),'start')
    if n>=13:
        add(say("My {p} suggested it.|I wanted something new to try in my spare time.|I saw my {p} doing it last month.|I'd been meaning to start for ages.|I was looking for something to do on weekends.|I started after talking to my {p}.",p=person),
            say("What did you try first?|How did the first attempt go?|What was it like getting started?|How has it been so far?|What are you working on at the moment?"),'motivation')
    good=r.random()<.52
    event=a.success if good else a.setback
    add(event,say("That sounds like a real win!|Sounds like your effort paid off.|That’s a lovely result.|I’m glad it worked out.|That must feel good!|Nice work. You sound pleased.") if good else say("That sounds frustrating.|It’s disappointing when that happens.|Ah, that’s a shame.|That’s a tricky one.|That must have been a letdown."),'reaction','[happy]' if good else '[sad]')
    askline=say("Could you ask a question about what I’ve been doing?|What would you ask about that hobby?|I’d love a question about the activity.|Can you ask me about my interest?|What else do you want to know about the hobby?|Ask me a question about it, please.|I feel like sharing more about this. What would you ask?|What do you wonder about my hobby?|Go on, ask about my hobby.|How about a question on {t}?|Ask me one about {t}.",t=a.topic)
    add(askline,ask(a),'topic_question',cue(a))
    add(say("I'm giving my project the name {x}.|I’ve called the project {x}.|My project goes by {x}.|I named this project {x}.|My project is called {x}.|I decided to call my project {x}.",x=old),
        say("What made you choose {x}?|How did you come up with {x}?|Is there a story behind {x}?|What inspired the name {x}?|I see. You’re calling it {x}.|What does {x} mean to you?",x=old),'name')
    if n>=14:
        add(say("What name did I give it again?|What did I call that project?|Can you tell me what I named it?|Do you remember my project’s title?"),named(old),'visible_label','Project: '+old if r.random()<.45 else '')
    if n>=15:
        add(say("I liked how it sounded at first.|My {p} came up with the idea.|It’s just a nickname for now.|I saw the word in an old book.|The name came to me on {day}.",p=person,day=day),
            say("Do you think you’ll keep it?|How do you feel about the name now?|Does the name still feel right?|Do you like how it sounds now?|Are you happy with that choice?"),'naming')
    add(say("I changed the name to {x}.|It’s {x} now. I changed my mind.|I’m calling it {x} from now on.|I changed my project’s name to {x}.|I switched from {o} to {x}.|Correction, the new title is {x}.|I decided on {x} instead of {o}.|I’ve renamed my project {x}.|Actually, I’m going with {x} instead.",x=new,o=old),
        say("Got it. It’s {x} now.|Thanks for the update. You’re calling it {x}.|Okay, the new name is {x}.|Got it, {x}.|I see. You changed it to {x}.|Thanks for clarifying. It’s {x}.",x=new),'update')
    if n>=16:
        add(say("What’s the updated project name?|What did I change the title to?|Which name am I using now?|What’s the project called these days?|What have I settled on calling it?"),named(new),'updated_label','Project: '+new if r.random()<.72 else '')
    add(say("Different subject. Let’s talk about {t}.|Now I want to talk about {t}.|Can we switch over to {t}?|On another note, I’m also into {t}.|Let’s leave that for now and talk about {t}.|I have something else to tell you about {t}.|New topic. I’m trying {t}.",t=b.topic),ask(b),'switch','[ask]')
    add(b.setback,pick([b.after_setback,"That sounds frustrating.","What have you tried so far?","Sorry, that’s disappointing.",b.after_setback]),'difficulty','[sad]' if r.random()<.35 else '')
    if n>=17:
        add(say("I just need to get that off my chest.|Can you listen without giving me pointers?|I don’t need solutions at the moment.|Let’s pause the questions for a second.|Wait, no ideas yet. I’d like to finish.|I’m not ready for advice just yet."),
            say("Of course. I’m listening.|Go ahead. I’ll listen.|Take your time.|I hear you. Go on.|That’s okay. I’m here.|No rush. I’m listening."),'listen','[listen]')
    add(say("Actually, what could I try next time?|One small idea would be helpful now.|I’m ready for a suggestion about it.|What would you suggest I do about that?|What’s one thing I could change?|Could I get a practical suggestion for {t}?|Do you have a single tip on {t}?|One suggestion for that problem would help.",t=b.topic),
        suggest(b),'advice','[suggest]'+(('\nEarlier: '+b.setback) if r.random()<.76 else ''))
    tail=[]
    def end(u,y,k,c=''):tail.append((u,y,k,c))
    if n>=18:
        end(say("What have we been talking about most recently?|What topic did we move on to?|What’s the other interest I brought up?|Which subject are we on at the moment?"),recall(b),'current','Topic: '+b.topic)
    if n>=11:
        end(say("Before we go back, what’s my project’s title now?|Which project name did I end up choosing?|Can you remind me what I renamed my project?|What’s the current title of that project?|Do you remember what I’m calling the project these days?|Tell me the name I picked in the end."),named(new),'delayed_label','Project: '+new)
    end(say("What did I start out talking about?|What was that first activity I mentioned?|Remind me what hobby I opened with.|Which interest did I mention at the beginning?|What subject came up first in our conversation?|What was I into before we switched topics?|Which hobby came before {t}?|What did I bring up right at the start?",t=b.topic),recall(a),'return','Topic: '+a.topic)
    if n>=19:
        end(say("Could we pick that first topic up again with a question?|Ask me a fresh question about my earlier interest.|Can you ask about the activity I mentioned first?|What would you ask about my first interest?|Back to {t}. What are you curious about?|Ask me about {t} again, please.",t=a.topic),ask(a),'resume',cue(a,force=True))
    if n>=20:
        end(say("Thanks, I need to head out now.|I’ll leave it there. Have a good one!|Time for me to head home. Bye!|That’s all from me for now. Talk later.|Thanks, catch you another time.|Got to dash. Bye for now!"),
            say("Thanks for chatting. Take care!|See you later!|Talk soon. Take care!|I enjoyed our chat. Bye!|Bye for now!|Catch you later."),'goodbye','[close]')
    further=[
      (say("Could you give me a different idea?|Is there another way to approach it?|Do you have a second option for that?|Any other thoughts on what I could try?|Could you offer a different suggestion?"),suggest(b,True),'alternative','[suggest]\nEarlier: '+b.setback),
      (say("What else would you ask about this?|What’s something you’d like to know about that?"),b.another,'question','[ask]\nEarlier: '+b.setback),
      (say("I’ve got a little more time on {day}.|I’m hoping to try it again on {day}.",day=day),say("What will you work on first?|How much time will you have?|What do you hope to get done?"),'schedule',''),
      (say("I ended up working on {p}.|The latest thing I tried was {p}.",p=b.project),say("How did that go?|How did it turn out?|How do you feel about it?"),'progress',''),
      (b.success,pick([b.after_success,"That’s wonderful news!","That sounds like a good result."]),'success',''),
      (say("My {p} was pleased as well.|I shared the news with my {p}.",p=person),say("What did they say?|How did they react?|What was their reaction like?"),'share',''),
      (say("They said I should keep going.|They sounded really excited for me.|They want to try it too."),say("It’s nice to have that encouragement.|That sounds encouraging.|Sounds like you have some support."),'encouragement',''),
      (say("There’s something else I wanted to say.|I haven’t quite finished the story.|Hang on, I’ve just remembered something."),say("Go ahead.|Of course. I’m listening.|Take your time."),'pause','[listen]'),
      (say("I took a break by the window.|I made myself some tea and sat down.|I took some time to think it over."),say("Did the break help?|How did you feel afterwards?|How are you feeling about it now?"),'detour',''),
      (say("I feel more relaxed now.|I’m still thinking it over.|I feel like I’ve got time to decide."),say("It’s okay to take your time.|You don’t have to decide straight away.|I hear you."),'space','[listen]'),
      (say("Can I change the subject for a minute?|Could we rewind a little?|Let’s go back a bit."),say("Sure, go ahead.|Of course. What’s on your mind?|Sure, where would you like to start?"),'transition','')
    ]
    needed=n-len(episodes)-len(tail)
    if needed<0:
        # The shortest scripts omit optional setup, never a source of a cue.
        del episodes[3]
        needed=n-len(episodes)-len(tail)
    assert 0<=needed<=len(further),(n,len(episodes),len(tail))
    result=episodes+further[:needed]+tail
    if n>=19:
        j=next(i for i,x in enumerate(result) if x[2]=='resume')
        while result[j][1] in [t[1] for t in result[:j]]:
            result[j]=(result[j][0],ask(a),*result[j][2:])
    assert len(result)==n
    return result
