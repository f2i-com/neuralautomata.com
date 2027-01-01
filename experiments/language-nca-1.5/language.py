"""Short question synthesis. Markers are training labels only, stripped before encoding."""
import random,re
from phrases import examples as old_examples,OTHER,PAST,LEAD,TAIL,REJECT
from lnca.speech import NAMES,FRAMES
from lnca.tokens import FIELDS,PERSON
from syntax13 import EDGES,GOALS,GOAL

EXTRA={
'city':['What *city is home to {}','What *city is {} living in','Name the *city {} lives in',
        'In what *city can I find {}','Where is {} *based','What is {}’s *hometown',
        'Which *city is {} living in','Name their *city, meaning {}','I need the *location of {}',
        'What place does {} call *home','Tell me where {} *lives','Which *city is listed for {}'],
'colour':['Name the *colour {} favours','Which *color is the favourite of {}','What is {}’s preferred *shade',
          'Tell me the favourite *colour of {}','Which *color would {} pick first','What is {}’s favorite *color'],
'job':['What is the *profession of {}','Name the *occupation of {}','Which *job does {} do',
       'What does {} do for a *living','How does {} earn a *living','Tell me about {}’s *work',
       'What does {} do for *work','What is the line of *work of {}','What is {}’s *vocation'],
'trusts':['Who has the *trust of {}','Who is *trusted by {}','Who does {} put their *trust in','Who can {} *rely on'],
'helps':['Who is *helped by {}','Name the person *helped by {}','Who does {} give *help to','Who gets *help from {}'],
'follows':['Who is *followed by {}','Who does {} *follow','Who is {} *following','Name the one *followed by {}']}
INVALID=REJECT+[
 'What does {} not like','Who does {} dislike','Who did {} follow long ago','Who did {} once trust',
 'Who refuses to help {}','Why does {} trust anyone','Whom will {} help','What colour did {} like in the past',
 'Where did {} live last year','Which country does {} live in','Which street does {} live on',
 'What did {} do for work last year','How many followers does {} have','Who does {} avoid',
 'Who did {} help last week','Will {} move to a different city','How long has {} lived here',
 'Does {} trust anyone','Has {} ever helped anyone','Who does {} love','Where was {} born',
 'Who is the mother of {}','What is the name of {}’s pet','What is the favourite food of {}',
 'What is the date of birth of {}','How many people does {} help','Is {} a teacher','Is {} happy',
 'What is {}’s old address','What did {} do before','What is the former job of {}',
 'If {} moved, where would they go','What job will {} have later','Does {} like blue','When did {} arrive']
POST={
 'trusts':['trusts','has faith in','relies on','puts their trust in','has confidence in','puts trust in','counts on'],
 'follows':['follows','is following','follows closely','keeps following','tracks','trails'],
 'helps':['helps','helps out','assists','lends a hand to','gives help to','supports','aids']}
REFER=['that person','the person just found','that individual','the last person','this person','them',
       'the latter','the recipient','that one','this individual','the one just found','the last one']
START=['Find ','Locate ','First find ','Take ','Go to ','Look up ','Identify ','Start with ','Move to ','Consider ']
SEPARATE=['. ','. ','. ','; ',', then ',' and then ',' and ']

def noun(r,x,f,allow_passive=True):
    if allow_passive and r.random()<.57:
        who=r.choice(['the person','the one','the person','the individual','someone','whoever','the friend'])
        return who+' '+r.choice(['','','','who is ','that is '])+' ~'+PAST[f]+' by '+x
    op=r.choice(['the ^person','the ^person','the ^one','^whoever','the ^individual','the ^friend','^someone',
                 'the ^person whom','the ^person that','the ^one who'])
    verb=f if r.random()<.60 else r.choice(POST[f])
    return op+' '+x+' @'+verb

def build(r,name,relations,last):
    x=name
    text=''
    for i,f in enumerate(relations):
        x=noun(r,x,f)
        if r.random()<.38:
            text+=r.choice(START)+x+r.choice(SEPARATE)
            x=r.choice(REFER)
    if last is None:fmt=r.choice(INVALID)
    elif last in FIELDS:
        fmt=r.choice(FRAMES[last]+OTHER[last]+EXTRA[last])
    else:fmt=r.choice(OTHER[last])
    if r.random()<.18:
        decoy=r.choice([*EDGES,'green','red','paper','city','job','colour','trust','follow','help','fabric'])
        text=r.choice(['Ignore the word ','Disregard ','Skip ','Ignore '])+'"'+decoy+'". '+text
    if text and x in REFER and last=='city' and r.random()<.38:
        part=r.choice(['Where does that person *live','Which *city do they live in','Give me their home *city',
                       'What *city is home to them','Where do they *live','Tell me their *city'])
    else:part=fmt.format(x)
    return r.choice(LEAD+['','By the way, ','Please tell me, '])+text+part+r.choice(TAIL)

def generate(seed,n):
    r=random.Random(seed)
    prev=old_examples(seed+3961,n)
    for _ in range(n):
        if r.random()<.32:
            q,reg,fields,labels=next(prev)
            # Old questions were generated in traversal order. Preserve the existing labels.
            yield q,reg,fields,[0 if not v else v+1 if v<=3 else v+4 for v in labels]
            continue
        name=r.choice(NAMES)
        rels=[r.choice(EDGES) for _ in range(r.choices([0,1,2],[.14,.31,.55])[0])]
        last=r.choice(FIELDS if r.random()<.90 else GOALS[6:]) if r.random()>.18 else None
        text=build(r,name,rels,last)
        labels=[]
        for mark,w in re.findall(r"([~@*^]?)([^\W_]+|[^\w\s])",text):
            if mark=='^':v=1
            elif mark=='@':v=2+EDGES.index(next(f for f,vs in POST.items() if any(s.split()[0]==w for s in vs) and f in rels))
            elif mark=='~':v=5+EDGES.index(next(f for f in EDGES if PAST[f]==w))
            elif mark=='*':v=GOAL+GOALS.index(last)
            else:v=0
            labels.append(v)
        assert sum(v>=GOAL for v in labels)==int(last is not None)
        q=re.sub(r"[~@*^]",'',text)
        yield ' '.join(q.split()),{name:r.choice(PERSON)},rels+[last] if last else [],labels
