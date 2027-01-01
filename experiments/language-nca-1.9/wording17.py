"""Synthetic current, labelled and as-of prompts. Annotations never enter the reader."""
import re,random
from wording16 import template,role_stream as replay,TOKENS,GOALS,GOAL,PERSON,PAST
from contrast import PAIRS,examples

LABELS="""request|class|form|ticket|record|thread|case|case file|ledger entry|helpdesk ticket|row|sheet|job card|catalogue entry|exercise|memo|page|card|issue|inquiry|list item|batch|docket|tracking code|survey response|work order|claim|question|report|item|slip|tag|reference|task|filing code|query|account|sample|application|worksheet|entry|problem|report ID|prompt|example|test|note|support request|item|question|case|entry|line|file|response|log entry|message|assignment|index card""".split('|')
IDS="""For L N, |With reference to L N, |I am on L N. |L N reads as follows. |L N. |L N, |My L is N. |On L N, |Under L N, |This is L N. |My L number is N. |Please use L N. |In L N, |According to L N, |See L N. |Record this as L N. |Regarding L N, |Mark this L N. |I have L N here. |I need the answer to L N. |Attached to L N, |The number on my L is N. |Listed as L N, |N is my L number. |L labelled N. |I am filling in L N. |N on my L. |For the L marked N, |I am checking L N. |L with number N. |Answer L N. |This one goes under L N. |L is numbered N. |L N asks this. |The L carries the number N. |Use N as the L. |In the file for L N, |Please answer the following for L N. """.split('|')
SUFFIX=""" for L N| on L N| (L N)| under L N|, L N|, for my L N|, recorded as L N|, referring to L N|, regarding L N| for the L numbered N| in L N| for the L marked N| according to L N""".split('|')
TIME="""as of Y|as of Y|as of Y|in Y|in Y|back in Y|back in Y|as at Y|during Y|at the close of Y|in the year Y|at the end of Y|by the end of Y|as things stood in Y|at the time of the Y report|according to the Y records|in late Y|according to records from Y|as recorded in Y|from the Y archive|for the year Y|as it stood in Y|as they stood in Y|looking back to Y|at year end Y|as of December Y|as of the end of Y|in Y's records|by Y|as reported in Y|on record in Y|in the records for Y|on file in Y|at that time in Y|circa Y|in our Y snapshot|at the end of the year Y|at the close of the year Y|in the Y snapshot|in the Y records|for Y|in June Y|as it was in Y|according to the records in Y|on the last day of Y""".split('|')
YEARS='1954 1968 1977 1989 1991 1993 1996 2000 2003 2006 2011 2013 2015 2017 2020 2022 2024'.split()
NEGATIVE=['What pet does X have','How old is X','Where was X born','Where does X work','Who employs X',
          'Why does X live there','When did X move','Who does X dislike','Which job did X quit',
          'How many people does X help','What was X paid','Which country is X from','When was X born',
          'Who did X not trust','Who did X never follow','What did X do before that','What city will X move to']
PAST_TENSE=dict(does='did',do='did',are='were',trusts='trusted',helps='helped',follows='followed',
                lives='lived',likes='liked',prefers='preferred',has='had',calls='called',receives='received',
                makes='made',gets='got',takes='took',gives='gave',assists='assisted',works='worked')
PAST_TENSE['is']='was'
def tense(text):
    return re.sub(r'\b[a-z]+\b',lambda m:PAST_TENSE.get(m[0],m[0]),text)

def label(r,num,tail=False):
    noun=r.choice(LABELS)
    if r.random()<.14:noun+=' '+r.choice(['code','reference','tag','identifier','ID','ref'])
    number=r.choice(['','','','','','number ','no. ','#','ID ','reference ','numbered ',''])+num
    return re.sub(r'\bL\b',noun,r.choice(SUFFIX if tail else IDS).replace('N',number))

def decorate(r,lead,prompt,dated,numbered):
    y,num=r.sample(YEARS,2)
    prefix=middle=suffix=post=''
    if dated:
        if r.random()<.68:prompt=tense(prompt)
        if r.random()<.50:lead=tense(lead)
        when=r.choice(TIME).replace('Y',y)
        k=r.randrange(5)
        if k==0:prefix=when+', '
        elif k==1:middle=when+', '
        else:suffix=' '+when
    if numbered:
        k=r.randrange(6)
        if k==0:suffix+=label(r,num,True)
        elif k==1:post=' '+label(r,num).strip(' ,')+'.'
        else:
            loc=label(r,num)
            if k==2:middle+=loc
            elif k==3:prefix+=loc
            else:prefix=loc+prefix
    text=prefix+lead+middle+prompt+suffix+r.choice(['?','?','?','.'])+post
    return ' '.join(text.split()),(y if dated else None)

def positive(r,kind):
    name,lead,prompt,fields=template(r)
    if r.random()<.34:
        pool={'trusts':['Who does {} *trust','Who is *trusted by {}','Name the person {} *trusts'],
              'helps':['Who does {} *help','Who is *helped by {}','Who gets *help from {}'],
              'follows':['Who does {} *follow','Who is *followed by {}','Name the person {} *follows'],
              'city':['Where does {} *live','What *city is home to {}','Which *city does {} live in'],
              'job':['What is the *job of {}','What does {} do for *work','What is {}’s *occupation'],
              'colour':['What is {}’s favourite *colour','What *colour does {} prefer','Which *color does {} like best']}
        # Use a simpler goal frame only for direct cases.
        if len(fields)==1:prompt=r.choice(pool[fields[0]]).format(name)
    q,year=decorate(r,lead,prompt,kind in ('past','both'),kind in ('id','both'))
    marks=[]
    for mark,_ in re.findall(r"(\$[2-7]|[*^]|)("+TOKENS+')',q):
        marks.append(1 if mark=='^' else GOAL+GOALS.index(fields[-1]) if mark=='*' else int(mark[1:]) if mark else 0)
    text=re.sub(r'\$[2-7]|[*^]','',q)
    assert len(marks)==len(re.findall(TOKENS,text))
    assert sum(2<=k<GOAL for k in marks)==len(fields)-1 and sum(k>=GOAL for k in marks)==1
    return text,{name:r.choice(PERSON)},fields,marks,year

def role_stream(seed,n):
    r=random.Random(seed+17863)
    old=replay(seed+1700,n)
    for _ in range(n):
        if r.random()<.36:yield next(old)
        else:
            kind=r.choice(['id','id','past','past','both','both','both'])
            row=positive(r,kind)
            while len(row[3])>79:row=positive(r,kind)
            yield row[:4]

BACK=['Where did X live','What city was home to X','Who did X trust','Who did X follow',
      'What job did X have','Who did X help','Who was helped by X','Who was followed by X',
      'What was the occupation of X','What did X do for a living','What was X’s favourite colour',
      'Where was X living','Who was X helping','Which person was trusted by X','Which city did X live in',
      'Who did X have faith in','What colour did X like','Whom did X assist','What was the job of X']
SEASONS=('spring summer autumn winter January February March April May June July August September October November December').split()

def gate_stream(seed,n):
    r=random.Random(seed+17791)
    old=(x for rows,_ in examples(seed+1900,n*4) for x in rows)
    for _ in range(n):
        while True:
            t=r.random()
            if t<.12:
                name,_,_,_=template(r)
                reg={name:r.choice(PERSON)}
                ok=int(r.random()<.48)
                name=r.choice([name,name,name,'the person '+name+' trusted','the person helped by '+name])
                prompt=r.choice(BACK).replace('X',name)
                if ok and r.random()<.3:prompt+=r.choice([' then',' at that time',' at the time'])
                q,y=decorate(r,'',prompt,ok,r.random()<.52)
            elif t<.41:
                q,reg,ok=next(old)
                q=q.replace('\xe2\u20ac\u2122','\u2019')
                # An explicit year used to be unsupported. Replay undated examples only.
                if re.search(r'\d',q):continue
                y=None
            elif t<.80:
                q,reg,_,_,y=positive(r,r.choice(['id','id','past','past','both','both','both']))
                ok=1
            else:
                name,lead,prompt,_=template(r)
                reg={name:r.choice(PERSON)}
                lead=re.sub(r'\$[2-7]|[*^]','',lead)
                prompt=re.sub(r'\$[2-7]|[*^]','',prompt)
                if r.random()<.33:
                    q,y=decorate(r,lead,prompt+r.choice(PAST),False,r.random()<.6)
                else:
                    bad=r.choice([r.choice(NEGATIVE),r.choice(r.choice(PAIRS[4:])).replace('{a}','city')])
                    q,y=decorate(r,'',bad.replace('X',name),r.random()<.52,r.random()<.65)
                ok=0
            if y and ok:
                if r.random()<.15:
                    month=r.choice(SEASONS)
                    q=q.replace(y,month+' '+y)
                if r.random()<.16:
                    q=q.rstrip('?.')+r.choice([' at the time?',' then?',' at that point?'])
            if len(re.findall(TOKENS,q))<=79:break
        yield q,reg,ok,y
