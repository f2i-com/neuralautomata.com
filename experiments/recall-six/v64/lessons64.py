"""Paired fictional worlds. Every record is (history, actual writer request, target).
No app, challenge, private corpus or benchmark outputs are used."""
from lessons import VALUES, HELD, NAMES, ACK, OBJECTS, corpus
from lessons63 import conversations

DAYS='Monday Tuesday Wednesday Thursday Friday Saturday Sunday'.split()
ACTIONS=('acknowledge','listen','answer','advise','ask','clarify','switch','close')
def cue(action,text):
    return '['+action+']\n'+text

def pairs(group,r,dev=False):
    p=r.choice
    people=('Fabian Nalini Ivana Kiran Hanri Danae Joelle Orin Hayden Carlita Eleni Anouk Laurent Amari Gonzalo Renzo'.split() if dev else
            NAMES+' Grant Mark April Dawn Chase Hope Grace Pat Miles Lane Victor Wade Drew Amber Paige Max Robin Nick Reed'.split())
    pool=HELD if dev else VALUES
    earlier=corpus(r,dev,1000000)
    def cities():
        pair=r.sample(pool['city'],2)
        if r.random()<.38:
            pair[0]=p(people)+p(['port','field',' Creek','ville',' Bay','side','wick','ton'])
        return pair
    def old_world():
        h,q,y=None,None,None
        while not y:
            kind,h,q,y=next(earlier)
            if kind in ('action','uncertain'):y=None
        # Replace a whole literal in both the premises and the answer. Paired
        # worlds with yes/no answers instead change the polarity of the query.
        if kind=='boolean':
            q2=q.replace('ruled out','correct') if 'ruled out' in q else q
            if 'ruled out' in q:return [(h,q,y),(h,q2,'No.' if y=='Yes.' else 'Yes.')]
        for values in [people,*pool.values(),OBJECTS]:
            for old in values:
                if old in y.split() or y.endswith(' '+old+'.'):
                    choices=[s for s in values if s not in str((q,h,y))]
                    if not choices:continue
                    new=p(choices)
                    import re
                    subst=lambda s:re.sub(r'\b'+re.escape(old)+r'\b',new,s)
                    return [(h,q,y),([(subst(u),subst(a)) for u,a in h],subst(q),subst(y))]
        return None
    while True:
        a,b,c,d,e,f=r.sample(people,6)
        x,z=cities()
        u=p(ACK)
        n=r.random()
        if group=='old':
            if n<.46:
                duo=old_world()
                if duo:
                    yield duo
                    continue
            if .46<=n<.54:
                day,other=r.sample(DAYS[:4] if dev else DAYS[1:],2)
                order=r.random()<.5
                def weekday(x,z):
                    fact=f'It is {x}, not {z}.' if order else f'It is not {z} but {x}.'
                    return [(fact,u)],'What is the day now?',f'The day is {x}.'
                yield [weekday(day,other),weekday(other,day)]
                continue
            depth=r.randrange(4)
            k=p(['city','city','pet','hobby','job','instrument','friend'])
            if k=='friend':x,z=e,f
            elif k!='city':x,z=r.sample(pool[k],2)
            def fact(s,v):
                article='an' if v[:1] in 'aeiou' else 'a'
                return s+' '+{'city':'lives in ','pet':'has a ','job':'works as '+article+' ',
                    'hobby':'enjoys ','instrument':'plays the ','friend':'is friends with '}[k]+v+'.'
            who=[a,b,c,d][:depth+1]
            path=[f'{s} is friends with {t}.' for s,t in zip(who,who[1:])]
            subj=a+p(["'s friend","’s friend"])*depth
            question=p(['','So, ','','Just checking, ','Please, '])+{
              'city':p([f'Where does {subj} live?',f'Which city does {subj} live in?']),
              'pet':f'What pet does {subj} have?', 'job':f'What does {subj} do for work?',
              'hobby':f'What does {subj} enjoy?', 'instrument':f'What instrument does {subj} play?',
              'friend':f'Who is friends with {subj}?'}[k]
            ids=list(range(depth+1))
            if r.random()<.46:r.shuffle(ids)
            hist=p([[],[('Can we go over some things?',u)],[('Hey there','Hi!'),('One more question.',u)]])
            stale=r.random()<.42
            def path_side(v,w):
                target=fact(who[-1],v)
                proof=path+[target]
                prior=hist+([(fact(who[-1],w),u),('Actually, '+target,p(ACK))] if stale else [])
                return prior,' '.join(proof[i] for i in ids)+'\n'+question,target
            yield [path_side(x,z),path_side(z,x)]
        elif group=='entity':
            h=p([[],[('Hi!','How are things?')],[(f'{c} is a friend of {d}.',u)]])
            k=p(['city','city','city','job','hobby','pet','instrument'])
            if k!='city':x,z=r.sample(pool[k],2)
            def fact(s,v):
                return s+' '+{'city':'lives in ','job':('works as an ' if v[0] in 'aeiou' else 'works as a '),
                    'hobby':'enjoys ','pet':'has a ','instrument':'plays the '}[k]+v+'.'
            q={'city':p(['Which place is home for #?', 'Whereabouts is # based?', 'Where does # live?', 'What city is # in?']),
               'job':'What does # do for work?', 'hobby':'What does # do for fun?',
               'pet':'Which animal does # have?', 'instrument':'What instrument does # play?'}[k]
            if dev:q='One thing I forgot. '+q
            elif r.random()<.48:q=p(['Do you recall, ','Could you remind me, ','Just checking, ','Hey, '])+q[0].lower()+q[1:]
            if n<.15 and k=='city':
                q=p(['Do you recall which town I live in?', 'Which city is home to me?', 'Where did I say I was based?', 'Where do I live?'])
                yield [(h,f'You live in {v}.\n'+q,f'You live in {v}.') for v in (x,z)]
                continue
            if n<.27 and k=='city':
                # Modal and negative predicates do not provide current cities.
                msg=p([f'{a} may move to {x}.',f'{a} hopes to live in {x}.',f'{a} might visit {x}.',f'{a} does not live in {x}.'])
                query=q.replace('#',a)
                yield [([(msg,u)],query,'I don’t know.'), ([(fact(a,x),u)],fact(a,x)+'\n'+query,fact(a,x))]
                continue
            reverse=r.random()<.5
            def side(v,w):
                target=fact(a,v)
                premises=[target,fact(b,w)]
                if reverse:premises.reverse()
                question=q.replace('#',a)
                if n<.45:return h,' '.join(premises)+'\n'+question,target
                src=' '.join(premises)
                if k=='city' and n<.75:src=src.replace('lives in','is based in')+f' {a} might move to {w}.'
                return h+[(src,u)],(target+'\n' if n<.9 else '')+question,target
            yield [side(x,z),side(z,x)]
        elif group=='story':
            obj=p(OBJECTS if not dev else ['mandolin','toolbox','diary','bicycle','lunchbox','lantern'])
            day,then=sorted(r.sample(DAYS,2),key=DAYS.index)
            reason=p(['the bus was leaving','the case was heavy',b+' needed help','the train was late','it was raining','the shop was closing'])
            if dev:reason=p(['the hall was crowded','the ferry was full'])
            askcause=.38<n<.68
            neg=n>=.86
            query=(f'Why did {b} hand over the {obj}?' if askcause else
                   f'Did {c} borrow the {obj} on {then}?' if neg else f'Who had the {obj} after {then}?')
            h=p([[],[('I want to tell you a story.',u)],[('Have you got a moment?',u),('There was a detour.',p(ACK))]])
            multi=n<.38
            back=r.random()<.33
            def story(person):
                path=[f'{day}: {a} gave {b} the {obj}.',f'{then}: {b} gave {person} the {obj}.']
                outcome=person
                if askcause:
                    if person==d:return h+[(path[1],u)],query,'I don’t know why.'
                    outcome='Because '+reason+'.'
                    path=[path[1][:-1]+' because '+reason+'.']
                elif neg:
                    if person==d:return h+[(f'{c} wanted to borrow it on {then}.',u)],query,'I don’t know.'
                    outcome='Yes.'
                elif not multi:path=path[-1:]
                if back:path.reverse()
                return h,' '.join(path)+'\n'+query,outcome
            yield [story(c),story(d)]
        else:
            if n<.24:
                rows=list(conversations(r,dev,2))
                yield [(h,cue('switch' if label=='switch' else 'ask' if reply.endswith('?') else 'acknowledge',q),reply) for label,h,q,reply in rows]
                continue
            item,idea=p([
                ('bike','Try checking the tyres before your next ride.'),
                ('drawing','Try sketching one small shape first.'),
                ('recipe','Try making a small batch first.'),
                ('project','Pick one small step you can finish today.'),
                ('photo','Try taking the same shot in different light.'),
                ('garden','Try growing one herb in a pot.'),
                ('song','Try playing one short section slowly.'),
                ('story','Try starting with the moment something changes.'),
                ('walk','Try a short route close to home.'),
                ('book','Try reading a few pages at a time.'),
                ('painting','Try mixing two colours first.')])
            if dev:item,idea=p([('scrapbook','Try choosing one page to start.'),('mural','Try drawing a small version first.')])
            h=[(p([f'I’m working on a {item}.', f'It’s about my {item}.',f'I spent all morning on my {item}.']),u)]
            if r.random()<.5:h.insert(0,('Hey!','Hi! How are you?'))
            if r.random()<.4:h.append(('I just need to vent.', 'I’m listening.'))
            def item_turn(action):
                q,reply={
                    'ask':(p(['Ask me about it.',f'Ask me a question about my {item}.','What would you like to know?']),f'What do you like most about your {item}?'),
                    'listen':(p(['Let me talk for a while.', 'It’s been a hard day. Just listen.', 'Just hear me out.', 'No suggestions, please.', 'Don’t ask questions.']),p(['I’m listening. Take your time.','I hear you. Go ahead.'])),
                    'advise':(p(['Actually, can I have a suggestion?', 'One tip please.', f'Give me one idea for my {item}.','What should I try first?']),idea),
                    'acknowledge':(p(['I finally finished it!', 'It worked!', 'I’m proud of it.', 'I did it!']),p(['You did it! That’s worth celebrating.', 'That sounds like a real achievement.'])),
                    'switch':(p(['I’d rather talk about music.', 'Let’s chat about music now.']),'Sure! Who have you been listening to lately?'),
                    'clarify':('Which one do they have?',f'Do you mean {a} or {b}?'),
                    'close':(p(['See you later.', 'Goodnight.', 'I have to go now.']),'Take care! Thanks for chatting.')}[action]
                history=h if action!='clarify' else [(f'{a} has a cat. {b} has a dog.',u)]
                if dev:q='If that’s okay, '+q[0].lower()+q[1:]
                return history,cue(action,q),reply
            yield [item_turn(k) for k in r.sample(['listen','acknowledge','advise','ask','switch','close','clarify'],2)]
