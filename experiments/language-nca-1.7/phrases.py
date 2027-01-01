"""Second-round data. Span marks exist only inside this synthetic generator."""
import random,re
from lnca.speech import tagged,NAMES,FRAMES,SIMPLE
from lnca.tokens import PERSON,FIELDS
from flex import EDGES,GOALS,INVERSE

PAST={'trusts':'trusted','follows':'followed','helps':'helped'}
OTHER={
 'city':['What *city is {} from','Tell me where {} *lives','The *city of {}','Where is {} *living now',
 'What place does {} call *home','Give the *city of residence of {}','Which *city do they live in, referring to {}',
 'I need the *city for {}','Tell me the home *city of {}','Where is {} currently *living','{} lives in which *city',
 'Give me {}’s home *city','Name the *city {} calls home','What is {}’s *hometown'],
 'colour':['Which *colour is {} into','Name {}’s favourite *colour','What is the preferred *color for {}',
 'Which *colour does {} like the most','Tell me what *color {} likes','Give me {}’s favorite *hue',
 'Name the *colour {} loves','What is the favourite *colour of {}','Which *shade would {} pick'],
 'job':['What *work does {} do','What is it that {} does for a *living','Tell me the *profession of {}',
 'Give me {}’s *occupation','How does {} make a *living','What does {} do as a *job',
 'Tell me what {} does for *work','Name the *job held by {}','Which *job is listed for {}','What *job is {} doing'],
 'trusts':['Who has the *trust of {}','Name the one *trusted by {}','Give me the person {} *trusts',
 'Who is it that {} *trusts','Who would {} *trust','Which person does {} *trust','Name someone {} *trusts'],
 'helps':['Name someone {} *helps out','Who gets a *helping hand from {}','Who receives *help from {}',
 'Tell me who {} *helps','Name whoever {} *helps','Which person is *helped by {}','Who is given a *hand by {}'],
 'follows':['Name the one {} *follows','Who is it {} *follows','Which person is *followed by {}',
 'Who is {} *following','Tell me who {} *follows','Name someone {} *follows']}
for f in EDGES:
    other='inverse:'+f
    OTHER[f].extend(['Who does {} *'+f[:-1],'Which person is *'+PAST[f]+' by {}','Give the name of the person {} *'+f,
                     'Who is *'+PAST[f]+' by {}','Who does {} *'+f[:-1]+' these days'])
    OTHER[other]=['Who *'+f+' {}','Which person *'+f+' {}','Name the people who *'+f[:-1]+' {}',
        'Who is {} *'+PAST[f]+' by','Who are the ones that *'+f[:-1]+' {}','Name everyone who *'+f+' {}',
        'Who else *'+f+' {}','Which people *'+f[:-1]+' {}','Tell me who *'+f+' {}','Who has *'+PAST[f]+' {}']
OTHER['inverse:follows']+=['Who are {}’s *followers','Name every *follower of {}']
OTHER['inverse:trusts']+=['Who places *trust in {}','Whose *trust does {} have']
OTHER['inverse:helps']+=['Who does {} receive *help from','Who gives {} a *hand','Who offers {} *assistance']
REJECT=['Which city did {} live in last year','What was {}’s first job','Who did {} trust yesterday',
 'Who does {} not trust','Who does {} never follow','Who does {} not help','Who no longer follows {}',
 'Where did {} live before','What colour does {} hate','What was {}’s favourite colour as a child',
 'What will {} do tomorrow','What is the phone number of {}','Who is the father of {}',
 'Who is related to {}','When was {} born','What is the favourite movie of {}','How old is {}',
 'What is the last name of {}','Give me the address of {}','What is {}’s email','How much does {} earn',
 'Who does {} love','Who has {} never helped','Where did {} travel','What is the height of {}',
 'What type of food does {} like','What does {} like','What is the surname of {}','What about {}',
 'Who is {}','When did {} start work','How many people does {} trust','What city did {} move from']
LEAD=['','','','So, ','Please ','Can you tell me ','Could you remind me, ','For a moment, ',
 'Quick question. ','Would you mind telling me ','I wonder, ','I’m wondering, ','I would like to know, ']
TAIL=['?','?','','.',' now?',' again?',' please.',' right now?',' by the way?',' these days?',', by the way?']
REFER=['the last person','that person','this person','the latter','the one you just found','this individual',
       'the previous person','the recipient','the next one','that one','the same person']
def link(r,f,x):
    return r.choice(['who '+x+' @'+f,'the person '+x+' @'+f,'the one @'+PAST[f]+' by '+x,
                     'whoever '+x+' @'+f,'the individual @'+PAST[f]+' by '+x,'the one '+x+' @'+f])
def build(r,name,fields,negative):
    intro=''
    x=name
    for f in fields[:-1]:
        if r.random()<.4:
            x='the '+r.choice(['person ','one ','person whom ','friend '])+x+' @'+f
        else:
            kind=r.randrange(4)
            if kind==0:intro+=x+' @'+f+' someone. '
            elif kind==1:intro+=r.choice(['Find ','Go to ','Look up ','Start with ','Take ','Identify '])+link(r,f,x)+'. '
            elif kind==2:intro+=r.choice(['First find ','Next find ','Take ','Find '])+link(r,f,x)+', then '
            else:intro+=r.choice(['Check ','Look at ','Find out '])+link(r,f,x)+' and '
            x=r.choice(REFER)
    f=fields[-1]
    if negative:frame=r.choice(REJECT)
    elif f in FIELDS and r.random()<.4:frame=r.choice(FRAMES[f])
    else:frame=r.choice(OTHER[f])
    return r.choice(LEAD)+intro+frame.format(x)+r.choice(TAIL)

def examples(seed,n,simple=False):
    r=random.Random(seed)
    for i in range(n):
        name=r.choice(NAMES)
        prefix=[r.choice(EDGES) for _ in range(r.randrange(3))]
        p=r.random()
        if p<.32:
            fields=prefix+[r.choice(FIELDS)]
            text=tagged(r,fields,name,r.random()<.38)
        else:
            negative=p>=.8
            fields=prefix+[r.choice(INVERSE if .68<=p<.8 else FIELDS)]
            text=build(r,name,fields,negative)
            if negative:fields=[]
        labels=[]
        j=0
        for mark,w in re.findall(r"([*@]?)([^\W_]+|[^\w\s])",text):
            if mark=='@':
                labels.append(1+EDGES.index(prefix[j]))
                j+=1
            elif mark=='*':labels.append(4+GOALS.index(fields[-1]))
            else:labels.append(0)
        assert j==len(prefix) and sum(k>=4 for k in labels)==int(bool(fields))
        yield text.replace('*','').replace('@',''),{name:r.choice(PERSON)},fields,labels
