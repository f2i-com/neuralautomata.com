"""Second recipe extends the short grammar with possessives and pronoun clauses."""
import re,random
from language import START,GOALS,EDGES,LEAD,TAIL,EXTRA,FRAMES,OTHER,SEPARATE,INVALID,PAST,NAMES,PERSON,FIELDS
from language import generate as basic
from syntax13 import GOAL
VERBS={
'trusts':['trusts','trusts','has faith in','relies on','places trust in','puts their trust in','puts her trust in','puts his trust in','counts on'],
'helps':['helps','helps','assists','lends a hand to','helps out','offers help to','gives a helping hand to','supports','gives help to'],
'follows':['follows','follows','is following','trails','follows closely','tracks','keeps following']}
NOUN=['the ^person','the ^person','the ^one','^whoever','the ^individual','the ^person whom','the ^person that','the ^friend']
REF=['that person','the person just found','the last person','the latter','that individual','this person',
     'the current person','that one','this last one','this individual','the recipient','the second person',
     'the one just found','this trusted person','the next recipient','that followed person','the person at the end',
     'the final person','the last one','this second person','this third recipient','that someone','the one in question']
END={
 'city':['Where does {} *live','What *city does {} call home','Where is {} *living','Tell me where {} *lives',
         'Name the *city {} lives in','Where can {} be *found','Which *town does {} live in','What *city is {} based in'],
 'colour':['What *colour is {}’s favourite','Name the preferred *colour of {}','Tell me the *color {} likes most',
           'What is the favorite *colour of {}','Which *hue does {} like','Which *colour does {} favour'],
 'job':['What is the *occupation of {}','What is the *job of {}','What does {} do for a *living','How does {} make a *living',
        'What *profession does {} have','Which line of *work is {} in','Tell me how {} earns a *living','Give the *job title of {}'],
 'helps':['Who receives *help from {}','Who does {} lend a *hand to','Who gets a *hand from {}','To whom does {} give *assistance',
          'Who is the recipient of {}’s *help','Who does {} *help out'],
 'trusts':['In whom does {} put their *trust','Who has the *confidence of {}','Who does {} have *faith in','In whom does {} have *faith'],
 'follows':['Who is {} *following','Whom is {} *following','Whose lead does {} *follow','Who is it that {} *follows']}
for f in EDGES:
    END[f]+=['Who is *'+PAST[f]+' by {}']*6+['Who’s *'+PAST[f]+' by {}','Which person is *'+PAST[f]+' by {}',
        'Who does {} *'+f[:-1],'Whom does {} *'+f[:-1],'Who is it that is *'+PAST[f]+' by {}',
        'Give me the name of the one *'+PAST[f]+' by {}','Which person does {} *'+f[:-1]]
def component(r,x,f):
    j=EDGES.index(f)
    if r.random()<.49:
        options=['the person $'+str(5+j)+PAST[f]+' by {}']*4+['the individual $'+str(5+j)+PAST[f]+' by {}','the one $'+str(5+j)+PAST[f]+' by {}',
                 'the person who is $'+str(5+j)+PAST[f]+' by {}','whoever is $'+str(5+j)+PAST[f]+' by {}']
        if f=='helps':options.extend(['the recipient of $7help from {}','the one $7assisted by {}','whoever gets $7help from {}'])
        return r.choice(options).format(x)
    if f=='helps' and r.random()<.2:return 'the ^recipient of '+x+'’s $4help'
    if f=='trusts' and r.random()<.12:return 'the ^one with '+x+'’s $2trust'
    return r.choice(NOUN)+' '+x+' $'+str(2+j)+(f if r.random()<.60 else r.choice(VERBS[f]))
def complex_example(r):
    name=r.choice(NAMES)
    rels=r.choices(EDGES,k=r.choices([0,1,2],[.12,.26,.62])[0])
    last=(r.choice(FIELDS) if r.random()<.93 else r.choice(GOALS[6:])) if r.random()>.13 else None
    x=name
    intro=''
    for i,f in enumerate(rels):
        tag='$'+str(2+EDGES.index(f))
        if r.random()<.31:
            if i and x in REF and r.random()<.7:
                fragment=r.choice(['Find who they ','Take whoever they ','Look up whom they ','See who they ','Go to the person they '])+tag+f[:-1]
            else:
                opts=[x+' '+tag+f+' somebody',x+' '+tag+f+' a person',x+' '+tag+f+' someone',
                      'Look up whom '+x+' '+tag+f,'See who '+x+' '+tag+f, 'Find the person '+x+' '+tag+f]
                if f=='helps':opts+=['Someone gets $7help from '+x,x+' $4lends somebody a hand',x+'’s $4help goes to someone']
                fragment=r.choice(opts)
            intro+=fragment+r.choice(SEPARATE)
            x=r.choice(REF)
        else:
            x=component(r,x,f)
            if r.random()<.38:
                intro+=r.choice(START)+x+r.choice(SEPARATE)
                x=r.choice(REF)
    if last is None:frame=r.choice(INVALID)
    elif last in FIELDS:
        frame=r.choice(END[last] if r.random()<.64 else OTHER[last]+FRAMES[last]+EXTRA[last])
    else:frame=r.choice(OTHER[last])
    if last in EDGES and x in REF and r.random()<.38:
        prompt=r.choice(['Who do they *','Which person do they *','Whom do they *'])+last[:-1]
    elif last in FIELDS and x in REF and r.random()<.3:
        prompt={'city':'What *city do they call home','job':'What is their *job','colour':'Which *colour do they like',
                'trusts':'Who do they *trust','helps':'Who do they *help','follows':'Who do they *follow'}[last]
    else:prompt=frame.format(x)
    text=r.choice(['','','By the way, ','Please tell me, ','So, ',*LEAD])+intro+prompt+r.choice(TAIL)
    labels=[]
    for mark,w in re.findall(r"(\$[2-7]|[*^]|)([^\W_]+|[^\w\s])",text):
        if mark=='^':v=1
        elif mark=='*':v=GOAL+GOALS.index(last)
        elif mark:v=int(mark[1:])
        else:v=0
        labels.append(v)
    q=re.sub(r"\$[2-7]|[*^]",'',text)
    assert sum(v>=GOAL for v in labels)==int(last is not None)
    assert sum(2<=v<GOAL for v in labels)==len(rels)
    return ' '.join(q.split()),{name:r.choice(PERSON)},rels+[last] if last else [],labels

def varied(seed,n):
    r=random.Random(11300+seed)
    prior=basic(seed,n)
    for i in range(n):
        yield next(prior) if r.random()<.53 else complex_example(r)
