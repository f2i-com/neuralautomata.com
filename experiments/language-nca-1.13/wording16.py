"""Mark roles at generation time, before all annotation characters are removed."""
import re,random
from clauses import (GOAL,GOALS,EDGES,NAMES,PERSON,FIELDS,END,OTHER,FRAMES,EXTRA,
                     GOAL_EXTRA,PRON,SUBJ,INIT,fragment,example,stream)
from contrast import examples as prior_support

TOKENS=r"[^\W_]+|[^\w\s]"
YEARS=['1947','1973','1982','1994','2001','2009','2014','2016','2021']
LABELS=['Question number {}. ','Item {}. ','On form {}, ','Reference #{}. ','Entry {}. ',
        'Under reference {}, ','Question {}. ','For request {}, ','Step {}. ','Record ID {}. ',
        'For ticket {}, ','Query no. {}. ','Case number {}. ','Number {} on my list. ',
        'File {}. ','For entry number {}, ','ID {}. ','In row {}, ','Q {}. ','Task #{}. ',
        'Exercise {}. ','For the record labelled {}, ','Request {}. ','Use label {}. ']
POST_LABEL=[' on form {}',' (question {})',' for case {}',' for entry {}',
            ', reference {}',', question number {}',', ID {}',' for item {}',' for ticket {}',
            ' (no. {})',', request {}',' for the file marked {}']
TODAY=[' now',' at the moment',' today',' as of today',' as of now',' currently',' at present',
       ' according to the current record',' in the latest report',' these days',' right now']
HISTORY=[' as of {}',' as of {}',' as of {}',' in {}',' back in {}',' during {}',' for the year {}',
         ' as at {}',' at the end of {}',' before {}',' in June {}',' by {}',' as of January {}',
         ' according to the {} records',' around {}',' in the summer of {}',' at the start of {}',
         ' in the year {}',' as recorded in {}',' on the last day of {}',' prior to {}',' as of late {}']
PAST=[' last year',' back then',' previously',' in the past',' at the time',' two years ago',
      ' when they were younger',' before moving',' according to the old records',' last month',
      ' when they were a child',' several years ago',' in those days',' back in the day']
DENY=['Who used to live with {}','Which city was once home to {}','What was the job of {}',
      'Where did {} live','Whom did {} follow','Who did {} help','Who did {} trust',
      'What colour did {} prefer','Who was trusted by {}','Where was {} living',
      'What work did {} do','What was {}’s favourite colour','What was the previous city of {}',
      'What was the occupation of {}','Who helped {} last time','Who was {} following']
FRONT=['','', 'Please, ','Can you tell me, ','I was wondering, ','For my notes, ','Could you check, ',
       'I have a question. ','One thing I forgot. ','I need this for my notes. ','Please remind me, ']
TERMS={
 'colour':['Of all the *colours, which does {} like best','Which *colour would {} choose above all others',
           'What *shade is the favourite of {}','Can you tell me the *color {} prefers',
           'What is {}’s favourite *color','Name the *colour that {} prefers',
           'Which *hue is {} fondest of','What *color comes first for {}'],
 'job':['What is {}’s line of *work','How is {} *employed','What does {} do to earn a *living',
        'Give me the *occupation listed for {}','How does {} make a *living','What *job is on record for {}',
        'What is the *profession of {}','What sort of *work does {} do','What does {} do for *work'],
 'city':['Where is {} *based','Which *city would I list as home for {}','Give me {}’s place of *residence',
         'Which *city does {} live in','What *city is home to {}','In what *city is {} living',
         'What is {}’s home *town','Where would I find {} *living','What *city goes in the address for {}',
         'Name the *city {} lives in','What *city should I enter next to {}','Where does {} call *home',
         'Which *town does {} call home','Where does {} *reside'],
 'trusts':['Who can {} *count on','Who is it that {} *trusts','Who does {} have *confidence in',
           'Whom does {} *trust most','Who has earned the *trust of {}','Whom is {} *trusting'],
 'follows':['Whose lead does {} *follow','Who is {} *following','Whom does {} *follow',
            'Who is being *followed by {}','Whom does {} *follow in turn'],
 'helps':['Who receives *help from {}','Who is on the receiving end of {}’s *help',
          'Who benefits from {}’s *help','Who does {} *assist','Who does {} lend a *hand to']}
for f in EDGES:
    TERMS[f].extend([p+' the person {} *'+f for p in ['Name','I am looking for','Tell me the name of',
                     'Can you identify','Give me the name of','I want to know the name of']])
ACTIVE={
 'helps':['helps','helps','assists','offers help to','lends a hand to','supports'],
 'follows':['follows','follows','follows','is following','trails'],
 'trusts':['trusts','trusts','puts their trust in','relies on','has faith in','counts on']}
AGAIN=['that someone','the latter','the second person','this contact','that recipient','that person',
       'the individual just named','that next contact','the person at the end','the new contact','the last of them',
       'the person they found','the one you reached','that last one','this second recipient','that other person']

def template(r):
    name=r.choice(NAMES)
    links=r.choices(EDGES,k=r.choices([0,1,2,3,4],[14,14,26,24,22])[0])
    goal=r.choice(FIELDS)
    x=name
    lead=r.choice(FRONT)
    i=0
    while i<len(links):
        if r.random()<.56:
            count=min(len(links)-i,r.choice([1,2,2,2,3]))
            text=x
            for j in range(count):
                f=links[i+j]
                tag='$'+str(2+EDGES.index(f))
                if j:text+=r.choice([' who',' that',' who in turn',', who then'])
                text+=' '+tag+r.choice(ACTIVE[f])+' '+r.choice(['someone','somebody','a person','someone else','another person'])
            lead+=text+r.choice(['. ','. ','. ', ', then ', '; '])
            i+=count
            x=r.choice(AGAIN+SUBJ)
        else:
            count=min(len(links)-i,r.choice([1,2,2,3,4]))
            for j in range(count):
                before=bool(r.getrandbits(1))
                if not before and j==0 and x!=name and r.random()<.45:x=r.choice(PRON)
                x=fragment(r,x,links[i+j],before)
            i+=count
            if i<len(links) or r.random()<.25:
                lead+=r.choice(INIT)+x+'. '
                x=r.choice(AGAIN+SUBJ)
    frame=r.choice(TERMS[goal]*3+FRAMES[goal]+EXTRA[goal]+END[goal]+OTHER[goal])
    if goal in EDGES and x in AGAIN+SUBJ and r.random()<.33:
        prompt=r.choice(['Whom do they *','Who do they *'])+goal[:-1]+r.choice(['',' in turn',' next'])
    else:prompt=frame.format(x)
    return name,lead,prompt,links+[goal]

def identifier(r,lead,prompt,num):
    if r.random()<.26:return lead+prompt+r.choice(POST_LABEL).format(num)
    hint=r.choice(LABELS).format(num)
    return (lead+hint if r.random()<.55 else hint+lead)+prompt

def make_role(r):
    name,lead,prompt,fields=template(r)
    q=lead+prompt
    t=r.random()
    if t<.2:q=identifier(r,lead,prompt,r.choice(YEARS))
    elif t<.38:q+=r.choice(TODAY)
    q+=r.choice(['?','?','?','.',''])
    labels=[]
    for mark,_ in re.findall(r"(\$[2-7]|[*^]|)("+TOKENS+')',q):
        labels.append(1 if mark=='^' else GOAL+GOALS.index(fields[-1]) if mark=='*' else int(mark[1:]) if mark else 0)
    text=' '.join(re.sub(r'\$[2-7]|[*^]','',q).split())
    assert len(labels)==len(re.findall(TOKENS,text))
    assert sum(2<=k<GOAL for k in labels)==len(fields)-1 and sum(k>=GOAL for k in labels)==1
    return text,{name:r.choice(PERSON)},fields,labels

def role_stream(seed,n):
    r=random.Random(seed+16231)
    legacy=stream(seed+1600,n)
    for _ in range(n):
        if r.random()<.48:yield next(legacy)
        else:
            row=make_role(r)
            while len(row[-1])>78:row=make_role(r)
            yield row

def temporal_group(r):
    name,lead,prompt,_=template(r)
    prompt=prompt.replace('*','')
    lead=re.sub(r'\$[2-7]|\^','',lead)
    prompt=re.sub(r'\$[2-7]|\^','',prompt)
    num=r.choice(YEARS)
    reg={name:r.choice(PERSON)}
    present=lead+prompt+(r.choice(TODAY) if r.random()<.5 else '')
    code=identifier(r,lead,prompt,num)
    suffix=r.choice(HISTORY).format(num)
    historical=lead+prompt+suffix
    alternate=lead+suffix.strip()+', '+prompt
    t=r.random()
    if t<.25:alternate=lead+prompt+r.choice(PAST)
    elif t<.46:alternate=r.choice(DENY).format(name)
    elif t<.60:alternate=identifier(r,lead,prompt,num)+r.choice(PAST)
    elif t<.84:alternate=suffix.strip()+', '+lead+prompt
    return [(' '.join(q.split())+'?',reg,int(j<2)) for j,q in enumerate((present,code,historical,alternate))]

def gate_stream(seed,n):
    # Retain broad non-date negatives as well as the date contrasts.
    r=random.Random(seed+16541)
    old=prior_support(seed+1600,n)
    for _ in range(n//4):
        if r.random()<.46:
            yield next(old)[0],False
        else:
            block=temporal_group(r)
            while any(len(re.findall(TOKENS,q))>79 for q,_,_ in block):block=temporal_group(r)
            yield block,True
