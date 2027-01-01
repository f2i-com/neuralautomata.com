"""Original dialogue exercises. Deterministic given a caller-owned random.Random.
No files, benchmark prompts, model imports or network dependencies.
"""
from typing import NamedTuple

COUNTS = dict(ask=18000, suggest=17000, listen=13000, happy=12000, sad=12000,
              neutral=14000, follow=16000, switch=14000, repair=14000)


class Scene(NamedTuple):
    topic: str
    project: str
    success: str
    setback: str
    after_success: str
    after_setback: str
    another: str
    idea: str
    alternative: str


# A pair of contrasting outcomes for each project. Questions address the
# actual outcome. The two possible next steps address the specific setback.
_SCENES = """bread making|a loaf of sourdough|The dough finally held its shape.|The dough stuck to my hands.|What changed in the way you handled the dough?|Was it sticky right from the start?|How long did you let the dough rest?|wet your hands lightly before folding the dough|give the dough a short rest before the next fold
bread making|a batch of rolls|The rolls came out the same size.|Some rolls were tiny and others were huge.|How did you get the rolls so even?|How did you split up the dough?|What kind of crust were you hoping for?|weigh the dough for each roll|divide the dough in half repeatedly to make even portions
guitar|a fingerpicking pattern|The melody finally came through clearly.|The bass notes drowned out the melody.|What helped the melody stand out?|When did the bass get too loud?|How does the pattern sound at a slower tempo?|play the bass notes with a lighter touch|practise the melody alone before bringing the bass back in
guitar|a new chord change|I got through the change without stopping.|I kept missing the same chord.|How did you smooth out that chord change?|Which chord is giving you trouble?|Where does that change come in the song?|loop just the two chords at a slower pace|look for a finger that can stay in place between chords
photography|a bird photo|The feathers came out sharp.|The bird came out blurry.|How did you catch the detail in the feathers?|Was the bird moving when you took the shot?|How close were you to the bird?|try a faster shutter speed to freeze the movement|focus on the bird’s eye before taking the shot
photography|a sunset photo|The sky kept all its colour.|The bright sky turned white in the photo.|Which colours stood out in the sky?|Was the sun still above the horizon?|What did you include in the foreground?|lower the exposure slightly to keep detail in the sky|take a test shot with the camera pointed at the bright sky
gardening|a row of seedlings|I can tell all the seedlings apart now.|I mixed up the seedling labels.|How did you work out which plant was which?|How many kinds of seedlings are there?|What are you hoping to grow this season?|draw a simple map of the pots as you identify them|give each unknown pot a number until the leaves are easier to recognise
gardening|a small herb garden|The herbs are getting plenty of light.|The pots spend most of the day in shade.|Where did you find the sunny spot?|When does that spot get light?|Which herb are you most excited to grow?|track the sun across the space for a day|move one pot to a brighter spot as a test
piano|a short duet|We finished the duet together.|We kept losing each other in the middle.|How did you get the ending together?|Where do the two parts drift apart?|How do you decide who leads the duet?|agree on a cue at the tricky bar|play the middle together at half speed
piano|a new tune|My left hand kept a steady beat.|My left hand kept speeding up.|What helped your left hand keep time?|Does the pace change when both hands play?|What kind of rhythm does the tune have?|play the left hand part alone with a slow beat|count each beat out loud for one short section
knitting|a striped scarf|The stripes line up beautifully.|Some stripes are wider than others.|Which colours did you choose for the stripes?|How are you keeping track of the rows?|Who is the scarf for?|mark each finished row on a piece of paper|use a row counter for each stripe
knitting|a woolly hat|I fixed the dropped stitch.|I noticed a dropped stitch halfway down.|How did you get the stitch back in place?|Can you see the loose loop below the gap?|What sort of wool are you using?|secure the loose loop with a stitch marker|use a crochet hook to lift the dropped stitch through the rows
painting|a landscape|The hills finally look far away.|All the hills look flat.|What made the hills look more distant?|How much contrast is there between the hills?|What time of day are you painting?|use paler colours for the most distant hills|soften the edges of the hills in the background
painting|a watercolour sky|The colours blended smoothly.|The sky dried in streaks.|How did you get that smooth blend?|Where did the streaks first appear?|What colours are you mixing for the sky?|practise a small wash on evenly damp paper|mix enough colour for the whole sky before starting
cooking|a pot of soup|The soup has a lovely thick texture.|The soup turned out too thin.|What gave the soup its texture?|What went into the soup?|What flavour would you like to stand out?|mash a few of the cooked vegetables into the soup|let the soup simmer uncovered for a little longer
cooking|a salad dressing|The dressing stayed smooth this time.|The oil and vinegar kept separating.|What helped the dressing stay together?|How did you mix the oil and vinegar?|What are you serving the dressing with?|whisk the oil in a little at a time|shake the dressing in a closed jar just before serving
singing|a harmony part|I held my part through the chorus.|I kept drifting back to the main melody.|What helped you stay on your harmony?|Which line pulls you back to the melody?|How many voices are in the chorus?|learn the harmony on its own first|record your part as a quiet guide for practice
music|a home recording|I got a really clear recording.|There was a hum behind the music.|What helped clean up the sound?|Can you hear the hum during the quiet parts?|What did you use to record the music?|record a few seconds of room sound to isolate the hum|try a short recording in a different room
drawing|a pencil portrait|The eyes look level now.|One eye sits higher than the other.|What helped you line up the eyes?|How much is the head tilted?|What expression are you trying to capture?|draw a light guide through the centres of both eyes|look at the sketch in a mirror to check the angle
drawing|a city street sketch|The buildings look like they recede into the distance.|The buildings lean in different directions.|How did you get that sense of depth?|Which building looks most out of place?|Where is the horizon in the sketch?|mark a vanishing point before drawing the roof lines|extend a few pencil lines to see where they meet
dancing|a dance routine|I remembered every step.|I forgot the steps after the first turn.|Which part felt most natural this time?|What comes right after the turn?|What music goes with the routine?|practise the turn and the very next step together|give the steps short names you can say to the beat
reading|a mystery novel|I worked out who did it.|I lost track of the suspects.|Which clue gave it away?|Which suspects are easy to mix up?|What do you think of the detective?|write one identifying detail beside each suspect’s name|keep a short list of who was at each scene
reading|a book club pick|I found a passage I want to share.|I have no idea what to bring up at the meeting.|What stood out in that passage?|Was there a scene you kept thinking about?|What kinds of books does the group usually choose?|pick one decision a character made and ask about it|mark one line that surprised you
baking|a lemon cake|The cake came out of the tin in one piece.|The cake stuck to the bottom of the tin.|What helped the cake come out cleanly?|Which part of the cake stayed in the tin?|How strong is the lemon flavour?|line the base of the tin with baking paper next time|grease the tin evenly before adding the batter
baking|a tray of biscuits|The biscuits baked evenly.|The biscuits at the back got too dark.|What made the difference to the biscuits?|Was it always the same side of the tray?|Which kind of biscuits are you making?|rotate the tray halfway through baking|leave even gaps between the biscuits on the tray
writing|a short story|I found an ending that fits.|The ending feels rushed.|What made the ending click?|What happens just before the ending?|Which character changed the most?|give the final decision a scene of its own|write two possible last lines and compare the mood
writing|a conversation between two characters|The two voices sound different now.|Both characters sound exactly the same.|What makes their voices different?|How do the characters feel about each other?|What does each character want from the conversation?|give one character much shorter sentences|read the dialogue aloud without the speakers’ names
pottery|a small bowl|The rim came out even.|The rim is higher on one side.|How did you even out the rim?|When did you first notice the uneven rim?|What shape did you want for the bowl?|check the rim at eye level as the bowl turns|use a fixed height marker beside the bowl
pottery|a clay mug|The handle feels comfortable.|My fingers barely fit through the handle.|How did you decide on the handle size?|Which part of the handle feels cramped?|What shape is the body of the mug?|test the handle size with a strip of paper first|allow extra room for the clay to shrink
sewing|a jacket|The sleeves are the right length.|One sleeve is longer than the other.|How did you get the sleeve length right?|Where does the longer sleeve end?|What kind of fabric did you choose?|lay the sleeves flat together to compare the seams|mark both cuffs from the same point on the shoulder
sewing|a patchwork bag|The corners meet neatly.|The corners never quite line up.|What helped those corners meet?|Where do the seams start to shift?|Which fabrics are you combining?|match the seam lines before joining each pair of pieces|test the seam allowance on two scraps first
film editing|a short film|The cuts match the music.|The cuts fall just after the beat.|How did you get the timing right?|Which cut feels furthest behind the music?|What mood are you aiming for?|mark the beats on your timeline before trimming clips|move one cut back a few frames and watch it again
birdwatching|a birding notebook|I recognised the bird from my notes.|I forgot what the bird looked like.|Which detail helped you recognise it?|What do you remember about its shape?|Where did you spot the bird?|sketch the outline as soon as you spot a bird|note the beak shape before looking through the guide
puzzles|a jigsaw puzzle|I fitted the last piece of sky.|All the blue pieces look the same.|What gave away the last piece?|Are there any small changes in the blue?|What picture is on the puzzle?|sort the sky pieces by the shape of their edges|look for a slight change in shade along the horizon
drums|a drum fill|I landed right on the beat.|I came in late after the fill.|How did you stay on the beat?|Where does the fill start in the bar?|How fast is the rest of the song?|loop the fill with the first beat of the next bar|practise a shorter version of the fill first
woodwork|a little wooden box|The lid fits perfectly.|The lid catches at one corner.|How did you get the lid to fit?|Which corner catches when you close it?|What are you going to keep in the box?|mark the point where the lid catches with a pencil|compare the two diagonals to check whether the box is square
tea|a new tea blend|The tea tastes smooth now.|The tea tastes bitter.|What changed the flavour of the tea?|How long did you leave the tea to steep?|What kind of tea is in the blend?|try a shorter steep with the same amount of tea|use a little less tea for the same cup size
flower arranging|a table arrangement|The flowers stayed in place.|The flowers kept falling to one side.|What held the flowers in place?|How wide is the opening of the vase?|Which flower did you put in the centre?|start with a vase that has a narrower opening|make a loose grid of tape across the top of the vase
calligraphy|a handwritten invitation|The letters are evenly spaced.|The letters look crowded near the end.|What helped you space the letters?|Where does the line start to get crowded?|What style of lettering did you choose?|sketch the line lightly in pencil before adding ink|practise the longest line on a scrap of paper
origami|a paper crane|The two wings match now.|One wing came out smaller.|What helped the wings match?|At which fold did the wings start to differ?|What sort of paper did you use?|line up the corners before pressing each fold|open the last fold and check the centre crease
weaving|a small wall hanging|The sides stayed straight.|The sides keep pulling inward.|What helped keep the sides straight?|Where does the weaving get narrower?|What colours are in the hanging?|leave a little slack in the yarn at each edge|check the width against a strip of card every few rows
embroidery|a flower design|The petals lie flat.|The fabric puckers around the petals.|What helped the fabric lie flat?|Where is the fabric bunching up?|What colours did you pick for the petals?|try a lighter pull on the thread|test a few shorter stitches on spare fabric
crochet|a granny square|The square looks even now.|The square has started to curl.|What helped the square lie flat?|How many stitches are in the last round?|What are you making with the squares?|count the stitches along each side|check the corner spaces against the pattern
chess|a practice game|I spotted a fork before it happened.|I missed a fork and lost my queen.|Which pieces were involved in the fork?|Which piece made the fork?|What part of the game did you enjoy most?|replay the position just before the fork|look for moves that attack two pieces at once
songwriting|a new chorus|The chorus has a catchy rhythm.|The words don’t fit the rhythm.|Which line sets the rhythm?|Which words feel squeezed into the melody?|What feeling do you want the chorus to convey?|speak the words in time before singing them|swap one long phrase for a shorter one
animation|a bouncing ball animation|The bounce looks natural.|The ball seems to float in the air.|What made the bounce look more convincing?|Where does the ball seem to hang in the air?|What sort of surface is the ball landing on?|space the drawings farther apart as the ball falls|compare the timing with a short video of a real bounce
design|a poster for a local event|The title is easy to read now.|The title gets lost in the background.|What made the title stand out?|How much contrast is there behind the title?|Who is the poster meant to reach?|place the title over a plain area of the poster|check the title at thumbnail size
poetry|a short poem|The last line sounds right.|The final rhyme sounds forced.|What makes the last line work?|Which word are you trying to rhyme?|What image started the poem?|write the last line without worrying about rhyme|try ending the poem one line earlier
music production|a song mix|I can hear the vocals clearly.|The guitar covers up the vocals.|What brought the vocals forward?|Which part of the song sounds crowded?|What kind of sound do you want for the chorus?|turn the guitar down a little during the vocal line|listen to just the guitar and the voice together
language learning|a short speech|I remembered the whole speech.|I forgot the first few words.|What helped you remember the speech?|What happens when you try the opening line?|Who will hear the speech?|practise the first sentence on its own|write the first word of each section on a small card
comic art|a comic strip|The last panel got a laugh.|Readers miss the joke in the last panel.|What made the last panel funny?|Where do readers seem to lose the thread?|How many panels are in the strip?|give the punchline a panel of its own|show the strip to a friend without explaining the joke
scrapbooking|a photo album|I found the dates for all the photos.|I mixed up the order of the photos.|How did you work out the dates?|Which pictures are hardest to place?|What memories do you want the album to capture?|start by grouping photos from the same event|look for clues in the original file dates
running|a new running route|I found a quiet loop near home.|The route was much busier than I expected.|What do you like about the quieter loop?|Which part of the route was busiest?|What did you notice along the way?|look for a route through a nearby park|check a local map for a quieter parallel path
walking|a weekend walk|I found a lovely view of the river.|I missed the turn for the river.|What could you see from the riverbank?|What landmark was near the turn?|Who went on the walk with you?|mark the turn on a map before the next walk|look up a photo of the landmark near the turn
train travel|a weekend trip|I found a seat by the window.|I couldn’t see much from my seat.|What did you spot through the window?|What was blocking the view?|Where did the train take you?|look at the carriage plan before choosing a seat|check which side of the train faces the scenery
collecting|a stamp collection|I finally identified the stamp.|I can’t work out where the stamp came from.|What helped you identify the stamp?|What can you see on the stamp?|Which stamp in the collection means the most to you?|look up the lettering along the edge of the stamp|compare the design with a stamp catalogue
home decorating|a reading corner|The light falls right on the page now.|The lamp leaves a shadow across the book.|Where did you put the lamp?|Which side does the shadow fall on?|What kind of books will you keep there?|try placing the lamp on the other side of the chair|adjust the shade while holding a book open
board games|a game night|Everyone picked up the rules quickly.|People were confused about the scoring.|What made the rules easy to follow?|Which part of the scoring caused confusion?|What game did you choose?|play a short practice round with the scores visible|write out one example of a scoring turn
journaling|a travel journal|The entries bring back vivid memories.|Every entry sounds the same.|Which detail brings the trip back most clearly?|What do you usually write about each day?|What place are you writing about?|start an entry with a sound you remember|describe one small encounter instead of listing the whole day
sailing|a practice knot|I can tie the knot from memory.|I keep forgetting the last step of the knot.|What helped you remember the knot?|Where does the end of the rope go in that last step?|Which knot are you learning?|practise the last loop on a spare piece of cord on land|draw the final step on a card for practice
my cat|a new cat toy|My cat chased it across the room.|My cat ignored the toy.|What part of the toy caught your cat’s attention?|What does your cat usually like to play with?|How did you choose the toy?|move the toy slowly along the floor|offer the toy at a different time of day
my dog|a new trick|My dog picked it up quickly.|My dog lost interest halfway through.|What helped your dog learn the trick?|What distracts your dog during practice?|What trick are you teaching your dog?|keep the next practice session short|reward one small part of the trick at a time
family history|a family tree|I found the name I was missing.|Two relatives have the same name.|Where did you find the missing name?|What do you know about the two relatives?|How far back does your family tree go?|add the birth year beside each name|compare the names of other family members in each record
storytelling|a story for my niece|She asked to hear it again.|She lost interest in the middle.|Which part did she want to hear again?|What was happening when she lost interest?|What sort of stories does your niece like?|let her choose what happens next|give the main character a sound she can join in with
""".strip().splitlines()
SCENES = tuple(Scene(*line.split('|')) for line in _SCENES)



def _pick(r, texts):
    return r.choice(texts.split('|'))


def _sentence(text):
    return text[:1].upper() + text[1:]


def _project(scene):
    # Move from the speaker's indefinite introduction to an identified project.
    return 'the ' + scene.project.split(' ', 1)[1].replace('my ', 'your ')


def _topic(scene):
    return scene.topic.replace('my ', 'your ')


def _intro(r, scene):
    lead = _pick(r, 'Can we chat about|Could we talk about|Can I tell you about|Do you have a minute to talk about|I have news about|I wanted to tell you about|I’ve got an update on|I keep thinking about|Let me tell you about|I’d like to talk about')
    end = '?' if lead.startswith(('Can', 'Could', 'Do')) else '.'
    return lead + ' ' + scene.topic + end


def _project_line(r, scene):
    lead = _pick(r, 'It’s about|I wanted to tell you about|The latest thing is|It has to do with|I’ve been busy with|This time it’s|I’ve got a story about|It all started with|The reason I bring it up is|What I had in mind was|I’ve been thinking about')
    return lead + ' ' + scene.project + '.'


def _opening(r, scene):
    subject = _topic(scene)
    return r.choice([
        'What’s new with ' + subject + '?',
        'Sure. How’s ' + subject + ' going?',
        'What’s happening with ' + subject + '?',
        'What about ' + subject + ' is on your mind?',
        _pick(r, 'I’m listening.|Sure, go ahead.|I’d love to hear about it.|Tell me more.|What happened?|Okay, what’s the latest?|Of course. What’s on your mind?')
    ])


def _update(r, scene, good):
    fact = scene.success if good else scene.setback
    # A complete, contiguous sentence is also the only possible retrieval cue.
    if r.random() < .32:
        first = _pick(r, 'Well,|Honestly,|To be honest,|Basically,|As it turns out,')
        fact = first + ' ' + (fact if fact.startswith(('I ', 'I’')) else fact[:1].lower() + fact[1:])
    if good and r.random() < .28:
        fact = fact[:-1] + '!'
    return fact


def _short_reaction(r, good):
    if good:
        return _pick(r, 'That’s good news!|Oh, nice!|I’m glad to hear that.|That’s lovely.|That sounds promising.|You sound pleased.|How satisfying!|That’s great to hear.|Nice work.|I’m happy for you.')
    return _pick(r, 'That sounds frustrating.|Oh, that’s a shame.|I hear you.|That’s disappointing.|Ah, that sounds tricky.|What a nuisance.|That sounds like a setback.|I can see why that would be annoying.|That’s rough.|Oh dear.')


def _question(r, scene, good):
    detail = scene.after_success if good else scene.after_setback
    # A project and an outcome jointly determine the question. Occasionally
    # use a less specific alternate so the writer has several natural choices.
    project = _project(scene)
    if r.random() < .78:
        return detail
    if good:
        return r.choice([
            'What are you happiest about with ' + project + '?',
            'What surprised you most about ' + project + '?',
            'What would you do the same way next time?',
            'What do you remember most about that moment?',
            'What was the highlight of ' + project + ' for you?'])
    return r.choice([
        'What have you tried so far?',
        'Which part of ' + project + ' has been the hardest?',
        'How did you feel about ' + project + ' afterwards?',
        'When did you first notice the problem?',
        'What were you hoping for with ' + project + '?'])


def _suggest(r, scene, alternative):
    idea = scene.alternative if alternative else scene.idea
    lead = _pick(r, 'You could |One option is to |It might help to |You might |I’d |Here’s one idea. |For a start, |If you want a small step, |||')
    if idea.startswith('try ') and 'help to' in lead:
        lead = 'You could '
    if not lead or lead.endswith('. '):
        idea = _sentence(idea)
    return lead + idea + '.'


def _reflect(r, scene, good):
    project = _project(scene)
    if good:
        return r.choice([
            'You sound really pleased with ' + project + '.',
            'I’m glad ' + project + ' went well for you.',
            'That’s a lovely update about ' + project + '.',
            'It sounds like ' + project + ' gave you something to smile about.',
            'I’m glad you shared that with me.',
            'It’s nice to hear how ' + project + ' turned out.'])
    return r.choice([
        'It sounds like ' + project + ' has been frustrating.',
        'That’s a hard moment with ' + project + '.',
        'I can hear how disappointed you are about ' + project + '.',
        'I’m sorry ' + project + ' didn’t go the way you hoped.',
        'It sounds like you had a rough time with ' + project + '.',
        'That sounds like a real setback.'])


def _ask(r):
    return _pick(r, 'Could you ask me a bit more about it?|What would you like to know about that?|Keep going with a question.|A question would be nice.|Ask something about what I just said.|What are you curious about now?|I’m ready for a question.|You can ask me about that part.|How about a question on that?|I’d love a follow-up.|Stay with that detail for a bit. Ask away.|Want to ask me anything?|Go on, ask away!|Please ask about the part I mentioned.|Could you ask one more thing?|Ask me about it rather than giving advice.|One question would help me think it through.|Feel free to ask me something.|I’ll take a question, but please hold the suggestions.|I only want a question right now.')


def _detour(r, other):
    return r.choice([
        ('Something else came up. ' + _intro(r, other), _opening(r, other)),
        ('On another note, I was thinking about ' + other.topic + '.', 'What brought that to mind?'),
        ('Quick change of subject. ' + _project_line(r, other), 'Oh, what happened there?'),
        ('Can we put that aside for a minute?', 'Of course. We can come back to it.'),
        ('Hang on a second, I need to grab something.', 'Sure, take your time.'),
        ('I got distracted for a moment.', 'That’s okay.') ])


def _personal(r, scene):
    project = _project(scene)
    relative = _pick(r, 'sister|brother|mum|dad|aunt|uncle|friend|cousin|neighbour|grandma|partner|colleague|best friend')
    # The speaker introduces each person explicitly. No name or opinion
    # appears in an answer unless it follows from that turn.
    return r.choice([
        ('I told my ' + relative + ' all about it.',
         'What did your ' + relative + ' think of ' + project + '?'),
        ('My ' + relative + ' asked me all about it later.',
         'What did your ' + relative + ' want to know about ' + project + '?'),
        ('My ' + relative + ' was there with me.',
         'What was it like sharing that with your ' + relative + '?'),
        ('I wish my ' + relative + ' could have been there.',
         'What would you have liked your ' + relative + ' to see?'),
        ('I might tell my ' + relative + ' about it.',
         'What do you think your ' + relative + ' will say about ' + project + '?'),
        ('My ' + relative + ' got me interested in this in the first place.',
         'How did your ' + relative + ' introduce you to ' + _topic(scene) + '?'),
        ('I had a long chat with my ' + relative + ' afterwards.',
         'What did you and your ' + relative + ' talk about?'),
        ('I ended up writing about it in my journal.',
         'What did you want to remember about ' + project + '?'),
        ('I took a few photos while I was there.',
         'What did you want to capture in the photos?'),
        ('I completely lost track of time.',
         'What part of ' + project + ' held your attention?'),
        ('That whole afternoon went by in a blur.',
         'Which moment from that afternoon do you remember best?'),
        ('It reminded me of when I was a kid.',
         'What memory did ' + project + ' bring back?'),
        ('I kept thinking about it on the way home.',
         'What stayed with you about ' + project + '?'),
        ('I’m still deciding how I feel about it.',
         'What feelings are coming up for you about ' + project + '?')])


def _finish(r, kind, history, question, reply, fact=None):
    # The last line is always the literal user query. The cue uses no
    # assistant text and appears after the optional 6.9 action label.
    lines = []
    if kind and r.random() < .76:
        lines.append('[' + kind + ']')
    if fact is not None:
        assert 3 <= len(fact.split()) <= 15
        assert any(u.endswith(fact) for u, _ in history)
        lines.append('Earlier: ' + fact)
    lines.append(question)
    assert history and reply and all(answer != reply for _, answer in history)
    return history, '\n'.join(lines), reply


def lesson(r, kind):
    """Produce one short exchange with a history. Input labels are optional."""
    if kind not in COUNTS:
        raise ValueError('Unknown lesson family ' + str(kind))
    scene, other = r.sample(SCENES, 2)
    while scene.topic == other.topic:
        other = r.choice(SCENES)
    good = kind == 'happy' or kind not in ('sad', 'suggest') and r.random() < .5
    fact = _update(r, scene, good)
    intro = (_intro(r, scene), _opening(r, scene))
    project = _project_line(r, scene)
    reaction = _short_reaction(r, good)
    history = [intro]
    if r.random() < .31:
        history.insert(0, r.choice([
            ('Hey, do you have a minute?', 'Of course.'),
            ('I’ve had quite a day.', 'What’s been going on?'),
            ('Hi! I’m back.', 'Good to see you again.'),
            ('I’m not sure where to start.', 'Take your time.'),
            ('I was going to tell you something earlier.', 'I’m here now.'),
            ('Hi there, can we talk?', 'Sure, what’s up?')]))
    if kind == 'switch':
        # A prior conversation contrasts with the specific new request.
        history = [(_intro(r, other), _opening(r, other))]
        old_good = r.random() < .5
        history.append((_project_line(r, other) + ' ' + _update(r, other, old_good),
                        _question(r, other, old_good)))
        shift = _pick(r, 'Can we talk about|Let’s move on to|New subject. Can I tell you about|I’d rather chat about|Actually, let’s talk about|I’d like to switch to|Now I want to tell you about|Something different. Let’s chat about')
        move = shift + ' ' + scene.topic + ('?' if 'Can' in shift else '.')
        # Place the pivot in history half the time. The final question then
        # contains no topic name, forcing attention to the changed context.
        if r.random() < .5:
            history.append((move, _opening(r, scene)))
            q = project + ' ' + fact
            label = 'happy' if good else 'sad'
        else:
            q = move + ' ' + project + ' ' + fact
            label = 'switch'
        answer = _question(r, scene, good)
        if any(answer == a for _, a in history):
            answer = scene.another
        return _finish(r, label, history, q, answer)

    if kind in ('happy', 'sad'):
        history.append((project, _pick(r, 'How did it go?|How are you getting on with it?|What happened next?|How’s that coming along?|What’s the latest?|How did it turn out?')))
        feeling = (_pick(r, 'I’m thrilled.|I’m feeling really proud.|I’m so happy about it.|I couldn’t stop smiling.|I’m delighted!|What a relief.|That made my week.|I’m excited to tell you.|It made my day.') if good else
                   _pick(r, 'I feel so disappointed.|I’m a bit upset.|I could use some sympathy.|That was frustrating.|I’m feeling discouraged.|I didn’t expect that.|I’m really annoyed.|It put a damper on my day.|It’s getting me down.'))
        if r.random() < .46:
            history.append((fact, reaction))
            q = feeling
        else:
            q = fact + ' ' + feeling
        if r.random() < .3:
            answer = _reflect(r, scene, good)
        else:
            lead = _short_reaction(r, good)
            while lead == reaction:
                lead = _short_reaction(r, good)
            answer = lead + ' ' + _question(r, scene, good)
        return _finish(r, kind, history, q, answer)

    # Keep the concrete outcome in a separate, attributable user sentence.
    history.append((project + ' ' + fact, reaction))
    if kind == 'neutral':
        q, answer = _personal(r, scene)
        return _finish(r, 'neutral', history, q, answer)

    if kind == 'listen':
        q = _pick(r, 'Let me get the rest out first.|I don’t want to answer questions just yet.|There’s more to tell you. Please just listen.|Can you let me talk for a minute?|Let me tell the whole story first.|I want to talk this through without advice.|I’m not looking for a solution.|Please hear me out without jumping in.|Could you listen without offering ideas?|I’m still getting to the point.|I just want to share this with someone.|Please give me a moment to finish.|I’d like some space to talk.|I’m not asking for suggestions right now.|Please leave the questions for later.')
        if r.random() < .35:
            history[-1] = (project, 'I’m listening.')
            q = fact + ' ' + q
        space = _pick(r, 'I’ll let you finish.|I’m listening.|I’m here with you.|There’s no rush.|I’m all ears.|Take your time.|I’ll hold off on questions.|I hear you.|Go ahead.|I’m with you.|I’m here for the rest of the story.')
        if r.random() < .55:
            answer = _reflect(r, scene, good) + ' ' + space
        else:
            answer = _pick(r, 'Sure.|Of course.|Absolutely.|That’s fine.|Okay.') + ' ' + space
        return _finish(r, 'listen', history, q, answer)

    if kind == 'repair':
        first = _question(r, scene, good)
        history[-1] = (project + ' ' + fact, first)
        if r.random() < .45:
            q = _pick(r, 'Try a different question.|You already asked me that one.|Can you ask about another part?|We covered that already. Ask me something else.|I’d prefer a fresh question.|You asked that earlier. What else?|Can we look at this from a different angle?|A different question this time, please.|Something else about it, please.|Don’t repeat that. Ask about something different.')
        else:
            history.append((_pick(r, 'I’m not really sure yet.|That’s hard to say.|I’ll have to think about that.|I can’t remember.|I don’t have a good answer for that.'), 'That’s okay.'))
            q = _pick(r, 'Another question about|Can we move on to another part of|Ask me something different about|What else are you curious about with|Could you ask a new question about') + ' ' + _project(scene).replace('your ', 'my ') + '?'
        lead = _pick(r, '|||Of course. |Sure. |Okay. |Let’s try a different angle. |Here’s another one. ')
        return _finish(r, 'ask', history, q, lead + scene.another)

    use_context = r.random() < (1 / 3 if kind == 'ask' else 2 / 3)
    callback = kind == 'follow' and r.random() < .6 or kind == 'suggest' and r.random() < .21
    if callback:
        history = [intro, history[-1], _detour(r, other)]
    if kind == 'suggest':
        second = r.random() < .24 and not callback
        if second:
            history.append((_pick(r, 'What would you do?|Any ideas for that?|I could use a tip.|Where do I start?'), _suggest(r, scene, False)))
            q = _pick(r, 'Is there another way?|One other idea, please.|Can you think of a different approach?|I’d like an alternative.|What else could I do?|Could you offer something different?|I already tried that. Any other ideas?')
        else:
            q = _pick(r, 'Is there a simple way to deal with this?|Could you give me a practical pointer?|What could I change next time?|I could use one small suggestion.|What might work better?|One idea would be enough.|What’s one thing worth trying?|How would you approach that?|Can you think of something I could try?|I’m ready for some advice.|What would you try in my place?|Do you have a tip for this particular problem?|Any advice for that?|Please suggest one thing I can do.|How can I improve that part?|What can I do about the problem?')
        if callback:
            q = _pick(r, 'Back to|Going back to|About|Returning to') + ' ' + scene.topic + '. ' + q
        return _finish(r, 'suggest', history, q, _suggest(r, scene, second), fact if use_context else None)

    q = _ask(r)
    if callback:
        q = _pick(r, 'Back to|Let’s go back to|About|I meant to come back to|Can we return to') + ' ' + scene.topic + '. ' + q
    elif kind == 'ask' and not use_context and r.random() < .52:
        history[-1] = (project, 'How did you get on?')
        q = fact + ' ' + q
    elif kind == 'follow':
        history.append((_pick(r, 'I keep thinking about it.|It happened so fast.|I had to tell someone.|That was the main thing.|That part stands out to me.'), 'I see.'))
    return _finish(r, 'ask', history, q, _question(r, scene, good), fact if use_context else None)
