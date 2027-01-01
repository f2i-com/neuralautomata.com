"""Surface/action pairs. Names are local randomly permuted IDs, never inferred from order."""
import random
from .tokens import I,FIELDS,GROUPS,PERSON,SOURCE,WORDS
VERB={'trusts':'trust','helps':'help','follows':'follow'}
def surface(p,f,v):
    if f in VERB:return f'{p} {f} {v}.'
    if f=='city':return f'{p} lives in {v}.'
    if f=='colour':return f'{p} likes {v}.'
    return f'{p} works as a {v}.'

def question(p,fields):
    for f in fields[:-1]:p=f'the person {p} {f}'
    f=fields[-1]
    if f in VERB:return f'Who does {p} {VERB[f]}?'
    if f=='city':return f'Where does {p} live?'
    if f=='job':return f'What is {p}’s job?'
    return f'What colour does {p} like?'

def say(c,source,s,names):
    return [I['SAY'],I[source],*c.text(s,names),I['ACT']]

def render_prompt(p,f,v):
    return [I['REPLY'],I[p],I[f],I[v],I['ACT']]

def reply(p,f,v):
    if v=='Unknown':return "I don't know."
    if v=='Conflict':return 'The sources disagree.'
    return surface(p,f,v)

def record(c,r,kind):
    a,b,d=r.sample(PERSON,3)
    names={'Alex':a,'Blair':b,'Jo':d}
    inv={v:k for k,v in names.items()}
    f=r.choice(FIELDS)
    v=r.choice(GROUPS[f]) if f not in VERB else b
    obj=inv.get(v,v)
    src=r.choice(SOURCE)
    if kind=='realise':
        if r.random()<.21:v=r.choice(('Unknown','Conflict'))
        return render_prompt(a,f,v),c.text(reply('Alex',f,inv.get(v,v)),names)+[I['STOP']]
    if kind=='plan':
        depth=r.choices([1,2,3],[.45,.4,.15])[0]
        fields=[r.choice(tuple(VERB)) for _ in range(depth-1)]+[f]
        s=question('Alex',fields)
        if r.random()<.24:s=r.choice(['Please tell me, ','So, ','Hey, '])+s
        goal=['READ',a,*fields]
    elif kind=='social':
        greeting,answer=r.choice([('Hey there!','Hi!'),('G’day','G’day!'),('Thanks heaps!','No worries.'),
          ('Thank you','You’re welcome.'),('Morning!','Good morning!'),('Hello!','Hello!')])
        return say(c,src,greeting,names),[I['REPLY'],*c.text(answer),I['STOP']]
    elif kind=='clarify':
        s=r.choice(['She lives there.','He trusts Blair.','Alex or Blair?','They moved.','Alex might live in Perth.',
                   'Alex and Blair moved. Where does she live?', 'I was joking.', 'Who?', 'Maybe Alex helps Blair.'])
        goal=['CLARIFY']
    else:
        s=surface('Alex',f,obj)
        goal=['WRITE',a,f,v]
        q=r.random()
        if q<.1:
            s='I retract that '+s
            goal=['RETRACT',a,f]
        elif q<.25:
            s=r.choice(['Maybe ','It is possible that ','It is not true that ','In the past, '])+s
            goal=['CLARIFY']
        elif q<.39:s=r.choice(['Actually, ','Correction, ','I meant '])+s
        elif q<.53:s=r.choice(['Jo told me that ','According to Jo, '])+s
        elif f=='city' and q<.75:s=r.choice([obj+' is where Alex lives.','Alex calls '+obj+' home.','Alex moved to '+obj+'.'])
        elif f in VERB and q<.70:s=f'Blair is the one Alex {f}.'
    return say(c,src,s,names),[I[k] for k in goal]+[I['STOP']]

def examples(c,phase,step,seed,n):
    r=random.Random((phase*10000000+step)*7919+seed)
    if phase==2:mix=(['event','realise','plan'],[.5,.3,.2])
    elif phase==3:mix=(['event','plan','realise','clarify'],[.34,.46,.1,.1])
    else:mix=(['realise','event','plan','social','clarify'],[.28,.1,.12,.25,.25])
    return [record(c,r,kind) for kind in r.choices(*mix,k=n)]
