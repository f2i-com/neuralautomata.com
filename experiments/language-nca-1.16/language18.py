"""Generate short supported statements, foils, reversed forms and unasserted claims."""
import random,re
from lnca.tokens import FIELDS,PERSON,GROUPS
from lnca.planner import EDGES

def pool(s):return s.split('|')
ATTR={
'city':pool("P lives in V|P resides in V|P is based in V|P has a home in V|P is a resident of V|P is living in V|P is domiciled in V|P has settled in V|P has moved to V|P moved to V|P makes a home in V|P makes V home|P calls V home|P calls the city of V home|P is at home in V|P's home city is V|P's address is in V|P has an address in V|P's residence is in V|P is a V resident|P currently resides in V|P now lives in V|P lives over in V|P lives out in V|P's home is V|P is living over in V|V is home to P|V is where P lives|V is where P resides|V is where P is based|V is the home of P|V is the city P lives in|V is P's home town|V is P's home city|V is P's place of residence|It's V that P calls home|P has a place in V|P is settled in V|The home address for P is in V|As for P, home is V|P hangs their hat in V|Home for P is V|P lives and works in V|I can confirm P is a resident of V"),
'colour':pool("P likes V|P loves V best|P adores V|P prefers V|P chooses V above all others|P likes V most|P really likes V|P's top colour is V|P likes the colour V|P is fond of V|P has a preference for V|P has a favourite shade, V|P favours V over all others|P's favourite shade is V|P's colour of choice is V|The colour P loves best is V|The shade P likes most is V|The colour that P prefers is V|P is partial to V|P has a soft spot for V|V is P's favourite|V is P's top choice of colour|V is the colour of choice for P|V is the shade P prefers|V ranks first for P|V is the favourite colour of P|V comes first on P's list of colours|P picks V over every other colour|P would choose V over any other colour|P's first choice of colour is V|When it comes to colours P likes V|The preference of P is V|For P the best colour is V|Of all the shades P likes V best"),
'job':pool("P works as A V|P is A V|P works as a V|P has a job as A V|P is employed as A V|P is working as A V|P earns a living as A V|P makes a living as A V|P's profession is V|P's line of work is V|P works full time as A V|P is A V by trade|P is A V for a living|P holds a position as A V|P has taken a job as A V|P's occupation is V|P's job is to work as A V|P's career is as A V|P is in the role of A V|P is now A V|P has become A V|P trains and works as A V|A V is what P does for work|A V is what P is|A V by profession, P works full time|A V by training, P works as one|The V here is P|The V is P|V is the occupation listed for P|A V is what P has become|A V is what P works as|For work P is A V|P serves as A V|The job of P is V|P's employed as A V")}
VERBS={'trusts':('trust','trusted','trusting'),'helps':('help','helped','helping'),
       'follows':('follow','followed','following')}
EXTRA={
'trusts':pool("P places trust in V|P confides in V|P has faith in V|P trusts in V|P puts faith in V|P has confidence in V|P relies on V|P counts on V|P places confidence in V|P puts their trust in V|P puts complete trust in V|P entrusts things to V|V has the trust of P|V enjoys P's trust|V has earned P's trust|V has the confidence of P|V is trusted completely by P|V is someone P relies on|V is the person P has faith in|V can count on P's trust|V is someone in whom P places trust|The person P relies on is V"),
'helps':pool("P gives V some help|P offers V help|P is helping V out|P lends a hand to V|P gives V a hand|P lends V a helping hand|P aids V|P assists V|P supports V|P comes to V's aid|P provides assistance to V|P is there to help V|P gives assistance to V|P lends support to V|V gets assistance from P|V receives help from P|V gets a hand from P|V benefits from P's help|V is assisted by P|V is aided by P|V gets support from P|V has P's help|V is the person P assists|The help V receives is from P|The person helped by P is V|P is the one giving V a hand"),
'follows':pool("P is a follower of V|P follows V's lead|P goes after V|P trails V|P walks behind V|P keeps following V|P follows along behind V|P takes the lead from V|P takes cues from V|P is following in V's footsteps|P is one of V's followers|P follows the example of V|P follows after V|P follows the lead of V|P is right behind V|V is followed by P|V has P as a follower|V counts P among their followers|V is the one P is following|V is the person P follows behind|V is the one whose lead P follows|V is being followed by P|V is the person who P follows|V is the leader P follows")}
NOISE=pool("For my notes, |Actually, |To be clear, |I know that |I can confirm that |Here is a fact. |Just so you know, |This is confirmed. |As it happens, |I checked and |For the record, |The record shows that |Let me add that |One detail, |Here is an update. |Correction, |To confirm, |I meant |I know for sure that |I am sure that |I saw that |In fact, |It is true that |It turns out that |I know |Without a doubt, |I am certain that |It is confirmed that |There is no doubt that |A quick update. ")
ENDS=pool(", for the record|, as usual|, by the way|, I can confirm|, for sure|, as of now|, that is certain|, according to the official record| as always| these days| right now| at present|, definitely|, I checked|, as we know")
PREFIX=pool("Maybe |Perhaps |Allegedly |Supposedly |Apparently |Possibly |Reportedly |I hear |I heard that |People say |There is a rumour that |Word is that |The word going around is |Someone said |I was told that |Rumour has it that |There is a chance that |It might be that |It could be that |From what I hear, |According to someone, |My guess is |I gather |I think |I suspect that |I believe |I doubt that |I wonder if |It's said that |It's not true that |I cannot confirm that |It isn't the case that |I deny that |I can't say that |Someone claims |I am not convinced |I am unsure if |It seems |I have no idea whether |I have a hunch |There's talk that |It looks like |It sounds as if |My guess would be that |It is possible that |If |Suppose |Say |Assume |Imagine |Provided that |What if |In case |Let's pretend |For the sake of argument, |In a story, |In a hypothetical world |There are reports that |It is false that |I wish |I don't think |It is a lie that |In the past |I used to think |I've been told |I was joking when I said |I'm guessing |The rumour is |It is only a rumour that |We don't know if ")
SUFFIX=pool(", apparently|, it seems|, they say|, someone said|, I hear|, I think|, I believe|, but I am guessing|, possibly|, maybe|, if the reports are true|, or so I'm told|, although I could be wrong|, but that's gossip|, I suspect|, I am not sure|, perhaps|, in theory|, supposedly|, if that happens|, I guess|, if the story is right|, if you believe the rumours|, so I heard|, according to a rumour|, I doubt it|, allegedly|, or maybe not|, I suppose|, if only for a day|, from what I hear|, but that may be false")
OTHER=pool("P visited V|P wants to visit V|P left V|P works in V|P was born in V|P comes from V|P grew up in V|P travelled to V|P likes visiting V|P is on holiday in V|P has a V shirt|P wears V|P bought a V jacket|P painted the house V|P used to be A V|P wants to be A V|P is talking to A V|P knows A V|P knows V|P likes working with V|P is near V|P dislikes V|P is friends with V|P hired V|P works for V|P met V|P watched V|P manages V|P visits V|P used to live in V|V is a friend of P|V works with P|P admires V|P spoke to V|P telephoned V|P is the boss of V")

for edge,(base,pp,ing) in VERBS.items():
    EXTRA[edge]+=pool(f"P {edge} V|P does {base} V|P is {ing} V|P keeps {ing} V|P is the one who {edge} V|P is the person who {edge} V|P is someone who {edge} V|P is the one {ing} V|P is someone {ing} V|P is the person V is {pp} by|P is who V is {pp} by|It is P who {edge} V|The one who {edge} V is P|The person {ing} V is P|Who {edge} V is P|As for P, they {base} V|With P, the person they {base} is V|When it comes to P, they {base} V|In P's case they {base} V|P, for one, {edge} V|V is {pp} by P|V is being {pp} by P|V gets {pp} by P|V is the one P {edge}|V is the person that P {edge}|V is the person whom P {edge}|V is someone that P {edge}|V is someone P {edge}|V is who P {edge}|V is the one that P is {ing}|V is the one who is {pp} by P|V is one of the people P {edge}|V is the person {pp} by P|It is V that P {edge}|It is V whom P {edge}|The one P {edge} is V|The person {pp} by P is V|The one whom P {edge} is V|Among the people P {edge} is V|One of those {pp} by P is V|One of the people P {edge} is V|The one P is {ing} is V|It is P that {edge} V|P is the one by whom V is {pp}|V, that's who P {edge}|P is the one V gets {pp} by")
ADVERBS=pool('always|definitely|really|certainly|now|also|actually|often|regularly|usually|still|only|currently|indeed|personally|in fact|absolutely|consistently')
def stream(seed,n):
    r=random.Random(18731+seed)
    for _ in range(n):
        f=r.choice(FIELDS)
        positive=r.random()<.55
        unrelated=not positive and r.random()<.21
        pool_=EXTRA[f] if f in EDGES else ATTR[f]
        t=r.choice(pool_)
        if f in EDGES and r.random()<.22:t=r.choice(['P '+f+' V','V is '+VERBS[f][1]+' by P'])
        if unrelated:t=r.choice(OTHER)
        if not unrelated and r.random()<.24:
            t=re.sub(r'\b(is|resides|lives|works|likes|trusts|helps|follows)\b',
                     lambda m: (m[0]+' '+r.choice(ADVERBS) if m[0]=='is' else r.choice(ADVERBS)+' '+m[0]),t,count=1)
        if not positive and not unrelated:
            k=r.randrange(4)
            if k==0:t+=r.choice(SUFFIX)
            elif k==1:
                if ' is ' in t:t=t.replace(' is ',r.choice([' may be ',' is not ',' is never ',' would be ',' could be ',' might be ',' is allegedly ',' is probably ',' is supposedly ']),1)
                else:
                    verb=r.choice([f[:-1] if f in EDGES else dict(city='live in',colour='like',job='work as A')[f]])
                    t='P '+r.choice(['may','could','might','would','does not',"doesn’t","doesn't",'used to','will','may not','should','can','might just'])+' '+verb+' V'
            else:t=r.choice(PREFIX)+t
        if r.random()<.38:t=r.choice(NOISE)+t
        if r.random()<.17:t+=r.choice(ENDS)
        if r.random()<.43:t=t.replace('colour','color').replace('favourite','favorite').replace('rumour','rumor')
        if r.random()<.5:t=t.replace("'",'’')
        v=r.choice(GROUPS[f]) if f not in EDGES else 'Bea'
        q=t
        order=int(re.search(r'\bV\b',q).start()<re.search(r'\bP\b',q).start()) if not unrelated else -1
        text=re.sub(r'\b[PVA]\b',lambda m:{'P':'Ada','V':v,'A':('an' if v=='artist' else 'a')}[m[0]],q)
        text=text+r.choice(['.','.','.','','!'])
        yield text,int(positive),FIELDS.index(f) if not unrelated else 6,order if f in EDGES else -1
