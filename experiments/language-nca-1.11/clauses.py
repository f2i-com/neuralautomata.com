"""Supervised word roles from short, compositional English descriptions."""
import random,re
from variety import varied,END,VERBS,REF
from language import START,EXTRA,OTHER,FRAMES,PAST,SEPARATE,LEAD,TAIL,EDGES,GOALS,NAMES,PERSON,FIELDS
from syntax13 import GOAL

SUBJ=['that contact','the contact','that last contact','that individual','this person','the last person',
      'this new contact','this next person','the new person','this last contact','the person just found',
      'that next person','that recipient','that someone','the next contact','the second person','that person',
      'the third contact','the first recipient','the one just identified','this person in turn','that person in turn']
PRON=['he','she','they','they','they']
NOUN=['the ^one','the ^one','the ^person','the ^person','^whoever','the ^individual','the ^contact',
      'the ^person that','the ^person whom','the ^one whom','the ^contact that','the ^person who']
INIT=['First look at ','Imagine ','Consider ','Picture ','Think of ','Focus on ','Find out who is ',
      'Begin with ','Now take ','Then find ','Follow this up with ','Next, find ','Look for ','Track down ',
      'I mean ','Now look up ','Start with ','Now picture ','Move on to ','Now consider ',*START]
ATTR={
'trusts':['the one who has the %trust of ','the person with the %trust of ','the person %trusted by ','whoever has the %trust of '],
'follows':['the one %followed by ','whoever is %followed by ','the person that is %followed by '],
'helps':['the person getting %help from ','the one who receives %help from ','whoever gets %help from ',
         'the person %assisted by ','the recipient of %help from ','the one %helped by ']}
GOAL_EXTRA={
 'trusts':['Who does {} *trust in turn','Who is it that {} puts their *trust in','Whom does {} *trust next',
           'Whose word does {} *trust','Can you name the person *trusted by {}','Who has the *trust of {}'],
 'helps':['Who does {} *help in turn','Who is getting *help from {}','Who might get a *hand from {}',
          'Who gets *help from {}','To whom does {} give *help','Can you name the one *helped by {}'],
 'follows':['Who does {} *follow in turn','Can you name the person *followed by {}','Whom does {} *follow next',
            'Who is it that {} *follows','Whose lead does {} *follow'],
 'city':['I need the home *city of {}','What *city is home to {}','Which *city is home to {}',
         'If I am filling in the *city of residence of {}, what should I write','Give the home *town of {}',
         'Where is {} *based','I want to know where {} *lives','What *city should I enter for {}'],
 'job':['What *job title applies to {}','What is the *occupation of {}','What is the line of *work of {}',
        'What does {} do for a *living','How does {} make a *living','What line of *work is {} in'],
 'colour':['Which *colour would {} pick','What *color is the favourite of {}','What is the preferred *colour of {}',
           'Name {}’s favourite *hue','What is the *color {} likes most']}
SEP=['. ','. ','. ','. ','. ',', then ',' and then ', '; ']

def fragment(r,x,edge,passive):
    j=EDGES.index(edge)
    if passive:
        prefix=r.choice(['the person ','the one ','the individual ','whoever is ','the contact '])+('%'+PAST[edge]+' by ')
        if r.random()<.30:prefix=r.choice(ATTR[edge])
        return prefix.replace('%','$'+str(j+5))+x
    verb=edge[:-1] if x=='they' else edge
    if x not in PRON and r.random()<.17:verb=r.choice(VERBS[edge])
    return r.choice(NOUN)+' '+x+' $'+str(j+2)+verb

def example(r):
    name=r.choice(NAMES)
    edges=r.choices(EDGES,k=r.choices([0,1,2,3,4],[7,13,23,27,30])[0])
    goal=r.choice(FIELDS) if r.random()<.94 else r.choice(GOALS[6:])
    intro=''
    x=name
    if r.random()<.22:
        intro=r.choice(['Start with ','Begin at ','Take ','Think of '])+name+r.choice(SEP)
        x=r.choice(PRON+SUBJ)
    i=0
    while i<len(edges):
        size=min(len(edges)-i,r.choice([1,2,2,2,3,3,4]))
        voice=[bool(r.randrange(2)) for _ in range(size)]
        if size>1 and r.random()<.50:voice[:2]=[False,True]
        if x!=name and not voice[0] and r.random()<.50:x=r.choice(PRON)
        if voice[0] and x in PRON:x=r.choice(SUBJ)
        for f,passive in zip(edges[i:i+size],voice):
            x=fragment(r,x,f,passive)
        i+=size
        if i<len(edges) or r.random()<.35:
            if i<len(edges) and r.random()<.35:
                f=edges[i]
                tag='$'+str(2+EDGES.index(f))
                x+=' '+tag+f+' '+r.choice(['someone','somebody','another person','a new contact'])
                i+=1
                intro+=x+r.choice(SEP)
            else:intro+=r.choice(INIT)+x+r.choice(SEP)
            x=r.choice(SUBJ+REF)
    if goal in EDGES and x in SUBJ+REF+PRON and r.random()<.48:
        last=r.choice(['Who do they *','Whom do they *','Which person do they *'])+goal[:-1]+r.choice(['',' in turn',' next'])
    else:
        if x in PRON:x=r.choice(SUBJ)
        choices=OTHER[goal] if goal not in FIELDS else GOAL_EXTRA[goal]*3+END[goal]+EXTRA[goal]+FRAMES[goal]
        last=r.choice(choices).format(x)
    q=r.choice(['','','','Just wondering, ','Please, ','One more question. '])+intro+last+r.choice(TAIL)
    labels=[]
    for mark,w in re.findall(r"(\$[2-7]|[*^]|)([^\W_]+|[^\w\s])",q):
        labels.append(1 if mark=='^' else GOAL+GOALS.index(goal) if mark=='*' else int(mark[1:]) if mark else 0)
    assert sum(2<=k<GOAL for k in labels)==len(edges) and sum(k>=GOAL for k in labels)==1
    text=' '.join(re.sub(r"\$[2-7]|[*^]",'',q).split())
    return text,{name:r.choice(PERSON)},edges+[goal],labels

def stream(seed,n):
    r=random.Random(151100+seed)
    legacy=varied(seed+150,n)
    for _ in range(n):
        if r.random()<.40:yield next(legacy)
        else:
            row=example(r)
            while len(row[-1])>79:row=example(r)
            yield row
