"""Matched contexts with supported twins and out-of-schema paraphrases."""
import random,re
from tasks14 import mixed_stream
from clauses import EDGES,GOAL_EXTRA,FIELDS,GOALS,FRAMES,EXTRA,END,OTHER,INIT,SUBJ,PRON,fragment,SEP,NAMES,PERSON,stream

# Each row asks twice about the same unsupported property of the same subject.
PAIRS=[
 ('Which {a} was home to X in Y','In Y what {a} did X live in'),
 ('Where did X live in Y','Give the city of residence of X in Y'),
 ('What city did X live in before moving','Which was the previous home city of X'),
 ('Who was X helping in Y','Name the person X helped back in Y'),
 ('Who did X trust previously','Name the one once trusted by X'),
 ('Which colour did X like best as a child','What was the childhood favourite colour of X'),
 ('What did X do for work in Y','In Y which job did X hold'),
 ('Who did X follow first','Who was the first person followed by X'),
 ('Who has stopped helping X','Who used to help X but no longer does'),
 ('Who is not trusted by X',"Who doesn't X trust"),
 ('Which person is never helped by X','Whom does X never help'),
 ('Which person does X avoid following','Who does X choose not to follow'),
 ('Who can be ruled out as a person X trusts','Whom can I exclude from the people X trusts'),
 ('Name a city that is not home to X','Which city does X not live in'),
 ('Which shade does X like least','What is the least favourite colour of X'),
 ('Who refuses to help X','Who is unwilling to assist X'),
 ('Who does X mistrust','Name someone X distrusts'),
 ('What is the reason X lives there','Why is that city home to X'),
 ('What led X to follow someone','Why does X follow that person'),
 ('What caused X to trust that person','Why does X put their trust in them'),
 ('Explain the reason for the favourite colour of X','Why is that colour the favourite of X'),
 ('What motivated X to choose that line of work','Why did X choose their occupation'),
 ('Why does X help that person','What makes X offer them help'),
 ('How come X settled in that city','What drew X to that city'),
 ('Who will X be following next year','Name the person X will follow next year'),
 ('If X moved away, where would they live','Which city would X choose if they moved'),
 ('Which career might X take up in the future','Predict the future job of X'),
 ('Who would X help if they could','Suppose X could assist somebody, who would it be'),
 ('What colour will X prefer later','Predict what colour X will like in future'),
 ('What city is X likely to live in next','Where do you expect X to live next'),
 ('Which person should X trust','Who would you recommend that X trust'),
 ('What town is X employed in','Which city does X work in'),
 ('Who employs X','What is the name of the employer of X'),
 ('What does X do in their spare time','Name the hobby of X'),
 ('Which is the favourite city of X','Name the city X likes most'),
 ('What colour is the shirt of X','Which colour shirt is X wearing'),
 ('Which colour are the eyes of X','What is the eye colour of X'),
 ('What is the birth city of X','Which city was X born in'),
 ('What is the favourite dish of X','Which meal does X like most'),
 ('What is the address of X','Which house does X live in'),
 ('What is the country of residence of X','Which country is home to X'),
 ('When is the birthday of X','What is the date of birth of X'),
 ('How old is X','Give the age of X'),
 ('What is X paid','How much does X earn'),
 ('Which languages does X speak','What languages are spoken by X'),
 ('Who raised X','Who brought X up'),
 ('Who is the supervisor of X','Who does X report to'),
 ('Who does X ask for advice','Name the adviser of X'),
 ('Who does X work alongside','Which people work with X'),
 ('Who shares a house with X','Who lives with X'),
 ('Name the best friend of X','Who is closest friends with X'),
 ('Whom does X admire','Who is admired by X'),
 ('Who is married to X','Name the spouse of X'),
 ('Name the sibling of X','Who is the brother or sister of X'),
 ('Which team does X play for','What is the team of X'),
 ('How many people does X trust','Give the number of people trusted by X'),
 ('How many people follow X','Count the followers of X'),
 ('How frequently does X help others','How often does X offer help'),
 ('How long has X lived there','For how many years has X lived in that city'),
 ('Is X helped by anyone','Does anyone help X'),
 ('Who is trusted by both X and the person they follow','Who do X and the person they follow trust in common'),
 ('Is the person X trusts the one they follow','Does X follow and trust the same person'),
 ('Who has the same job as X','Name somebody with the occupation held by X'),
 ('Is X older than the person they help','Is the person X helps younger than them'),
 ('Who else lives in the city X lives in','Who shares a home city with X'),
 ('What are the job and city of X','Give the occupation of X as well as their city'),
 ('What is the colour and job of X','Give both the favourite colour and profession of X'),
 ('Who follows more people, X or their friend','Does X follow more people than their friend'),
 ('Is X a teacher','Does X work as a teacher'),
 ('Is the favourite colour of X blue','Does X like blue best')]

def make_group(r):
    name=r.choice(NAMES)
    reg={name:r.choice(PERSON)}
    x=name
    lead=r.choice(['','','','Please, ','Just wondering, ','Can you tell me, ','Could I ask, ','For this question, '])
    for field in r.choices(EDGES,k=r.choice([0,0,1,1,2,2,3,4])):
        passive=bool(r.randrange(2))
        if not passive and x in SUBJ and r.random()<.5:x=r.choice(PRON)
        x=re.sub(r'\$[2-7]|\^','',fragment(r,x,field,passive))
        if r.random()<.38:
            lead+=r.choice(INIT)+x+r.choice(SEP)
            x=r.choice(SUBJ)
    f=r.choice(GOALS if r.random()<.24 else FIELDS)
    pool=OTHER[f]+(GOAL_EXTRA[f]+FRAMES[f]+END[f]+EXTRA[f] if f in FIELDS else [])
    supported=[t.format(x).replace('*','') for t in r.sample(pool,2)]
    y=str(r.choice([v for v in range(1980,2024) if v!=2012]))
    # Select a variety of dates while leaving the original date probe unseen here.
    kind='city'
    unsupported=[t.format(a=kind).replace('Y',y).replace('X',x) for t in r.choice(PAIRS)]
    return [(lead+t+'?',reg,int(i<2)) for i,t in enumerate(supported+unsupported)]

def examples(seed,n):
    assert n%4==0
    r=random.Random(150011+seed)
    prior=mixed_stream(seed+150,n)
    for _ in range(n//4):
        if r.random()<.36:
            yield [next(prior) for _ in range(4)],False
        else:
            rows=make_group(r)
            while any(len(re.findall(r'[^\W_]+|[^\w\s]',q))>79 for q,_,_ in rows):rows=make_group(r)
            yield rows,True
