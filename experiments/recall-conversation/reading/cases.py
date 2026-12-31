"""Frozen post-training English checks. The fitter never imports this file."""
import json
import re
from pathlib import Path
from corpus import examples

ROOT=Path(__file__).resolve().parent
NAMES=['Rhea','Tobin','Kaia','Bryn','Idris','Solène']
DATA={
    'city':['Auckland','New York','Lisbon','Cape Town','Oslo','São Paulo'],
    'job':['baker','pilot','teacher','carpenter','nurse','doctor'],
    'instrument':['oboe','piano','banjo','guitar','cello','flute'],
    'pet':['cat','bird','rabbit','dog','hamster','guinea pig'],
    'hobby':['drawing','reading','hiking','photography','sailing','cycling'],
    'friend':['Bo','Eli','Quinn','Lars','Noor','Naomi']
}
# Every template below is held out at the level of token sequences.
# They recombine English fragments present in the training vocabulary.
NOVEL={
    'city':['X is now living in Y.','X has now settled in Y.','Y is the place X calls home.',
            'X lives in Y these days.'],
    'job':['X is now a Y.','By day, X works as a Y.','For a living, X works as a Y.',
           'X is currently working as a Y.'],
    'instrument':['X’s instrument is now the Y.','X plays the Y these days.',
                  'The instrument of choice for X is the Y.','In a band, X plays the Y.'],
    'pet':['X’s pet is now a Y.','At home, X keeps a Y.','X keeps a Y at home.',
           'A Y is the pet X owns.'],
    'hobby':['X’s hobby is now Y.','For fun, X likes Y.','In their spare time, X does Y.',
             'One of X’s favourite hobbies is Y.'],
    'friend':['X’s best friend is now Y.','Y is one of X’s friends.',
              'X considers Y a close friend.','X has a close friend named Y.']
}
# Written by another contributor after the weights and cutoff were fixed.
# This set includes wording that happens to occur in synthetic training.
PEER={
 'city':['X calls Y home.','X is currently based in Y.'],
 'pet':['X keeps a Y as a pet.','X has a little Y.'],
 'job':['X works full-time as a Y.','X is a Y by trade.'],
 'hobby':['X enjoys Y in their free time.','Y is X’s favourite pastime.'],
 'instrument':['X plays the Y.','X is learning to play the Y.'],
 'friend':['X and Y are friends.','Y is X’s best friend.']
}
BLOCKED=[
    'Rhea once thought of moving to Vienna.','Is Tobin a pilot after all?',
    'Solène would like to live in Oslo.','Lars used to live in Toronto.',
    'Quinn may be a pilot.','Perhaps Rhea calls Boston home.',
    'Idris is not a teacher.','Bryn has never owned a rabbit.',
    'Kaia might play the cello.','Nora no longer lives in Leeds.',
    'I heard Noor is a nurse.','Eli claims Lea has a cat.',
    'If Lea owns a bird, she lives in Oslo.','Rhea says Kaia lives in Paris.',
    'Do they play the guitar?','What is Bryn’s hobby?',
    'By day, he is a chef.','She lives in Madrid.',
    'Rhea and Kaia live in Oslo.','Kaia works as a baker and owns a pet.',
    'Bryn plays football.','Tobin plays chess.',
    'Kaia owns a violin.','Bo has a guitar.',
    'Rhea works in Vienna.','Rhea teaches the cello.',
    'Eli works with Kaia.','Noor is a relative of Kaia.',
    'Idris has a bicycle.','Quinn plays a role in a film.',
    'Solène visits Seattle.','Noor works in a pet shop.',
    'Bryn practises a profession.','The cello is a musical instrument.',
    'Celia has a friend.','Rhea is a friend.',
    'Bo bought a cello.','Cleo is a student of the violin.',
    'Rhea likes the city of Paris.','Bryn shares a home with Leo.',
    'Quinn plays the role of a teacher.','Lea is in a band.',
    'Jules works in a city.','Finn has a teacher.',
    'Kai is a nurse in training.','The job of a pilot is demanding.',
    'Noor adopted a hobby.','Remy studies music.'
]

def tokens(text):
    s=text.replace('’',"'").rstrip('.!?').replace(',',' ')
    words=re.sub(r"'s\b"," 's",s).split()
    initial='the a an at by actually as during today these currently now in outside for working one'.split()
    return tuple('<name>' if w[0].isupper() and (i or w.lower() not in initial) else w.lower()
                 for i,w in enumerate(words))


def cases():
    training=examples(5831)
    rows=[]
    for group,patterns in [('novel',NOVEL),('peer',PEER)]:
        for field,frames in patterns.items():
            for f,frame in enumerate(frames):
                for i,(person,v) in enumerate(zip(NAMES,DATA[field])):
                    if group=='peer' and i!=f:
                        continue
                    text=frame.replace('X',person).replace('Y',v)
                    text=text[0].upper()+text[1:]
                    seen=tokens(text) in training
                    if group=='novel':
                        assert not seen,text
                    rows.append(dict(group=group,text=text,expected=[person,field,v],training=seen))
    for text in BLOCKED:
        rows.append(dict(group='blocked',text=text,expected=None,training=tokens(text) in training))
    return rows


if __name__=='__main__':
    import sys
    path=ROOT/'cases.json'
    data=cases()
    if '--write' in sys.argv:
        path.write_text(json.dumps(data,indent=1)+'\n')
    else:
        assert json.loads(path.read_text())==data
    print(len(data),'prompts checked for exact overlap.')
