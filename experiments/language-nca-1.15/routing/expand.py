"""Second training run. Vary incidental activities, people and background details."""
import random
import re
from dialogue112 import REG,options,routing,TOKEN,FACTS,ASK,SMALL
from lnca.tokens import GROUPS

SUB=options("I|you|we|they|my friend|everyone|the neighbours|the class|the driver|the pilot|my dad|my aunt|the manager|that artist|a doctor|our teacher|P|Q|P and Q|a colleague of P")
DO=options("found|picked up|was reading|lost|walked past|forgot|noticed|opened|wrote about|stood by|carried|tried to fix|was looking at|sat next to|spent all day on|looked for|sent|ordered|was talking about|remembered|had to deal with|showed me|asked about|took a picture of|was getting|had|wanted|didn't like|broke|have seen|missed|was expecting|went to see|painted|described|was watching|went back to|waited for|worked on|was visiting|kept|was telling Q about")
OBJ=options("the coffee|a letter|a book|the dishes|a cup of tea|today's newspaper|the window|the radio|the meeting|the keys|the mail|their homework|the concert|a cat|the garden|that shirt|a C jacket|a C car|my pen|the dog|my desk|an interesting movie|the sports results|a C bag|the concert tickets|dinner|the new phone|a gift|the old computer|a train|the bus|some music|a parcel|the traffic|my laptop|the lights|our plans for tomorrow|the cake|a walk|the office|the lake|the doctor|the shop|the clock|something|a game|the station")
TAIL=options("today|last night|this week|this morning|at noon|five minutes ago|for a while|outside|near V|in V|on the bus|in the kitchen|after lunch|on the way back|on my way to work|earlier|before that|on Sunday|because of the rain|yesterday|for a bit|at the airport|yesterday afternoon|last Tuesday|upstairs|in the park|with Q|by the school|again|too")
LEAD=options("Just a second|Hey|On another note|Hi|Welcome back|Anyway|Listen|Hang on|Sorry|No problem|Incidentally|Obviously|By the way|Thanks|Thank you|That's nice|What a day|OK|Great|One moment|You know|Oh|Alright|Guess what|Back again|For what it's worth|Yesterday|All right|Just so you know")
ASIDE=options("hold on while I answer this|that was a long interruption|let's take a short break|please wait|I have to step out|it is very quiet|I was distracted|the connection just dropped|I am back now|I have to take this call|thanks for your patience|sorry for keeping you waiting|I was away for a while|I'm almost finished|give me a couple of minutes|time for some tea|can we get going|excuse the interruption|there's someone at the door|hang on for a second|I have to get going|I have an appointment|it is getting cold|it was very funny|what an afternoon|I just saw P|P and I go back a long way|P said hello to Q|I talked to P|I was thinking of P|P was in V yesterday|it reminds me of home|that was quite a story|I love the C sky|I'm glad to hear that|the weather here is wonderful|there was a storm in V|we used to go to V|I ran into P|P and Q are here|V has been very busy|I hope you're doing well|P is wearing C|P came by|P was late to work|my favourite colour is C|I once wanted to work as a J|the J was right on time|P is meeting Q|I didn't hear the phone|that's interesting|sorry to bother you|I can't find my notes")
UNSURE=options("I don't know if|I am unsure when|I'm not certain whether|it's possible that|I doubt that|I'm wondering whether|I think that|maybe|I hope|I can't remember whether|I am sure that|apparently|I just heard that|I'm not sure if|I wonder if")
ADDFACT=options("P has put their trust in Q|P puts a lot of trust in Q|P lends Q a hand|P is someone who follows Q|P lives in V now|P makes a living as a J|P calls V their home|P really likes C|P works as a J in town|P likes the colour C|P's favourite color is C|P's place of residence is V|P is a J by trade|P is living in V|P has a job as a J|P gives help to Q|P is a follower of Q|P is the person Q trusts")
QUAL=options("The second part of that could be a mistake|I'm having doubts about the one concerning P|The earlier information needs checking|I may have that backwards|I have doubts about the two statements|That last detail still needs work|Maybe I got the first part wrong|I don't stand by the last thing I told you|That information is not confirmed|I might have remembered it incorrectly|I have a correction about that|Forget what I said about P|I'm positive about that now|Hold off on the first one|On reflection I could have mixed those up|There's a chance I got the city wrong|I'm not certain whether the first claim is right|I stand by both facts|Those details are fine|Check both claims again|Please double check what I said|I'm less confident about what I said earlier|I may have been mistaken|I can confirm that now|I had that right the first time|I take that back|I'd like to qualify the previous statement")
def fill(r,text):
    p,q=r.sample(list(REG),2)
    subs={'P':p,'Q':q,**{k:r.choice(GROUPS[f]) for k,f in [('J','job'),('C','colour'),('V','city')]}}
    return re.sub(r'\b[PQJCV]\b',lambda m:subs[m[0]],text).replace('a artist','an artist')
def generate(seed):
    r=random.Random(112610+seed)
    base=routing(seed+911)
    while True:
        mode=r.random()
        if mode<.55:
            yield next(base);continue
        if mode<.89:
            k=2
            text=' '.join(r.choice(v) for v in [SUB,DO,OBJ])
            if r.random()<.4:text=r.choice(ASIDE)
            if r.random()<.63:text+=' '+r.choice(TAIL)
            if r.random()<.16:text=r.choice(UNSURE)+' '+text
        elif mode<.93:k=0;text=r.choice(FACTS+ADDFACT)
        elif mode<.97:k=1;text=r.choice(QUAL)
        else:k=3;text=r.choice(ASK)
        if r.random()<.5:text=r.choice(LEAD)+r.choice([', ','. ',' — '])+text
        text=fill(r,text)+r.choice(['?','?',''] if k==3 else ['.','','.','!'])
        if len(text)<=180:yield [],TOKEN.findall(text),[k],[[]],[[]]
