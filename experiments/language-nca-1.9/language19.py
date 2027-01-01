"""Generate scoped reports, role paraphrases and contrasting evidence sources."""
import random,re
from language18 import ATTR,EXTRA,VERBS,NOISE,ENDS,OTHER,pool
from lnca.planner import EDGES
from lnca.tokens import FIELDS,GROUPS

KINDS=('clear','aside','qualified','source')
# Templates from the 1.8 pilot and diagnostic weaknesses are development material.
MORE={
'job':pool("The V's name is P|The V is named P|The V goes by the name P|P is the name of the V|The name of the V is P|P is the V|P is the V in question|The V in question is P|Our V is P|Meet P, our V|P, A V, works here|The V on the team is P|Working as A V is how P earns a living|P earns a wage as A V|P earns money working as A V|P practises as A V|P works professionally as A V|A V by trade, P works here|A V by profession, P works nearby|P's occupation is that of A V|P has the job of V|P works in the capacity of A V|The person working as A V is P|P holds the post of V|P is our resident V|On the payroll P is listed as A V|The official title for P is V|P lists V as their occupation|P is listed as A V|The post of V is held by P|P fills the post of V|The role of V belongs to P|The V here goes by P|There is A V named P|There's A V called P|There's A V named P|A V is what P is, despite the desk assignment|P makes ends meet as A V|P's day job is as A V|P is on staff as A V|P has a position as A V|P is paid to work as A V|The V at the office is P|By profession P is A V|For a living P works as A V|P does the work of A V|P is A V by occupation|By trade, P is A V|P is A V by profession|P's business card reads V|P's job title is V"),
'trusts':pool("P puts a lot of trust in V|P puts full trust in V|P puts their faith in V|P places great faith in V|P trusts V completely|P trusts V implicitly|P has every confidence in V|P has complete faith in V|P can rely on V|P is willing to put their trust in V|P gives V their trust|P considers V trustworthy|P regards V as trustworthy|P finds V trustworthy|P depends on V|P vouches for V|P knows they can count on V|P knows V can be trusted|P takes V at their word|P is the one who has faith in V|It is P who puts his trust in V|P's trust lies with V|P's trust rests with V|P's confidence is in V|V enjoys the trust of P|V enjoys the full confidence of P|V has P's trust|V holds P's trust|V has won P's confidence|V is trusted by P|V has gained the trust of P|V is the one in whom P has confidence|V is a person P trusts|V is someone P can count on|V has P's vote of confidence|V is the one P trusts when the stakes are high|V is one person P trusts|V is the one P can rely on|V is the one P puts faith in|V is held in confidence by P|V is someone P trusts completely|The one with P's trust is V|The one with the trust of P is V|The one in whom P puts faith is V|P is the one who trusts V"),
'city':pool("P's current home is in V|Where P lives is V|V is P's home|V is home for P|P is a local in V|P calls V their home|V is where P makes a home|P lives within V|V is the place P calls home|P is a resident in V|P has made V home|V counts P among its residents|P is settled down in V|P has a residence in V|P now calls V home|P is at home in V|The city where P resides is V|The city of residence for P is V|P lives in the city of V|P is one of the residents of V|V is where P is living|P has an apartment in V|P's address puts them in V|P is living in V these days"),
'colour':pool("P's favourite colour is V|P's favourite is V|P ranks V first|P favours V above every other colour|P prefers V to every other colour|P loves V more than any other shade|V wins hands down as P's favourite colour|P likes V best|V is the shade P likes most|V is the favourite for P|P chooses V first|P prefers the shade V|The colour of choice for P is V|V is P's preferred colour|V is P's favourite shade|P prefers V over all the other shades|Of every shade P likes V best|P's pick of the colours is V|V tops P's list of colours|P likes V more than any other colour|The colour P likes best is V|P always picks V|P is particularly fond of V|V ranks highest with P|Given the choice P goes for V"),
'helps':pool("P lends V a hand|P is a helper to V|P is the one helping V|P comes to the aid of V|P lends assistance to V|P gives practical assistance to V|P helps V out|P helps V through the paperwork|P gives aid to V|P provides V with help|P does favours for V|P comes to V's assistance|P helps out V|The one who assists V is P|V gets help from P|V receives practical help from P|V gets a helping hand from P|V has help from P|V is given a hand by P|V gets some help from P|V is helped out by P|V is on the receiving end of P's help|V receives assistance from P|V is someone P helps|V gets a hand from P|V is supported by P|The person P lends a hand to is V|The one P assists is V|The person who lends V a hand is P"),
'follows':pool("P walks right behind V|P is right on V's heels|P tags along after V|P goes along behind V|P walks in V's footsteps|P comes after V|P follows closely behind V|P is in pursuit of V|P takes their lead from V|P follows V down the road|P tracks V|P follows in the wake of V|P is close behind V|P follows V out of the station|P comes right behind V|V is followed closely by P|V is out in front of P who follows|V is the one P walks behind|V is the one being followed by P|V leads and P follows|V goes first and P follows|V is the one P follows out of the station|V is the person whose example P follows|V is the one P trails|V walks ahead of P|V has P following behind|V is the one whose footsteps P follows|The one walking behind V is P|The one following V is P")
}
BODIES={f:(EXTRA[f] if f in EDGES else ATTR[f])+MORE[f] for f in FIELDS}
BODIES['job'].remove('P works as a V')
BODIES['trusts'].remove('P vouches for V')
BODIES['trusts'].remove('V is held in confidence by P')
BODIES['city'].remove('P is at home in V')
NEG=OTHER+pool("P wishes to be A V|P is training to be A V|P is looking for A V|P works with A V|P needs A V|P used to work as A V|P lives near A V|P saw A V|P spoke with A V|P wants A V|P booked A V|P dislikes V|P likes the idea of visiting V|P is visiting V|P is leaving V|P is planning a trip to V|P was in V|P was raised in V|P is from V|P has a V bag|P drives a V car|P wore V|P has V eyes|P greeted V|P talked about V|P knows about V|P used to trust V|P is taller than V|P is the neighbour of V|P saw V yesterday|P is related to V")

DETAILS=pool("the date|the exact time|the time|the year|the day|the spelling|the reason|the address|the details|the exact date|the hour|the month|the venue|the length of time|when it began|why|how it started|the occasion|when|the weather|the price|the deadline|the schedule|the cost|the name of the street|the street|the street number|the route|the colour of the car|the name of the school|the school|the employer|the location|the floor|the phone number|the postcode|the middle name|the age|the office|the brand|the job title of the witness|the timing|the number|the exact day|the frequency|the place|the district|the surname|the building|the house number|the first day|the suburb|the uniform|the distance|the bus stop|the duration|the neighbourhood|the meeting point|how often|the start date|the room|the street name|the precise circumstances|the backstory")
ASIDES=pool("I forget #|I have forgotten #|we may have forgotten #|I am unsure about #|I am uncertain about #|I'm unsure of #|I don't recall #|I can't recall #|I cannot remember #|I can't swear to #|I wouldn't swear to #|I doubt #|I'm hazy on #|I have no idea about #|I could be wrong about #|I can't confirm #|I can't verify #|I may have # wrong|I'm guessing about #|I might be mistaken about #|I'm not sure about #|I don't know #|nobody knows #|I have doubts about #|I can't tell you #|# escapes me|# eludes me|# is uncertain|# isn't certain|# is unclear|# is unconfirmed|# remains a mystery|# is still in doubt|# is a guess|# is in dispute|# is up for debate|# might be wrong|# hasn't been verified|reports differ on #|my memory of # is vague|# is unknown|the rumour about # is unproven|# is just hearsay|I can only guess at #|# is anyone's guess|# may be incorrect|there is disagreement about #|# is a matter of opinion|I haven't checked #|I might be wrong on #|we don't agree on #")
SURE=pool("I know|I'm certain|I'm sure|I am sure|I am confident|I can confirm|I'm positive|I am certain|we know|we confirmed|I can verify|I remember|I can guarantee|I have verified|I have no doubt|I am confident|I checked|we are sure|I know for sure|we are certain")
UNSURE=pool("I suspect|I'm unsure|I'm uncertain|I am not sure|I'm not sure|I am unsure|I am uncertain|I'm doubtful|I doubt|I think|I have a hunch|I can't confirm|I can't verify|I cannot confirm|I can't be sure|I cannot be certain|I am guessing|I don't know|I guess|I imagine|I'm guessing|we cannot confirm|we can't be sure|I take it|I would guess|I suppose|I assume|I believe|I have a feeling|I wonder|we think|I have my doubts|I am not convinced|I can't say for sure")
PRE=pool("Perhaps|Probably|Apparently|Maybe|Possibly|Allegedly|Likely|Presumably|I suspect|If|Unless|Suppose|Assuming|In case|Imagine|If only|What if|I doubt that|I deny that|It isn't true that|It is false that|It is not the case that|It seems that|It looks like|It sounds like|I vaguely recall that|I wish|It could be that|There's a chance that|I have a feeling|If I remember correctly,|If memory serves,|I may be mistaken, but|I'm not sure, but|I can't prove this, but|I have no proof, but|I don't know for sure, but|I could be wrong, but|From what I can tell,|At a guess,|My best guess is that|I reckon|By my reckoning,|The odds are that|Chances are|Odds are|It may be that|From what I understand,|As far as I know,|As I understand it,|As far as I recall,|For all I know,|To the best of my knowledge,|To the best of my recollection,|My impression is that|I seem to recall|My money is on this,|My hunch is that|The betting is that|The odds suggest|The word is that|I would bet that|My money is on this|It is possible that|My guess would be that|We aren't certain that|It seems likely that|In theory,|I can't rule out that|I don't think|It is doubtful that|There's a possibility that|It might be true that|I am told, but cannot confirm, that|I used to think|In a hypothetical world|It is a lie that|It is untrue that|Pretend|Whether or not|It would appear that|Let's say|We haven't confirmed whether")
POST=pool("as far as I know|to the best of my knowledge|as far as I can tell|as far as I remember|to the best of my recollection|as I recall|as I understand it|for all I know|if I recall correctly|if my memory is right|if memory serves|unless my memory fails me|unless I am mistaken|if I'm not mistaken|unless I'm wrong|I think|I suspect|I reckon|I believe|I gather|I imagine|I would guess|I suppose|I assume|I take it|probably|possibly|maybe|perhaps|apparently|presumably|allegedly|I guess|at a guess|at least by my reckoning|at least on paper|by the sound of it|by the looks of it|as best I can remember|or so I think|or so it seems|or so I believe|or maybe not|as far as I can remember|if I had to guess|but I can't confirm it|though I am unsure|but that is only a guess|but I'm not sure|but I could be wrong|but I might have that wrong|but that's a guess|though I'm not certain|but I have my doubts|but that is unconfirmed|though I can't swear to it|but that's just a hunch|but that detail is uncertain|but don't quote me on that|but take that with a grain of salt|though this remains unclear|but it isn't certain|though I have no proof|if the story is true|in all likelihood|with some luck|in theory|with any luck|or so I recall|but that's speculation|I seem to remember")
SOURCE=pool("an anonymous tip|a rumour|a rumor|a dubious source|an unreliable witness|a questionable source|a secondhand report|an unsigned note|an unverified account|a stranger|a neighbour|a friend|an early draft|a blog|a notoriously inaccurate blog|a bystander|a passing remark|a stray remark|an anonymous message|a post online|a comment online|someone at work|someone I barely know|a friend of a friend|an anonymous source|a source I don't trust|an unnamed source|an unknown source|a witness I can't verify|the grapevine|a bit of gossip|local gossip|a rumour going round|a rumour mill|an anonymous caller|one source|a stranger on the train|a classmate|an unconfirmed report|a forwarded message|a person in the street|a random post|an unchecked report|an anonymous note|a rumour at work|a tip I can't verify|a whisper|an unconfirmed story|an unsubstantiated claim|a casual remark|a suspect report|a note without a signature|a second-hand story|the office gossip|a story I heard|a colleague|an unreliable source|an anonymous account|a source with a poor record")
TRUSTED=pool("the signed register|the official record|my own observations|the signed statement|the verified record|my own notes|the confirmed report|the official registry|the official file|the verified account|the certified report|the official register|the lease|the hospital|the signed agreement|the latest official records|the verified documents|a firsthand check|my direct observation|my personal check|a signed declaration|the official listing|the admission form|the official log|the official roster|the reliable record|our own investigation")
HEARD=pool("They say|They tell me|People say|Rumour has it|I have heard|The word is|Word has it|I hear|I'm told|I was told|Someone said|Someone claims|It is said|Someone told me|Someone mentioned|They claim|I heard|I have been told|I've heard|I was informed|It is rumoured|Rumor has it|There is talk|The story goes|I overheard|I've been told|Word on the street is|An acquaintance says|The neighbours say|The gossip is|The rumour is|I read somewhere|I picked up a rumour|It is reported|There are reports|I have been hearing|People are saying|I'm hearing")
SECOND=pool("so the story goes|or so I hear|or so they tell me|by all accounts|as the rumour goes|or so I'm told|I hear|I heard|so they say|they say|people say|but that is hearsay|but that's just gossip|if you believe the rumours|according to the rumour|from what I hear|word has it|rumour has it|if the rumours are true|if the gossip is right|reportedly|or so I have heard|but it's only hearsay|but I only heard that secondhand|someone told me|so I've been told|as the rumour goes|that's what I was told|so I heard|according to what I heard|but the source is unreliable|by word of mouth|as someone told me|or so the rumour goes")

def paired(r,q,kind):
    """Swap confidence between a report and a detail without changing the word bag."""
    detail=r.choice(DETAILS)
    a,b=r.choice([("I'm certain","I'm uncertain"),("I'm sure","I'm not sure"),
          ('I am sure','I am unsure'),('I know','I doubt'),('I can confirm','I cannot confirm'),
          ('we have verified','we have not verified'),('I can verify','I cannot verify'),
          ('I remember','I forget'),('we are sure','we are not sure'),('I can swear','I cannot swear')])
    if kind==2:a,b=b,a
    if 'sure' in a or 'certain' in a:
        side=b+' about '+detail
    elif 'swear' in a:
        side=b+' to '+detail
    else:side=b+' '+detail
    claim=a+' that '+q
    if r.random()<.5:claim,side=side,claim
    return claim+r.choice([', but ','. However, ',', although ','. ',' even though ', ' while ', ', and '])+side

PAST={
    'job':pool('P was A V|P worked as A V|P was employed as A V|The V was P'),
    'colour':pool('P liked V|P preferred V|V was the favourite colour of P'),
    'city':pool('P lived in V|P resided in V|V was home to P|P was based in V'),
    **{f:[f'P {pp} V',f'V was {pp} by P'] for f,(_,pp,_) in VERBS.items()}}
BASE={
    'city':pool("live in V|call V home|reside in V|make a home in V|be based in V"),
    'job':pool("be A V|earn a living as A V|work as A V|be employed as A V"),
    'colour':pool("like V|prefer V|choose V|favour V|love V best"),
    'helps':pool("help V|help V out|lend V a helping hand|lend V a hand|assist V|give V some help|support V|give V a hand"),
    'follows':pool("follow V|walk behind V|take the lead from V|follow the lead of V|trail V"),
    'trusts':pool("trust V|have faith in V|rely on V|place confidence in V|put trust in V|confide in V")}
DENY={
    'city':pool("P no longer lives in V|V is not where P lives|P has no home in V"),
    'job':pool("P is no V|P no longer works as A V|P has never worked as A V"),
    'colour':pool("P has no fondness for V|V is not P's favourite colour|P no longer likes V"),
    'helps':pool("P is of no help to V|P gives V no help|V receives no help from P|P never helps V|P no longer helps V"),
    'follows':pool("P no longer follows V|P never follows V|V is not followed by P"),
    'trusts':pool("P has no trust in V|P never trusts V|P no longer trusts V|P puts no faith in V|V does not have P's trust")}

def add_scope(r,q,kind,f):
    if kind in (1,2) and r.random()<.21:return paired(r,q,kind)
    if kind==1:
        side=r.choice(ASIDES).replace('#',r.choice(DETAILS))
        core=r.choice(SURE)+' that '+q if r.random()<.32 else q
        if r.random()<.5:return side+r.choice([', but ','. ','. Still, ',', yet ','. However, ','. What I do know is that ','. One thing is clear, '])+core
        return core+r.choice([', but ',', although ',', though ','. ',', even if ','. However, ', ' even though ', ', and '])+side
    if kind==2:
        k=r.random()
        if k<.105:
            if r.random()<.4:return r.choice(DENY[f])
            return 'P '+r.choice(["doesn't","does not","might","might not","may","may not","could","would","will","should","did not","can hardly","cannot"])+' '+r.choice(BASE[f])
        if k<.27:
            base=VERBS[f][0] if f in EDGES else {'job':'work as A','city':'live in','colour':'like'}[f]
            if ' is ' in q and r.random()<.6:
                return q.replace(' is ',r.choice([' is not ',' is never ',' is probably ',' might be ',' may be ',' could be ',' was never ',' is hardly ',' is unlikely to be ',' is possibly ',' is supposedly ',' would be ']),1)
            return 'P '+r.choice(['may','might','will','can','would','could','should','might not','does not','doesn’t',"doesn't",'did not','used to','may or may not','might well','probably will','will never'])+' '+base+' V'
        if k<.48:return r.choice(PRE)+' '+q
        if k<.72:return q+', '+r.choice(POST)
        if k<.87:return r.choice(UNSURE)+' '+r.choice(['that ','whether ',''])+q
        return r.choice(ASIDES).replace('#',r.choice(DETAILS))+', but '+r.choice(UNSURE)+' '+q
    if kind==3:
        s=r.choice(SOURCE)
        w=r.choice(['says','suggests','claims','reports','maintains','insists','states','indicates','has it','tells me','alleges','implies'])
        return r.choice([s+' '+w+' that '+q, r.choice(HEARD)+r.choice([' ',' that '])+q,
          r.choice(HEARD)+' that '+q,q+', '+r.choice(SECOND),q+', '+r.choice(SECOND),
          'according to '+s+', '+q,q+', according to '+s,
          q+', '+r.choice(['going by ','per ','based on ','as reported by ','if you believe ','says ','according to '])+s,
          r.choice(['per ','according to ','based on ','if you believe ','going by ','I heard from '])+s+', '+q,
          q+', '+s+' '+w])
    if r.random()<.52:return q
    if r.random()<.47:
        s=r.choice(TRUSTED)
        return r.choice(['according to '+s+', '+q,s+' confirms that '+q,q+', as '+s+' confirms',
                         q+', per '+s,q+', according to '+s,s+' verifies that '+q])
    return r.choice([r.choice(NOISE)+q,q+r.choice(ENDS),r.choice(SURE)+' that '+q])

def stream(seed,n):
    r=random.Random(198519+seed)
    for _ in range(n):
        f=r.choice(FIELDS)
        kind=r.choices(range(4),[30,23,28,19])[0]
        other=r.random()<.076
        if other:
            kind=2
            q=r.choice(NEG)
        else:
            q=r.choice(BODIES[f])
            if f in EDGES and r.random()<.19:
                q=r.choice(['P '+f+' V','V is '+VERBS[f][1]+' by P'])
            if r.random()<.095:q=r.choice(PAST[f])
            elif r.random()<.16:
                q=re.sub(r'\b(is|lives|trusts|follows|helps|works|likes|resides)\b',
                         lambda m:(m[0]+' now' if m[0]=='is' else r.choice(['always','currently','really','still','certainly','also','now'])+' '+m[0]),q,count=1)
            q=add_scope(r,q,kind,f)
        if r.random()<.14:q=r.choice(['For the record, ','For my notes, ','Actually, ','So, ','One detail. ', 'As an update, ','By the way, '])+q
        if r.random()<.25:q+=r.choice([' these days',' today',' at present',' right now',' as usual',' at work',' in town',' this week',' at the moment'])
        if r.random()<.48:q=q.replace('favourite','favorite').replace('colour','color').replace('rumour','rumor')
        if r.random()<.4:q=q.replace("'","’")
        order=int(re.search(r'\bV\b',q).start()<re.search(r'\bP\b',q).start()) if not other and f in EDGES else -1
        v='Bea' if f in EDGES else r.choice(GROUPS[f])
        q=re.sub(r'\b[PVA]\b',lambda m:{'P':'Ada','V':v,'A':'an' if v=='artist' else 'a'}[m[0]],q)
        yield q+r.choice(['.','.','.','.','!','']),kind,6 if other else FIELDS.index(f),order
