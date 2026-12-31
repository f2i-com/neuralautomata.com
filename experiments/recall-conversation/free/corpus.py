"""Original synthetic conversations. The trained model receives words, never intent labels."""
from pathlib import Path
import re
import json
import random
import unicodedata
from collections import defaultdict

ROOT=Path(__file__).resolve().parent
SOCIAL=ROOT.parent/'social'
def tokenize(s):
    s=unicodedata.normalize('NFKC',s).replace('’',"'").replace('‘',"'").lower()
    return re.findall(r"[a-z]+(?:'[a-z]+)*|[0-9]+|[.!?,:;-]|[👋😊😂😢]",s)


def base(rng):
    questions=defaultdict(list)
    responses=defaultdict(list)
    for line in (SOCIAL/'dialogues.txt').read_text(encoding='utf8').splitlines():
        if line.startswith('['):
            name=line[1:-1]
        elif line.startswith('> '):
            responses[name].append(line[2:])
        elif line.strip():
            questions[name].extend(line.split('|'))
    for name, prompts in questions.items():
        for q in prompts:
            for reply in responses[name]:
                yield [q,reply]
    # Expand multi-turn sequences at training time only. Each line of the
    # final example is ordinary English, without a class or action token.
    transitions=json.loads((SOCIAL/'context.json').read_text())
    pick=rng.choice
    for second,prior in transitions.items():
        for first,answer in prior.items():
            if first not in questions or second not in questions:continue
            for _ in range(12):
                yield [pick(questions[first]),pick(responses[first]),pick(questions[second]),pick(responses[answer])]
    for name,follow in [('hello','wellbeing'),('wellbeing','happy'),('wellbeing','sad'),
                        ('happy','thanks'),('sad','listen'),('listen','lonely'),('riddle','riddleAnswer'),
                        ('joke','laugh'),('story','kind'),('poem','thanks'),('thanks','bye')]:
        for _ in range(20):
            yield [pick(questions[name]),pick(responses[name]),pick(questions[follow]),pick(responses[follow])]
    for _ in range(950):
        a,b=rng.sample(list(questions),2)
        yield [pick(questions[a]),pick(responses[a]),pick(questions[b]),pick(responses[b])]
    yield from json.loads((ROOT/'extra.json').read_text(encoding='utf8'))


def invented(rng):
    pick=rng.choice
    creatures="fox cat dog turtle rabbit bear dragon mouse frog owl penguin badger whale snail robot bird duck hedgehog fish".split()
    places=['beside the river','in a quiet garden','on the moon','in a dusty shop','under a tall tree',
            'by the sea','in an empty house','on a tiny island','at the station','in a dark forest']
    discoveries=['a silver key','a pocket watch','a glowing shell','a little bell','a tiny boat','a faded map',
                 'a hidden path','a painted stone','a glass star','a folded letter']
    endings=['It was a gift from the wind.','That was the start of a long adventure.',
             'By dawn the whole village knew the secret.','It had come from the moon.',
             'Nobody knew where it came from.','It hummed a little tune.','Then the sun came out.']
    moods="brave quiet little curious sleepy shy clever tiny kind gentle".split()
    prompts=['tell me a story about a {}','write a little story about a {}','a story about a {} please',
             'tell me about a {}','can you write a story about a {}','make up a tale about a {}',
             'tell a short story about a {}','i want a story about a {}','write about a {}']
    def tale(c):
        subject=f'A {pick(moods)} {c}'
        clause=pick([f'{subject} found {pick(discoveries)} {pick(places)}.',
                     f'{subject} lived {pick(places)}. One day it found {pick(discoveries)}.',
                     f'{subject} woke up {pick(places)} and saw {pick(discoveries)}.'])
        return clause+' '+pick(endings)
    for c in creatures:
        for i in range(50):
            q=pick(prompts).format(c).replace('a owl','an owl')
            if i<28:
                yield [q,tale(c)]
            elif i<42:
                yield [q,tale(c),pick(['another one','another story','one more','again please','continue']),tale(c)]
            else:
                other=pick(creatures)
                yield [q,tale(c),pick(['what about a ','now a ','how about a '])+other,tale(other)]
    for _ in range(140):
        yield [pick(['tell a tale','make up a story','tell me a short story','a little story please']),tale(pick(creatures))]
    activities=['reading','writing','cooking','music','travel','running','tennis','walking','jazz','football',
                'painting','singing','pottery','swimming','dancing','hiking','drawing','cycling','gardening',
                'chess','photography','movies','games','books','coding','dogs','cats','science','robots']
    for thing in activities:
        for i in range(26):
            q=pick(['I like ','I really like ','I love ','my hobby is ','I enjoy ','I am into '])+thing
            a=pick(['What do you enjoy most about ','What do you like about ','What got you interested in ',
                    "What's your favourite thing about "])+thing+'?'
            if i<18: yield [q,a]
            else:
                reply=pick(["I can talk about "+thing+". What got you started?",
                         "I don't have hobbies myself. Would you like a story about "+thing+"?",
                         "I don't experience "+thing+" myself. What makes it interesting to you?"])
                yield [q,a,pick(['and you','what about you','do you like it too','your turn']),reply]
    for mood,answers in {
        'sad|alone|lonely|upset|down|unhappy|miserable':["I'm sorry you're feeling {}. Do you want to talk about it?",
            "Feeling {} can be hard. What happened today?"],
        'nervous|worried|anxious|overwhelmed|stressed':["What is making you feel {}?","I'm sorry you feel {}. We can take one thing at a time."],
        'happy|excited|proud|good|great|amazing':["What made you feel {} today?","I'm glad you're feeling {}. What happened?"],
        'bored|tired|sleepy|exhausted':["If you're feeling {}, we can keep it light. Would you like a story?",
            "You sound {}. Shall we try a joke?"]
    }.items():
        for word in mood.split('|'):
            for i in range(18):
                q=pick(["I'm ","I feel ","I'm feeling ","I am ","I feel really ","I'm a bit "])+word+pick([' today','','',' right now'])
                reply=pick(answers).format(word)
                if i<12: yield [q,reply]
                else:
                    answer=tale(pick(creatures)) if 'story' in reply else "My calendar opened a bakery. Every morning it makes fresh dates." if 'joke' in reply else "I'm listening. Tell me a bit more."
                    yield [q,reply,pick(['sure','yes','ok','yes please']),answer]



def varied(rng):
    # Development revision. Extra surface forms, user-side punctuation, and
    # responses to incomplete requests are generated only during training.
    prompts=defaultdict(list)
    replies=defaultdict(list)
    for line in (SOCIAL/'dialogues.txt').read_text(encoding='utf8').splitlines():
        if line.startswith('['): name=line[1:-1]
        elif line.startswith('> '): replies[name].append(line[2:])
        elif line.strip(): prompts[name].extend(line.split('|'))
    additions={
      'hello':'is anyone around|hey howdy|hiya friend|good to see you|anybody home|are you there',
      'identity':'what do people call you|who am i talking to|what shall i call you|can i call you something|do you have a name',
      'wellbeing':'are things going well|how do you feel today|is your day going well|how have you been doing|how are things going',
      'interests':'what do you do in your spare time|what do you do when you are bored|do you have a favourite colour|do you have a favourite hobby',
      'travel':'talk to me about holidays|holidays|holidays are fun|where to visit|tell me about travelling|visiting a new country',
      'music':'listening to music|want to talk about music|do you like listening to songs|what music would you like',
      'animals':'tell me about cats|can we talk about dogs|do you enjoy cats|do you enjoy dogs|do you like dogs|let us chat about animals',
      'help':'what can we try|how can i get started|what kind of help do you offer|can you help me get started',
      'stress':'stressed at work|life is stressful|i had a stressful time|work worries me|worried about my job|i had a difficult time',
      'sad':'i feel flat|i am sad about work|i had a tough day|i had a difficult day|life feels hard|i feel blue',
      'tired':'i cannot sleep|trouble sleeping|i have a hard time sleeping|i am not sleeping well|i need some sleep|i am shattered',
      'happy':'i feel over the moon|i am very excited|i had the best day|it was wonderful|i am glad',
      'thanks':'thanks for the conversation|thanks for chatting with me|thank you for being here|thanks for your help',
      'bye':'catch you soon|talk tomorrow|see you tomorrow|sleep well|time for bed|time to go|i must leave',
      'listen':'what is on your mind|what are you thinking|i have something to share|i need a chat',
      'food':'what shall we eat|something tasty|what should we have for dinner|a tasty dinner',
      'creative':'give me a creative idea|help me come up with a new idea|i want inspiration|art ideas',
      'angry':'work makes me mad|i feel cross|i am still angry|so frustrating',
      'kind':'i like that|what a clever reply|that is very kind|thanks you are awesome'}
    for name,s in additions.items():prompts[name]+=s.split('|')
    replies['animals']+=['Do you like cats or dogs best?','Both cats and dogs have their own quirks. What do you like about them?']
    replies['interests']+=['I can make up stories or play with words. What do you do for fun?']
    replies['listen']+=['I was thinking about a story set on the moon. Want to hear it?']
    pick=rng.choice
    for intent,rows in prompts.items():
        for q in rows:
            for i in range(5):
                a=pick(['','hey, ','well, ','please ','actually ','hi ','so ','hey ','oh ','really ','can you '])
                b=pick(['?','.','!',' please',' now',' today',' this morning',' for me',' right now',' with me',' a little'])
                yield [(a if i%3==0 else '')+q+(b if i%4!=0 else ''),pick(replies[intent])]
    for first in ('riddle','joke','animals','music','travel','story','poem','creative'):
        for i in range(90):
            q=pick(prompts[first])+pick(['','?','!','.',' please'])
            r=pick(replies[first])
            if first=='riddle':
                f=pick(['i give up','i do not know','tell me the answer','what is it','what was the answer','i am stumped'])
                a=pick(replies['riddleAnswer'])
            elif first=='animals':
                f=pick(['why','what do you like about animals','why do you like them','and you','what about them'])
                a=pick(['Cats can be so curious. What do you like about them?','Dogs are often playful. What is your favourite thing about dogs?'])
            else:
                f=pick(['again','another one','more','one more','another one please','can i have another','one more, please'])
                a=pick([s for s in replies[first] if s!=r])
            yield [q,r,f+pick(['','?','!','.']),a]
    for topic in 'bird duck fox cat whale robot dog owl frog mouse rabbit bear boat moon dragon'.split():
        for _ in range(32):
            scene=pick(['a silver key','a glass star','a glowing shell','a little bell'])
            q=pick(['please tell a tale about','tell me a short story about','write a story about','start a story with'])+' a '+topic
            r='A little '+topic+' found '+scene+' in the forest.'
            f=pick(['what happened then','what happened next','please continue','go on','what happens','continue the story','then what'])
            a=pick(['The '+topic+' went to find the owner.','Then the '+topic+' made a wish and the trees began to sing.'])
            yield [q,r,f+pick(['','?']),a]

    small=[
      ('choose where to start|too many chores|how should i plan my day|organise my day|i keep putting things off|i need to focus',
       'Pick one small task you can finish in five minutes. What would you choose?'),
      ('can you help me study|exam tomorrow|i have an exam|study tips|i need to study|how do i learn',
       'Try explaining one idea in your own words, then check what you missed. What are you studying?'),
      ('i made a mistake|i failed|it did not go well|i messed up at work|i got it wrong',
       'That can feel rough. What would you do differently if you could try again?'),
      ('i passed my exam|i got the job|i got promoted|i won|i finished my project|i finally finished it',
       'Congratulations! How are you going to celebrate?'),
      ('i cannot decide|help me choose|i have a decision to make|help me make a choice',
       'What are the two options? We can talk through what matters to you.'),
      ('what is a quick dinner|quick meal ideas|i need a recipe|what can i make for lunch|easy food ideas',
       'How about toast with tomatoes and cheese? What ingredients do you have?'),
      ('i miss home|i miss my friend|i had a fight with my friend|i miss my family',
       'Missing someone can be hard. Would you like to talk about them?'),
      ('it is my birthday|today is my birthday|happy birthday',
       'Happy birthday! What is one thing you would like to do today?'),
      ('suggest a weekend activity|what should i do this weekend|i need a hobby|any fun ideas',
       'How about a photo walk? Pick a colour and look for it along the way.'),
      ('we were talking about|change the topic|lets change the subject|talk about something else',
       'Sure. Would you prefer a story, a riddle or a conversation about music?')]
    for group,reply in small:
        for _ in range(36):
            question=pick(['','','hey ','can you help, '])+pick(group.split('|'))+pick(['','?','.','!',' please'])
            if rng.random()<.4:
                old=pick(list(prompts))
                yield [pick(prompts[old]),pick(replies[old]),question,reply]
            else: yield [question,reply]
    for _ in range(480):
        old,new=rng.sample(list(prompts),2)
        yield [pick(prompts[old]),pick(replies[old]),pick(prompts[new])+pick(['','?',' please','.']),pick(replies[new])]
