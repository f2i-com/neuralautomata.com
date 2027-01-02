"""Synthetic reading worlds. All annotations are generated from the sampled events."""
from random import Random
from itertools import product
import hashlib
import re

PANELS=('familiar','unfamiliar','combinations','long')
RELATIONS=('lives_in','works_in','owns','colour','age','trusts','wants_to_visit','visited',
           'origin','move_reason','move_time','moved_with','location','possible_move')
NAMES="""Anika Ada Alma Ana Bea Belle Bria Calla Ciara Dahlia Dara Della Dina Eleni Esme Evie Fara Gaia Hanna Ivy Jade Joana Julia Kira Lara Lila Lola Luan Mae Mabel Maya Mina Nadia Naomi Nora Opal Petra Pia Quinn Ria Rosa Rose Sia Stella Sylvie Tara Tessa Uma Viv Willa Yara Zara Zita Lin Meena Farah Yvonne Maëlle Zoë Léa Chloé Inés Astrid Anouk Niamh Gemma Asha Freya Clara Louise Liv Mira Talia Kora Hana Alma Aylin Maja Fiona Elena Tara Jill Carla Adele Amelia Sana Nina Karin Kendra Sofía Ethel Jean Monica Paige Brooke Suki Ida Diana Simone Rue Juno""".split()
NAMES=list(dict.fromkeys(NAMES))
CITIES="""Adelaide Brisbane Cairns Geelong Melbourne Canberra Wollongong Ballarat Albury Bathurst Dubbo Orange Launceston Bendigo Wagga Albany Broome Geraldton Bunbury Tamworth Armidale Toowoomba Rockhampton Gladstone Townsville Ipswich Mackay Bundaberg Burnie Devonport Whyalla Portland Hamilton Wellington Auckland Christchurch Queenstown Dunedin Napier Palmerston Nelson Blenheim Invercargill Ashburton Timaru Rotorua Whangarei Taupo Tauranga Richmond Lincoln Dover York Bristol Leeds Exeter Plymouth Cardiff Oxford Durham Coventry Brighton London Galway Cork Dublin Belfast Limerick Glasgow Edinburgh Paris Milan Lyon Florence Venice Rome Oslo Vienna Prague Berlin Madrid Granada Lisbon Malmö Lagos Cairo Quito Delhi Hiroshima Tokyo Osaka Kyoto Beijing Seoul Lima Santiago Toronto Vancouver Calgary Ottawa Winnipeg Montreal Regina Halifax Nelson Austin Boston Buffalo Denver Irvine Phoenix Olympia Kingston Albany Atlanta Chicago Salem Portland Dover Tulsa Miami Seattle Cleveland Nashville Madison Toledo Oakland Boulder Juneau Dallas Memphis Arlington Baltimore Reno Takaka Wairoa Kapiti Wānaka Zürich Kraków Bogotá Málaga""".split()
CITIES=list(dict.fromkeys(CITIES))
PETS="Maple Cocoa Ink Nimbus Ash Pepper Basil Raven Misty Miso Echo Rusty Bean Pickle Peach Clover Scout Sunny Pip Storm Pumpkin Moss Luna Cricket Olive Pixel Skye Cloud Velvet Finn Scout Amber Comet Sage Sprout Sable Pippin Mist Ginger Snow Cosmo Bramble Shadow".split()
COLOURS="black white grey brown orange silver ginger golden cream blue".split()
TIMES=['Last Tuesday','On Monday','Last Friday','On Sunday','Yesterday','Last Thursday','In April','In March']
REASONS=['she wanted to live near her sister','she found a new job','she wanted a shorter commute',
         'she needed more space','she wanted to study music','she was starting school',
         'she wanted to be near the sea','her family lived nearby','rent was cheaper there',
         'she had enrolled at university','she needed a bigger garden','she liked the weather']
EXCLUDED={'Sarah','Midnight','Maitland','Gosford','Newcastle','Orla','Vera','Hobart','Sydney'}
def names(a,b):
    return [x+y for x,y in product(a.split(),b.split()) if x+y not in NAMES+CITIES+PETS]
RESERVED={
    'dev':names('Nu Te Vi Za Iru Sai Ke Ri Po Fe Lo','rina vera na lia tara mie riel sari nía nor'),
    'test':names('Keu Viv Ès Rhi Nol Zia Tai Del Fio Lua Ra Sen','ali una via belle uri ani ara lin ola ene eri'),
}
assert not set(RESERVED['test'])&set(RESERVED['dev'])
assert not EXCLUDED.intersection(NAMES+PETS+CITIES)

class Passage:
    """A text buffer whose annotations point to the original Unicode strings."""
    def __init__(self,pid,pair,entities,variant,sep):
        self.text='';self.sep=sep;self.start=0;self.ids={}
        self.p=dict(id=pid,pair=pair,variant=variant,revision=1 if variant=='base' else 2,
                    entities=[],sentences=[],facts=[],events=[],turns=[])
        for i,(name,kind) in enumerate(entities,1):
            self.ids[name]='e'+str(i)
            self.p['entities'].append(dict(id=self.ids[name],name=name,type=kind,aliases=[]))
        self.by_key={}
    def sentence(self,s):
        if self.text:self.text+=self.sep
        self.start=len(self.text)
        self.text+=s
        self.p['sentences'].append(dict(text=s,span=[self.start,len(self.text)]))
    def span(self,s):
        # Whole-word matches avoid "Ana" inside "Joana" and "Rose" inside "Rosemary".
        i=self.start
        while True:
            i=self.text.index(s,i)
            j=i+len(s)
            if (i==0 or not self.text[i-1].isalnum()) and (j==len(self.text) or not self.text[j].isalnum()):
                return [i,j]
            i+=1
    def fact(self,key,who,rel,val,mention=None,negative=False,status='asserted',**extra):
        assert rel in RELATIONS
        sentences=self.p['sentences']
        f=dict(id='f'+str(len(self.p['facts'])+1),subject=self.ids[who],subjectName=who,
               relation=rel,value=val,status='negated' if negative else status,
               source=dict(sentence=len(sentences),span=sentences[-1]['span']),
               subjectSpan=self.span(mention or who),objectSpan=self.span(val),**extra)
        if negative:f['negation']=True
        if val in self.ids:f['object']=self.ids[val]
        self.by_key[key]=f
        self.p['facts'].append(f)
    def turn(self,question,who,rel,keys=(),action=None,context=False,candidates=(),hops=None,
             delay=0,semantic=False,reply=None):
        path=[self.by_key[k] for k in keys]
        action=action or ('ANSWER' if path else 'UNKNOWN')
        value=path[-1]['value'] if action=='ANSWER' else ''
        if action=='ANSWER':
            text={'lives_in':f'{who} lives in {value}.','trusts':f'{who} trusts {value}.',
                  'origin':f'{who} lived in {value} before moving.',
                  'works_in':f'{who} works in {value}.','move_reason':f'{who} moved because {value}.',
                  'move_time':f'{who} moved {value[:1].lower()+value[1:]}.',
                  'colour':f'{who} is {value}.','owns':f'{who} owns {value}.',
                  'age':f'{who} is {value} years old.','wants_to_visit':f'{who} wants to visit {value}.',
                  'visited':f'{who} visited {value}.','possible_move':f'{who} might move to {value}.'}[rel]
            if path[-1]['relation']=='location':text=f'{who} stayed in {value}.'
        elif action=='CLARIFY':text='Do you mean '+' or '.join(candidates)+'?'
        elif action=='UNSUPPORTED':text='I can only answer questions about facts in the passage.'
        elif rel=='age':text=f'The story does not say how old {who} is.'
        else:text='The story does not say.'
        i=str(len(self.p['turns'])+1)
        turn=dict(id=self.p['id']+'-q'+i,pair=self.p['pair']+'-q'+i,question=question,
                  action=action,subject=who,relation=rel,value=value,
                  evidence=[f['id'] for f in path],text=text,context=context,delay=delay,
                  hops=hops or max(1,len(path)),candidates=list(candidates),semantic=semantic)
        if reply is not None:turn['reply']=reply
        self.p['turns'].append(turn)

def world(split,index,seed=202702,attempt=0):
    panel=PANELS[index%4] if split!='train' else 'familiar'
    family=f'{split}-{index:05d}'
    suffix=(index//4 if split!='train' else index)
    rng=Random(int.from_bytes(hashlib.sha256(f'{seed}|{family}|{attempt}'.encode()).digest()[:8],'big'))
    p=rng.choice
    unfamiliar=panel=='unfamiliar'
    long=panel=='long'
    combo=panel=='combinations'
    people=rng.sample(RESERVED[split] if combo else NAMES,5)
    x,y,z,u,v=people
    pet=p(PETS) if not combo else rng.choice([n for n in RESERVED[split] if n not in people])
    a,b,c,d,e,f,g,h,i,j,k,l,m,n,o=rng.sample(CITIES,15)
    day=p(TIMES);reason=p(REASONS);colour=p(COLOURS);age=str(rng.randint(2,17))
    delay=(0,1,3,6)[suffix%4] if split!='train' else p([0,0,0,1,1,3,6])
    short=not long and not combo and suffix%10==0
    kind='intent' if short else ['city','reverse','intent','company','stay','reason','owner','trust','city','destination'][suffix%10]
    if combo and kind=='owner':kind='trust'
    if kind=='destination':kind='city'
    has_pet=not short and (kind in ['company','stay','owner'] or (not combo and rng.random()<.52))
    chain=combo or kind=='trust' or not short and not has_pet and rng.random()<.52
    with_time=rng.random()<.68 or kind=='reverse'
    companion=kind in ['company','stay','owner'] or rng.random()<.72
    work=not short and (long or not chain and rng.random()<.73)
    demand=p(['wants to visit','hopes to visit','plans to visit'])
    travel=p(['wants_to_visit','visited','possible_move','negative'])
    if kind=='intent':travel=p(['visited','possible_move','negative'])
    spaced=p([' ',' ',' ','\n','\r\n'])
    quote=long and rng.random()<.5
    dated=long and rng.random()<.5
    aged=long and rng.random()<.5
    intro=not short and rng.random()<.38
    nlong=rng.randint(10,20) if long else 0
    if long and suffix%20==0:nlong=rng.randint(21,28)
    xpron=not short and rng.random()<.48
    lead=p(['before','after'])
    travel_positive=rng.random()<.5
    mark=p(['','', '','📌 ']) if long else ''
    has_reason=kind=='reason' or rng.random()<.68
    def render(edit):
        name='edit' if edit else 'base'
        # Stable entity IDs across the pair even if sentence order changes.
        cast=[(x,'person'),(y,'person')]
        if chain:cast.append((z,'person'))
        if has_pet:cast.append((pet,'pet'))
        if long:cast.extend([(u,'person'),(v,'person')])
        q=Passage(family+'-'+name,family,cast,name,spaced)
        rev=(kind=='reverse' and edit)
        orig,dest=(b,a) if rev else (a,c if kind=='city' and edit else b)
        motive=has_reason and not (kind=='reason' and edit)
        moved=has_pet and companion and not (kind in ['company','stay'] and edit)
        stay=has_pet and kind=='stay' and edit
        owner=y if kind=='owner' and edit else x
        target=z if kind=='trust' and edit else y
        place=i if kind=='destination' and edit else d
        trip='wants_to_visit' if kind=='intent' and edit==travel_positive else travel
        friend_key='y_home' if target==y else 'z_home'
        def add_people():
            q.sentence(('📌 ' if mark and not q.text else '')+(
                f'{x} has faith in {target}.' if unfamiliar and split=='dev' else
                f'{x} puts her trust in {target}.' if unfamiliar else f'{x} trusts {target}.'))
            q.fact('trust',x,'trusts',target)
            if chain:
                q.sentence(f'{y} trusts {z}.' if not unfamiliar else f'{y} relies on {z}.')
                q.fact('chain',y,'trusts',z)
                q.sentence(f'{z} lives in {f}.')
                q.fact('z_home',z,'lives_in',f)
            if dated:
                q.sentence(f'{y} used to live in {h}.')
                q.fact('old',y,'origin',h)
            q.sentence((f'{y} is a resident of {e}.' if split=='dev' else f'{y} has made a home in {e}.')
                       if unfamiliar else (f'{y} calls {e} home.' if intro else f'{y} lives in {e}.'))
            q.fact('y_home',y,'lives_in',e)
            if combo:
                q.sentence(f'{y} works in {g}.' if split=='dev' else f'{y} works at a cafe in {g}.')
                q.fact('job2',y,'works_in',g)
            phr=(f'{y} is eager to visit' if unfamiliar else f'{y} {demand}')
            if trip=='visited':phr=f'{y} visited'
            if trip=='possible_move':phr=f'{y} might move to'
            if trip=='negative':phr=f'{y} does not want to visit'
            q.sentence(f'{phr} {place}.')
            q.fact('travel',y,'wants_to_visit' if trip=='negative' else trip,place,negative=trip=='negative',
                   status='possible' if trip=='possible_move' else 'asserted')
        def add_move():
            if work:
                q.sentence(f'{x} works in {g}.' if not intro else f'{x} works at a library in {g}.')
                q.fact('work',x,'works_in',g)
            if has_pet:
                pron='She' if owner==x and work and xpron else owner
                q.sentence(f'{pron} owns a {colour} cat named {pet}.')
                q.fact('own',owner,'owns',pet,pron)
                q.fact('fur',pet,'colour',colour)
            clause=(day+', ' if with_time else '') + x+(' relocated' if unfamiliar else ' moved')+f' from {orig} to {dest}'
            if motive:clause+=' because '+reason
            q.sentence(clause+'.')
            move=[]
            for key,rel,val in [('origin','origin',orig),('home','lives_in',dest),
                                ('time','move_time',day if with_time else None),
                                ('why','move_reason',reason if motive else None)]:
                if val:
                    q.fact(key,x,rel,val,event='m1')
                    move.append(q.by_key[key]['id'])
            if moved:
                pron=x if (not xpron or owner!=x) else 'her'
                q.sentence(f'{pet} moved with {pron}.')
                q.fact('with',pet,'moved_with',pron,event='m1')
                q.by_key['with'].update(value=x,object=q.ids[x])
                move.append(q.by_key['with']['id'])
            elif stay:
                q.sentence(f'{pet} stayed in {orig}.')
                q.fact('stay',pet,'location',orig)
            q.p['events'].append(dict(id='m1',subject=q.ids[x],participants=[q.ids[x]]+([q.ids[pet]] if moved else []),
                                      facts=move,origin=orig,destination=dest,time=day if with_time else '',
                                      reason=reason if motive else ''))
        if short:add_people()
        elif lead=='before':add_people();add_move()
        else:add_move();add_people()
        if long:
            q.sentence(f'{u} lives in {i} and works in {j}.' if split=='dev' else f'{u} works in {j} and lives in {i}.')
            q.fact('d1',u,'lives_in',i)
            q.fact('d2',u,'works_in',j)
            q.sentence(f'{v} trusts {x}.')
            q.fact('d3',v,'trusts',x)
            if quote:q.sentence('A note read, “Save this for later.”')
            if dated:
                q.sentence(f'{v} lives in {a}.')
                q.fact('prior_v',v,'lives_in',a,status='superseded')
                q.sentence(f'Correction: {v} lives in {b}.')
                q.fact('current_v',v,'lives_in',b,supersedes=q.by_key['prior_v']['id'])
            if aged:
                q.sentence(f'{u} is {age} years old.')
                q.fact('age',u,'age',age)
            for slot,(who,city) in enumerate([(v,k),(u,l),(x,m),(v,n),(u,o),(v,g),(u,e),(x,i)]):
                if len(q.p['sentences'])>=nlong:break
                q.sentence(f'{who} visited {city}.')
                q.fact('d'+str(4+slot),who,'visited',city)
            lines=['The flight board showed a late departure.','A suitcase stood near the door.',
                   'Several shops were still closed.','Nobody wrote down the weather.','The queue stretched around the corner.',
                   'The next train was delayed.','A map of the coast was open on the desk.',
                   'Two tickets lay on the table.','The group met after sunset.','It was raining at the station.',
                   'There was a scarf on the seat.','No one had checked the timetable.','The windows faced north.']
            while len(q.p['sentences'])<nlong:q.sentence(lines.pop())
        # Question spelling and turn count stay identical within an intervention pair.
        ask=q.turn
        def ask_home():
            ask(f'Where does {x} live now?' if not unfamiliar else f'Which town is home to {x} now?',x,'lives_in',['home'],semantic=True)
        ask(f'Who does {x} trust?' if not unfamiliar else f'Who has {x} put her trust in?',x,'trusts',['trust'])
        for t in ['Thank you.','Okay.','I see.','Thanks.','Understood.','Right.'][:delay]:
            ask(t,'','',action='UNSUPPORTED')
        ask('And where does she live?' if not unfamiliar else 'Where does she call home?',target,'lives_in',
            [friend_key],context=True,delay=delay,semantic=True)
        ask(f'Where does the person {x} trusts live?',target,'lives_in',['trust',friend_key],semantic=True)
        if combo:
            ask(f'Where does the person {x} trusts work?',target,'works_in',['trust','job2'] if target==y else [],hops=2)
        if chain and kind!='trust':
            ask(f'Where does the person the person {x} trusts trusts live?',z,'lives_in',['trust','chain','z_home'],semantic=True)
        ask(f'Which city does {y} want to visit?' if not unfamiliar else f'Where is {y} hoping to go?',
            y,'wants_to_visit',['travel'] if trip=='wants_to_visit' else [],semantic=True)
        ask(f'Where did {y} visit?',y,'visited',['travel'] if trip=='visited' else [],semantic=True)
        if short:
            ask(f'Where does {x} live?',x,'lives_in',semantic=True)
        else:
            ask_home()
            if has_pet:
                keys=(['own','with','home'] if moved else ['own','stay'] if stay else []) if owner==x else []
                ask('What about her cat?',pet if owner==x else x,'lives_in',keys,context=True,semantic=True,hops=3)
                if kind!='owner':
                    ask('How old is she?','','age',action='CLARIFY',candidates=[x,pet],context=True,reply=pet)
                    ask(pet,pet,'age',context=True)
                ask(f'What colour is {pet}?',pet,'colour',['fur'])
                ask(f'Where does {pet} live now?',pet,'lives_in',['with','home'] if moved else ['stay'] if stay else [],hops=2)
            ask(f'Why did {x} move?' if not unfamiliar else f'What prompted {x} to relocate?',x,'move_reason',['why'] if motive else [],semantic=True)
            ask(f'When did {x} move?',x,'move_time',['time'] if with_time else [])
            ask(f'Where did {x} live before?',x,'origin',['origin'],semantic=True)
            if work:ask(f'Where does {x} work?',x,'works_in',['work'])
            if aged:ask(f'How old is {u}?',u,'age',['age'])
        ask(f'How old is {y}?',y,'age')
        if (suffix%5)==0:ask(f'What will {x} dream about tonight?','','',action='UNSUPPORTED')
        q.p.update(text=q.text,dialogue=q.p['id']+'-d1')
        return q.p
    passages=[render(False),render(True)]
    assert any((a['action'],a['value'])!=(b['action'],b['value']) for a,b in zip(*(x['turns'] for x in passages),strict=True)),family
    return dict(schema='reading-2.0',id=family,family=family,panel=panel,intervention=kind,passages=passages)
