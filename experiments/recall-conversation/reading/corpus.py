"""Training data only. X and Y denote spans, A is an indefinite article."""
import json
from pathlib import Path
import random

LABELS=('reject','city','job','instrument','pet','hobby','friend')
WORDS={
    'city':['<name>','<name> <name>','<name> <name> <name>'],
    'friend':['<name>','<name> <name>'],
    'job':('baker|pilot|nurse|doctor|surgeon|artist|accountant|electrician|carpenter|chef|teacher|gardener|'
           'engineer|architect|vet|painter|dancer|programmer|developer|designer|librarian|musician|violinist|'
           'photographer|writer|lawyer|firefighter|mechanic|dentist|plumber|scientist|singer|tailor|actor|'
           'cook|farmer|barista|student|florist|driver|journalist|translator|researcher|paramedic|pianist|'
           'veterinarian|waiter|potter|software engineer|marine biologist|bus driver|music teacher|graphic designer').split('|'),
    'instrument':('cello|violin|flute|piano|harp|guitar|bass|drums|trumpet|saxophone|ukulele|clarinet|banjo|'
                  'keyboard|accordion|harmonica|bassoon|oboe|viola|trombone|tuba|clarinet|recorder|double bass|'
                  'bass guitar|electric guitar|acoustic guitar|french horn').split('|'),
    'pet':('cat|rabbit|dog|fish|hamster|parrot|budgie|canary|snake|bird|turtle|pony|horse|mouse|goldfish|'
           'rat|gecko|lizard|guinea pig|ferret|kitten|puppy|parakeet|cockatoo|tortoise').split('|'),
    'hobby':('cycling|reading|painting|hiking|knitting|writing|photography|drawing|sketching|gardening|chess|'
             'swimming|running|rowing|cooking|dancing|origami|pottery|sailing|sewing|yoga|climbing|fishing|'
             'surfing|woodworking|crochet|baking|singing|travel|poetry|jogging|playing chess|rock climbing|'
             'bird watching|stamp collecting|making music').split('|')
}

def forms(s):
    return s.split('|')

PATTERNS={
 'city':forms("X lives in Y|X calls Y home|X is based in Y|X resides in Y|X makes a home in Y|X is living in Y|X has a home in Y|X 's home city is Y|X 's home is in Y|X 's city is Y|Y is home to X|Y is where X lives|Y is the city X calls home|the city X lives in is Y|the city X calls home is Y|X lives in the city of Y|X moved to Y|X has moved to Y|X has settled in Y|X settled in Y|for X home is Y|X 's place of residence is Y|X 's home base is Y|X lives and works in Y"),
 'job':forms("X is A Y|X works as A Y|X earns a living as A Y|X makes a living as A Y|by day X is A Y|X is A Y by day|by profession X is A Y|X is A Y by profession|X is working as A Y|X 's profession is Y|X 's job is Y|X 's occupation is Y|X 's day job is Y|X 's work is as A Y|for work X is A Y|X works full time as A Y|X earns a living working as A Y|X 's career is as A Y|X has a job as A Y|X has taken a job as A Y|X works as A Y for a living|working as A Y is X 's job"),
 'instrument':forms("X plays the Y|X plays Y|X plays a Y|X can play the Y|X plays the Y in a band|X plays Y in a band|X 's instrument is the Y|X 's instrument is Y|X 's musical instrument is Y|the instrument X plays is the Y|the Y is X 's instrument|the Y is the instrument X plays|X practises the Y|X practices the Y|in the band X plays the Y|X 's instrument of choice is the Y|X plays the Y in the orchestra|in the orchestra X plays Y"),
 'pet':forms("X keeps A Y|X owns A Y|X has A Y|X keeps A Y as a pet|X owns A Y as a pet|X has A Y as a pet|X 's pet is A Y|X 's pet is Y|X has a pet Y|X keeps a pet Y|X owns a pet Y|X looks after a pet Y|at home X has A Y|X has A Y at home|X 's family pet is A Y|A Y is X 's pet|as a pet X keeps A Y|X shares a home with A Y|X has adopted A Y"),
 'hobby':forms("X enjoys Y|X loves Y|X enjoys Y as a hobby|X likes Y as a hobby|X 's hobby is Y|X 's favourite hobby is Y|X 's favorite hobby is Y|X does Y for fun|X does Y as a hobby|X spends time Y|X spends spare time Y|X takes up Y as a hobby|X 's favourite pastime is Y|X 's pastime is Y|Y is a hobby of X|Y is X 's hobby|for fun X enjoys Y|for fun X does Y|outside work X enjoys Y|as a hobby X enjoys Y|one of X 's hobbies is Y")+
   [f'X spends {p} {a} time Y' for p in ('his','her','their') for a in ('spare','free')]+
   [f'in {p} {a} time X enjoys Y' for p in ('his','her','their') for a in ('spare','free')],
 'friend':forms("X is friends with Y|X is best friends with Y|X is close friends with Y|X 's friend is Y|X 's best friend is Y|X 's closest friend is Y|Y is a friend of X|Y is X 's friend|Y is X 's best friend|X has a friend named Y|X has a friend called Y|X counts Y as a friend|X considers Y a friend|X calls Y a friend|X is a friend of Y|one of X 's friends is Y|X 's close friend is Y")
}
# Resolve directional ambiguity with a fixed grammatical orientation.
PATTERNS['friend'].remove("Y is a friend of X")

NEGATIVE=forms("X plays tennis|X plays chess|X plays basketball|X plays football|X plays the lead|X is a friend|X is an instrument|X is a city|X is a cat|X is a Y fan|X has a bike|X owns a car|X keeps a diary|X has a guitar|X likes tea|X enjoys coffee|X enjoys music|X works in X|X studies in X|X sometimes visits X|X visited X|X has a home near X|X wants to live in X|X likes X|X is from X|X was born in X|X is a neighbour of X|X is a colleague of X|X is a relative of X|X works with X|X 's sister is X|X 's teacher is X|X 's partner is X|X teaches the Y|X owns a Y shop|X wants to be a Y|X used to play Y|X used to work as a Y|X might be a Y|X may live in X|X does not play Y|X never plays Y|X is not a Y|is X a Y|who is X|where does X live|he is a Y|she plays the Y|they live in X|X says X plays Y|X and X live in X|X lives in X and works as a Y")
PREFIX=['','','','','now','actually','currently','these days','at present','today']
SLOTS=['<name>']*5+['<name> <name>']

def make(pattern,subject,value):
    seq=[];roles=[]
    for t in pattern.split():
        word={'X':subject,'Y':value,'A':'an' if value[0] in 'aeiou' else 'a'}.get(t,t)
        for token in word.split():
            seq.append(token)
            roles.append(1 if t=='X' else 2 if t=='Y' else 0)
    return seq,roles

def examples(seed):
    rng=random.Random(seed)
    rows={}
    def add(pattern,family,field):
        subject=rng.choice(SLOTS)
        value=rng.choice(WORDS[family])
        words,labels=make(pattern,subject,value)
        if not field:labels=[0]*len(words)
        previous=rows.setdefault(tuple(words),(field,labels))
        assert previous==(field,labels),(words,previous,field,labels)
    for ix,kind in enumerate(LABELS[1:],1):
        for frame in PATTERNS[kind]:
            for i in range(72):
                prefix=rng.choice(PREFIX)
                line=frame if i%2==0 else (prefix+' '+frame).strip()
                if i%4==0 and frame.startswith('X ') and not frame.startswith("X 's"):
                    line=frame.replace('X ','X '+rng.choice(['now','currently'])+' ',1)
                add(line,kind,ix)
            for phrase in ('maybe','possibly','perhaps','if','suppose','i heard','i think','apparently','probably'):
                add(phrase+' '+frame,kind,0)
    for pattern in NEGATIVE:
        for _ in range(56):
            add(pattern,rng.choice(LABELS[1:]),0)
    return rows


def export_values():
    # Only the optional review guard imports this closed vocabulary.
    values={k:sorted(set(v)) for k,v in WORDS.items() if k not in ('city','friend')}
    data='// Positive non-name spans from corpus.py\nexport const values='+json.dumps(values)+';\n'
    Path(__file__).with_name('values.mjs').write_text(data,encoding='utf8',newline='\n')


if __name__=='__main__':
    export_values()
