"""Synthetic supervision. Path positions are assigned when a phrase is written."""
import random,re
from variety import varied, END,VERBS,REF
from language import INVALID,LEAD,TAIL,START,SEPARATE,NAMES,PERSON,PAST,OTHER,EXTRA,FRAMES,EDGES,GOALS,FIELDS
TOKEN=r"[^\W_]+|[^\w\s]"

def annotated(seed,n,limit):
    """Yield text, marked role positions, and the construction-time operation IDs."""
    r=random.Random(seed)
    for _ in range(n):
        depth=r.randint(2,limit)
        goal=r.choice(GOALS)
        edges=r.choices(EDGES,k=depth-1)
        name=r.choice(NAMES)
        x=name
        lead=''
        for i,f in enumerate(edges):
            if r.randrange(2):
                x=r.choice(['the person ','the individual ','whoever is ','the one '])+f'~{i}'+PAST[f]+' by '+x
            else:
                x=r.choice(['the ^person ','the ^one ','^whoever ','the ^individual '])+x+f' @{i}'+r.choice(VERBS[f])
            if r.random()<.34:
                lead+=r.choice(START)+x+r.choice(SEPARATE)
                x=r.choice(REF)
        frame=r.choice(OTHER[goal]+(EXTRA[goal]+END[goal]+FRAMES[goal] if goal in FIELDS else []))
        q=lead+frame.format(x).replace('*','*'+str(depth-1))+'?'
        labels=[]
        for mark,num,w in re.findall(r'([~@*^]?)(\d?)('+TOKEN+')',q):
            role={'~':'prefix','@':'link','*':'target','^':'open','':''}[mark]
            labels.append((w,role,int(num) if num else None))
        assert sorted(t[2] for t in labels if t[2]!=None)==list(range(depth))
        yield labels

# These frames can contain embedded descriptions, including otherwise valid lookups.
NO=[
 'Who used to help {}','Where has {} lived before','What job did {} have before this one',
 'Which colour did {} prefer as a child','Who was trusted by {} in the past','Who did {} first help',
 'Which city was {} living in last year','Who was the last person {} followed','Who has {} ever followed',
 'Who was helped by {} yesterday','Who was previously trusted by {}','Where did {} grow up',
 'Where will {} live next year','Who is {} going to follow','Who might {} trust',
 'If {} moved tomorrow what city would they choose','Suppose {} changed careers, what job would they take',
 'Who would {} help if they could','Predict the next person {} follows','Where would {} rather live',
 'What will be the next job of {}','Who should {} follow','Who could {} help in the future',
 'Whom does {} not trust','Who is not followed by {}','Who is never helped by {}',
 'Who does {} never help','Who would {} refuse to follow',"Who doesn't {} trust",
 "Who won't {} help","Which person isn't trusted by {}","Which colour doesn't {} like",
 'Who does {} avoid following','Which colour is least liked by {}','Name someone {} does not help',
 'How come {} follows them','Why does {} live in that city','What makes {} trust someone',
 'Explain why {} likes that colour','What is the reason {} helps that person','Why is that person trusted by {}',
 'Why does {} follow anyone','How did {} get that job','How does {} help others','What made {} choose that job',
 'How old is {}','Which school does {} attend','Where does {} study','What is the address of {}',
 'Which country is {} from','What is the favourite meal of {}','What is the phone number of {}',
 'Where does {} work','What company employs {}','What is the salary of {}','Which street is home to {}',
 'Which sport does {} like','What is {}â€™s middle name','What is the eye colour of {}','What music does {} like',
 'What is the colour of {}â€™s car','Which city was {} born in','What is the capital of the country {} lives in',
 'Who is the closest friend of {}','Who admires {}','Who does {} hate','Who is related to {}',
 'Who works with {}','Who is the boss of {}','Who does {} live with','Who is the partner of {}',
 'Who is married to {}','Who is {} dating','Who reports to {}','Who does {} know',
 'Who does {} like best','Who does {} teach','Who does {} pay','Who does {} support financially',
 'Does {} help the person they follow','Is {} trusted by more than one person',
 'How many people trust {}','Which two people does {} help','Does {} follow the same person they trust',
 'Who besides {} lives in the same city','Which friends of {} share their favourite colour',
 'How often does {} help people','How long has {} been doing that job',
 'What are the city and job of {}','Who does {} both trust and help','Who does {} trust more',
 'When did {} start following them','How far is it to the city where {} lives',
 'Can you compare {} and the person they trust','Is the person {} helps a doctor'
]+INVALID

def support_stream(seed,n):
    """Balanced teachable and out-of-schema prompts with the same random contexts."""
    r=random.Random(91000+seed)
    old=varied(10000+seed,n)
    for j in range(n):
        if r.random()<.40:
            q,reg,fields,_=next(old)
            yield q,reg,int(bool(fields))
            continue
        name=r.choice(NAMES)
        x=name
        lead=r.choice(['','','','Please, ','Can you tell me, ','Just wondering, ',*LEAD])
        for f in r.choices(EDGES,k=r.choice([0,0,0,1,1,2,2])):
            if r.random()<.5:x=r.choice(['the person ','the one ','the individual '])+PAST[f]+' by '+x
            else:x=r.choice(['the person ','whoever ','the one '])+x+' '+r.choice(VERBS[f])
            if r.random()<.4:
                lead+=r.choice(START)+x+r.choice(SEPARATE)
                x=r.choice(REF)
        ok=int(r.random()<.33)
        if ok:
            goal=r.choice(GOALS)
            fmt=r.choice(OTHER[goal]+(EXTRA[goal]+END[goal]+FRAMES[goal] if goal in FIELDS else []))
        else:fmt=r.choice(NO)
        text=lead+fmt.format(x).replace('*','')+r.choice(TAIL)
        yield ' '.join(text.split()),{name:r.choice(PERSON)},ok

# The second classifier sees varied neutral wording and unanswerable requests
# inside a normal-looking conversation. Nothing here runs at inference time.
NEUTRAL=[
 'Do you happen to know','Out of curiosity','Can you find out','For the record',
 'I was just wondering','This is the person I have in mind','I need to know',
 'Could you please tell me','The following is a question','Please remind me',
 'Can you work this out','I am trying to remember','Here is another question',
 'Some context first','I have another example','I am after the current answer',
 'One quick thing','I need your help','Start from here','In the information you have',
 'First of all','As a follow up','Based on the latest reports','The person mentioned earlier',
 'Let me put this differently','What I mean is','Use the records we already have',
 'Think about that person','I want to ask something','Someone mentioned this to me',
 'Can you go back to that','From there','One more step','From what you know',
 'As far as you know','I keep forgetting','To be clear','Just checking',
 'If you know','In your own words','Give me the answer','I have a question']
MORE_NO=[
 'Name the city {} used to live in','Before moving where was {} living','Who has {} helped in the past',
 'Who no longer trusts {}','Which person stopped helping {}','What was the previous job of {}',
 'How many people follow {}','How many are helped by {}','Who has never trusted {}',
 'List everyone except the person {} follows','Name someone other than the one {} trusts',
 'Does the person {} trusts live there','Why was that the choice of {}',
 'Which of the people {} knows is older','What is the first name of the sibling of {}',
 'Suppose {} had a different job, where would they live','What if {} chose another person to help',
 'Where is {} likely to live in future','Which colour will {} prefer when they grow up',
 'Whose city is closer to the city of {}','What does {} own','Who did {} call',
 'Who else has the same job as {}','Which restaurant does {} like','When will {} arrive',
 'Who is the parent of {}','Whose child is {}','Where does the brother of {} live',
 'Who lives next door to {}','What is the birthday of {}','Who is {} in love with',
 'What job does {} wish they had','Who helps {} most often','Is {} older than their friend',
 'Who lives in the same city as {}','Which animal does {} like','What do people say about {}']
def robust_stream(seed,n):
    r=random.Random(seed+34017)
    for q,reg,ok in support_stream(seed,n):
        if not ok and r.random()<.26:q=r.choice(MORE_NO).format(next(iter(reg)))+'?'
        if r.random()<.58:q=r.choice(NEUTRAL)+r.choice([', ','. ',' '])+q
        if r.random()<.45:
            # Decouple unusual or unseen words from support, including local contexts.
            parts=q.split()
            j=r.randrange(len(parts)+1)
            pieces=r.choice(NEUTRAL).lower().split()
            if r.random()<.55:pieces=[r.choice(pieces)]
            parts[j:j]=pieces
            q=' '.join(parts)
        yield q,reg,ok


def mixed_stream(seed,n):
    # Older public evaluation sets become labelled development examples for
    # the support decision only. Never use 1.4 challenge questions.
    from lnca.io import ROOT
    import json
    r=random.Random(seed+71267)
    archive=[]
    for key in ['fresh','round2-panel','v13/panel','unsupported','round2-unsupported','v13/unsupported']:
        for row in json.loads((ROOT/f'fixtures/{key}.json').read_bytes()):
            # These older challenge sets predate terminal inverse queries.
            # Exclude the entire ambiguous group, including compound inverse requests.
            if row.get('reason') in ['inverse_relation','reverse']:continue
            if len(row.get('fields',[]))<=3:
                archive.append((row['question'],row['start'],int('fields' in row)))
    for q,reg,ok in robust_stream(seed,n):
        if r.random()<.13:
            q,who,ok=r.choice(archive)
            reg={who:r.choice(PERSON)}
        yield q,reg,ok
