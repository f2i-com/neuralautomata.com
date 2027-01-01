"""Original slot-labelled fiction. Families and character names are split before sampling."""
import random
import re
import unicodedata

# Offsets in exported cases use UTF-16 code units. Token labels are spans of
# the original text even when normalisation composes combining characters.
TOKEN = re.compile(r"[^\W_](?:[^\W_]|[\u0300-\u036f]|['’‘-](?![sS]\b)(?=[^\W_]))*|[?!.,:;]", re.UNICODE)
MARK = re.compile(r'<(\w+):([^>]+)>')
ROLES = ['outside','person','cue','value','time','actor','object','recipient','cause']
LABELS = dict(request=['claim','query','follow','event','social','refuse','other'],
              field=['none','city','name','friend','job','hobby','instrument','pet','transfer'],
              polarity=['positive','negative'], modality=['current','future','conditional','reported','past','completed'],
              correction=['no','yes'],
              action=['acknowledge','listen','answer','advise','ask','clarify','switch','close'])
NAMES = [
    "Dina|Leila|Santiago|Jem|Kiara|Flint|Jules|Hector|Kay|Clem|Zora|Ty|Fern|Eden|Henri|Oli|Ella|Sol|Paige|Fran|Sienna|Ayla|Pax|Anita|June|Faith|Ivy|Sage|Hunter|Robin|Penny|Joy|Hope|Wren|August|Grant|Rob|Mark|April|Summer|Grace|Willard|Gerald|Ana Lu|Bree Yang|Lei Wong|Kat Moss|Lou West|Chloé|Anaïs|Mari-Jo|D’Arcy",
    "Alexis|Ash|Ange|Mary Jane|Vera|Glen|Trent|Mila|Bela|Miles|Joël|Edith|Janet|Owen King|François",
    "Violet|Terry|April White|Averil|Willow|Brook|Ryan|Clara|Anwar|Íris|Josh Rice|Shelley|Blair|Amy|Tania"
]
TOWNS = [
    'Derby|London|Melbourne|New York|Sydney|Lisbon|Alice Springs|Dublin|Glasgow|Oslo|Kobe|Omaha|Buenos Aires|Milan|Mildura|Gold Coast|Montréal|Omaha|Detroit|Suva|Roma|Brisbane|Bruges|Sale|Lima|Naples|Frankfurt|Seoul|Oak Hill|Kingston',
    'Oxford|Port Lincoln|Porto|Karratha|Venice|St Helens|Geneva|Helsinki',
    'Albany|Belmont|Cape Town|Paris|Tokyo|Toronto|Ballarat|Townsville|Lorne'
]
VALUES = dict(hobby='crochet|camping|watching birds|pottery|chess|music|reading|tango|sailing|drawing|fishing|photography|running|bonsai|growing flowers|woodwork|hiking',
              instrument='banjo|harp|bass|piano|bassoon|trumpet|saxophone|cello|violin|flute|guitar|recorder',
              pet='cat|dog|canary|rabbit|goat|turtle|pony|gecko|parrot|kitten|hamster|puppy|ferret|horse',
              job='pilot|lawyer|coach|doctor|teacher|baker|mechanic|scientist|writer|bricky|carpenter|dentist|nurse|farmer|chef|programmer|gardener|barista|designer')
# Each line contains one or more subject-predicate-value patterns, then questions.
# P and V are source slots. A cue can also follow V in an inverted clause.
PATTERNS = {
    'city': [
      ('P [lives in] V|P [calls] V home|P [is based in] V|P [resides in] V|P [has settled in] V|P [moved to] V|P [is living in] V|P [is from the city of] V|P [has made] V home|P [makes a home in] V|P [is a resident of] V|P [is settled in] V|P [now lives in] V|P [is based out of] V|P [has a home in] V|P [lives over in] V|P [has put down roots in] V|P [has moved to] V|V [is home to] P|P [is residing in] V',
       'Where does P [live]|Which [city] is P in|Where is P [based]|What [town] does P call home|Where P [lives]|Where P is [living]|Which [city] P lives in|Where P calls [home]|Where is [home] for P|What [city] does P live in|Where is P [living]|Where does P [reside]|What [place] does P call home|Which [town] P is in|What is P\'s [home city]|Where P is [based]'),
      ('P [is living over in] V|P [puts down roots in] V|P [currently resides in] V|P [makes] V home',
       'In what [city] is P based|Which [town] does P live in|Where P now [resides]'),
      ('P [now calls] V home|P [is a local in] V|P [has a place in] V|V [is where] P lives',
       'What is the [town] P lives in|Which [city] is home to P|Where P [resides] today')],
    'pet': [
      ('P [has a] V|P [keeps a] V|P [owns a] V|P [has a pet] V|P [has got a] V|P [is the owner of a] V|P [keeps a pet] V',
       'Which [animal] does P own|What [pet] does P have|What does P have as a [pet]|What [kind of animal] has P got|Which [pet] belongs to P|What [animal] P owns|What [pet] P has|What is P\'s [pet]'),
      ('P [has got a pet] V|P [owns a pet] V','What [animal] does P keep|What [type of pet] does P own'),
      ('P [is the proud owner of a] V|P [keeps a little] V','What [kind of pet] P has|Which [animal] is P the owner of')],
    'hobby': [
      ('P [enjoys] V|P [loves] V|P [likes] V|P [is into] V|P [is fond of] V|P [is keen on] V|P [is a fan of] V|P [enjoys] V for fun|P [is passionate about] V|P [spends spare time] V|P [enjoys doing] V',
       'What is P [into]|What does P [enjoy]|What does P [like] doing|What does P [do for fun]|What is P\'s [hobby]|What P [likes] to do|What P does [to relax]|What P [enjoys]|What is P [keen on]|What is P\'s [pastime]'),
      ('P [is really into] V|P [takes pleasure in] V','What does P [do to relax]|What [hobby] has P got'),
      ('P [is a big fan of] V|P [likes to try] V','What P [enjoys doing]|What does P [like to do] for fun')],
    'job': [
      ('P [works as a] V|P [is a] V|P [earns a living as a] V|P [is employed as a] V|P [makes a living as a] V|P [is a] V by trade|P [works full time as a] V',
       'What is P\'s [job]|What does P [do for work]|What does P [do for a living]|What is P\'s [occupation]|What [line of work] is P in|How does P [earn a living]|What P does for [work]|What P does [for a living]|What P\'s [profession] is'),
      ('P [works part time as a] V|P [makes money as a] V','Which [occupation] does P have|What is P\'s [line of work]'),
      ('P [earns money as a] V|P [has a job as a] V','Which [profession] is P in|What does P do [professionally]')],
    'instrument': [
      ('P [plays the] V|P [plays] V|P [can play the] V|P [practises the] V|P [plays] V in a band|P [practices] V',
       'What does P [play]|What [instrument] does P play|Which [instrument] can P play|What [musical instrument] does P use|What [instrument] P plays|What P [plays]|What is P\'s [instrument]'),
      ('P [practises] V|P [plays the] V at home','What can P [play]|Which [instrument] is P practising'),
      ('P [can play] V|P [regularly plays] V','Which [musical instrument] does P play|What can P play as an [instrument]')],
    'friend': [
      ('P [is friends with] V|P [is a friend of] V|P [has a friend named] V|P [is best friends with] V|P [has a friend called] V',
       'Who is P\'s [friend]|Who is P [friends with]|Who is P\'s [best friend]|Who P is [friends with]|Who is a [friend] of P|Who is P\'s [mate]'),
      ('P [has a best friend called] V','Who is P [mates with]'),
      ('P [is a close friend of] V','Who is a [mate] of P')],
    'name': [
      ('P [name is] V|P [first name is] V|P [go by] V|P [am called] V|P [am known as] V|P [answer to] V|People [call] P V|[Call] P V|P [nickname is] V',
       'What is P [name]|Who am P [again]|What P [name] is|What should you [call] P|What is P [first name]|What [name] do P go by|What P am [called]|What is P [nickname]'),
      ('P [friends call me] V|P [usually go by] V','What [name] should you use for P|What is P [given name]'),
      ('P [family calls me] V|You can [call] P V','What [name] did P give you|What do they [call] P')]
}
SOCIAL={
  'listen': ['I just need to vent|Just hear me out|Please listen|No advice please|Don’t give me advice|Don’t ask me questions|Let me vent|Just listen to me|I only want to be heard|I’m venting|Listen without offering advice|I need someone to listen|Can you just listen|No questions thanks|I’d like to vent|I want you to listen|I need to let off steam','Could you hear me out|Please don’t give any advice|I need you to listen','Will you listen without asking me stuff|No advice for now|Let me get this off my chest'],
  'acknowledge':['What a tough day|My week was hard|I’m feeling low|I feel great|I fixed my motorbike|I finally finished the project|I got it working|I passed my exam|I listen to music|I ride to work|I broke my favourite mug|I have some good news|Yesterday was rough|I just finished the race|I won|My cousin got me into it|Thanks for listening|Thanks heaps|It’s going well|It’s difficult|I’m new to it|I got my bike working|What a terrible afternoon|I’m feeling pretty proud|I’m disappointed|I broke my record|I finally managed it|Went out for a ride|Hi there|G’day|Hey|Cheers|Hello','I got my car going|I made it through a rough day|I’m a bit sad','Feeling a bit flat|My new job is going well|Just finished my first book'],
  'advise':['Can you give me a tip|Give me one idea|Suggest something|What should I do|Can you help me decide|Any suggestions|How can I start|Give me a single suggestion|Can I have some advice|I need help with one thing|What do you suggest|One tip please|I want your advice|Just one idea please|I’m ready for advice|What would you recommend|Do you have an idea|Can you recommend one thing|Could you offer a suggestion','I could use one idea|Can I get one tip','What is your suggestion|I’d appreciate one piece of advice'],
  'ask':['Ask me about T|Ask me one question|Ask me how it went|What would you like to ask me|You can ask me about T|Ask me something|Can you ask me about T|Give me a question about T|Ask about T|Interview me about T','Would you ask about T|Can you ask a question','One question about T please|Feel free to ask me something about T'],
  'switch':['Let’s talk about T|Can we switch to T|Change the subject to T|Can we talk about T instead|Move on to T|New topic T|Let’s discuss T|How about T instead|I’d rather discuss T|Let’s switch to T|Forget that, let’s talk about T','Could we switch topics to T|Switch to T now','Instead can we chat about T|Time for a new topic'],
  'close':['Goodnight|See you|I’m going now|Bye|Catch you later|Goodbye|Cheers and bye|Time to go|I have to run|That’s it for now','That’s enough for today|I must be off','See you next time|Better get going'],
  'answer':['What can you do|Who are you|What do you think|What did we talk about|How are you|What about you|What do you do|Answer my question|Are you there|What should I call you','What do you know|How’s it going','Are you a person|What are you doing']
}
def tokenize(s):
    return [(m.group(),m.start(),m.end()) for m in TOKEN.finditer(s)]

def fold(s):
    return unicodedata.normalize('NFC',s).lower().replace('’',"'").replace('‘',"'")

def shape(s):
    # Character suffix codes are shared by both runtimes. Case is only one feature.
    f=fold(s)
    suffix=(ord(f[-1])+31*(ord(f[-2]) if len(f)>1 else 0))%64
    return suffix, int(s[0].isupper())+2*int(s.isupper())+4*int(len(s)>=6)

def utf16(s,i):
    return len(s[:i].encode('utf-16-le'))//2

def example(text,request,field='none',action='acknowledge',polarity='positive',modality='current',correction=False):
    spans=[]
    while (m:=MARK.search(text)):
        start=m.start()
        text=text[:start]+m[2]+text[m.end():]
        spans.append((m[1],start,start+len(m[2])))
    words=tokenize(text)
    y=[next((k for k,start,end in spans if start<=a and b<=end),'outside') for _,a,b in words]
    frame=dict(request=request,field=field,action=action,polarity=polarity,modality=modality,correction='yes' if correction else 'no')
    return dict(text=text,frame=frame,labels=y,spans=[dict(role=k,start=utf16(text,a),end=utf16(text,b),text=text[a:b]) for k,a,b in spans])

def render(template,person,value):
    s=template
    s=re.sub(r'\bP\b',lambda _:'<person:'+person+'>',s)
    s=re.sub(r'\bV\b',lambda _:'<value:'+value+'>',s)
    return s.replace('[','<cue:').replace(']','>')

def generate(split,n,seed):
    z=['train','dev','test'].index(split)
    r=random.Random(seed+z*3059)
    def p(x):
        return r.choice(x.split('|') if isinstance(x,str) else x)
    def lower(s):
        return s[:1].lower()+s[1:]
    def choose_name():
        s=p(NAMES[z]+('|Can|Might|Can Lee' if not z and r.random()<.4 else ''))
        return r.choice([s,s,s,s,s,s.lower(),s.upper()])
    for i in range(n):
        person,peer=choose_name(),choose_name()
        while fold(person)==fold(peer):peer=choose_name()
        subject=p(['I',person,person])
        end=p(['.','.','','!'])
        variation=i%20
        if variation<8:
            kind=p(list(PATTERNS))
            query=variation>=4
            template=p(PATTERNS[kind][z][int(query)])
            value=p(TOWNS[z]) if kind=='city' else (peer if kind in ('name','friend') else p(VALUES[kind]))
            if kind=='name':
                subject=('my' if query else 'My') if any(k in template for k in ('P [first','P [given','P [name','P [nick','P [family','P [friends')) else 'me' if any(k in template for k in ('] P','for P')) else 'I'
            if subject=='I':
                if query:
                    if 'for P' in template or 'to P' in template or 'of P' in template:subject='me'
                    elif "P's" in template:subject='my'
                    template=template.replace('does P','do P').replace('is P','am P').replace('has P','have P').replace('P is','P am').replace('P does','P do').replace("P's","P")
                    if subject=='I':template=re.sub(r'\b(lives|resides|calls|owns|likes|enjoys|plays)\b',lambda m:m[0][:-1],template).replace('P [has]','P [have]').replace('P has','P have')
                    if subject!='I':template=template.replace('am P','is P')
                else:
                    template=re.sub(r'\b(lives|resides|calls|makes|works|earns|plays|owns|keeps|likes|loves|enjoys|practises|practices|spends)\b',lambda m:m[0][:-1],template)
                    template=template.replace('has ','have ').replace('is ','am ').replace('V [am ','V [is ')
            s=render(template,subject,value)
            if query:
                wrap=p(['','','','G’day, ','Just checking, ','By the way, ','Can you remind me ', 'Do you recall ', 'Could you tell me ', 'Any idea ', 'I’m trying to remember ', 'Would you happen to know ', 'Can you still remember ', 'Hey mate, ', 'What about ', 'Please tell me ', 'I forget ']) if not z else p((['Remind me again, ','Can you tell me ',''] if z==1 else ['Wondering, ','Would you mind reminding me ','']))
                yield example(wrap+(lower(s) if wrap else s)+p(['?','?','','?']), 'query',kind,'answer')
            else:
                prefix=p(['','','','By the way, ','Just so you know, ','Actually, ','Correction, ','Update, ','Hey mate, '])
                yield example(prefix+s+end,'claim',kind,correction=prefix in ('Actually, ','Correction, ','Update, ') or bool(re.search('moved|now|settled',s)))
        elif variation<12:
            k=p(list(SOCIAL))
            line=p(SOCIAL[k][z]).replace('T|','T|')
            line=re.sub(r'\bT\b',lambda _:p(VALUES['hobby']+'|my first hike|my new job|the bike|my trip|the weekend'),line)
            prefix=p(['','','','Okay, ','Hey, ','Actually, ','Please, '])
            yield example(prefix+line+end,'social',action=k)
        elif variation<16:
            city=p(TOWNS[z])
            q=p(['future','reported','conditional','past','negative'])
            s='<person:'+person+'>'
            v='<value:'+city+'>'
            if q=='future':text=s+' '+p('will|plans to|hopes to|intends to')+' <cue:move to> '+v+' in <time:'+p('May|June|July|August')+'>'
            if q=='reported':text=p([peer+' says ','I heard ','Apparently, '])+s+' <cue:lives in> '+v
            if q=='conditional':text=s+' '+p('may|might|could|would|may possibly')+' <cue:move to> '+v
            if q=='past':text=s+' '+p('used to|previously did')+' <cue:live in> '+v
            if q=='negative':text=s+' '+p('does not|doesn’t|no longer')+' <cue:live in> '+v
            yield example(text+end,'event' if q in ('future','conditional') else 'claim','city',
                          modality='current' if q=='negative' else q,polarity='negative' if q=='negative' else 'positive')
        elif variation==16:
            obj=p('bicycle|pen|telescope|umbrella|guitar|book|hat|briefcase|coat|lamp|camera|scarf|bag')
            day=p('Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday')
            s='<actor:'+person+'>'
            o='<object:'+obj+'>'
            t='<recipient:'+peer+'>'
            action=p('handed|gave|returned|passed|sent')
            line=p(['<cue:lent> '+t+' a '+o,'<cue:'+action+'> the '+o+' to '+t,'<cue:gave> the '+o+' back to '+t])
            reason=p(['','',' because <cause:'+p(['the case broke','the trip ended','it was raining','it was getting dark',person+' needed space'])+'>'])
            yield example('On <time:'+day+'>, '+s+' '+line+reason+end,'event','transfer',modality='completed')
        elif variation==17:
            if r.random()<.5:
                yield example(p('And |What about |How about |Same for ')+'<person:'+p([person,'me'])+'>?','follow',action='answer')
            else:
                yield example(p(['Which <cue:city> does <person:she> live in?', 'Where do <person:they> <cue:live>?','Where is <person:he> <cue:based>?']),'query','city','clarify')
        elif variation==18:
            yield example(p('Don’t keep that|Please don’t save it|No saving|Forget it|Never store that|Keep this private|Do not remember this|Delete this|Don’t record that')+end,'refuse')
        else:
            yield example(p(['The price fell','The roses are blooming','Next week we might travel','It is Monday','The weather is good',
                             'We visited '+person,'What a busy month','I feel tired','The sun rose','It was lovely in May',
                             'In May we went to '+p(TOWNS[z]),'We talked about '+person,'I wonder if it will rain'])+end,'other')
