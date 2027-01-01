"""Turn-level rehearsal and conversation training. No benchmark labels are used."""
import sys,random,json,re,collections,argparse
from pathlib import Path
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'v66'))
from corpus import digest,stream,dump,tokenizer,encode,sha,normalized,banned,old
SEED=67013
# Each entry gives a topic, a progress detail, a natural follow-up and a small action.
TOPICS=[s.split('|') for s in """piano|played a whole song|Which song did you play?|try the opening bar slowly
guitar|changed chords smoothly|Which chords were you working on?|practise one chord change slowly
bread making|baked a loaf|How did the crust turn out?|start with a small loaf
photography|got a sharp picture|What did you photograph?|take two pictures from different angles
cooking|made a new dish|What did you cook?|try adding one fresh herb
baking|made a cake|What kind of cake was it?|make a small batch first
painting|finished a canvas|What did you paint?|mix two colours on a spare sheet
drawing|finished a portrait|Who did you draw?|start with a loose outline
gardening|grew my first tomato|How did it taste?|try growing herbs in a sunny spot
wood carving|made a spoon|What wood did you use?|draw a simple design first
sewing|made a shirt|What fabric did you choose?|practise on a spare piece of fabric
reading|finished a book|What was the book about?|pick a short story for tonight
singing|sang in front of people|What did you sing?|hum a few notes before you start
writing|finished a short story|What happens in the story?|write one line about a place you know
running|finished a race|How did the last stretch feel?|choose a short route you enjoy
hiking|made it to the top|What could you see from there?|choose a short familiar trail
swimming|finished a lap|How did it feel?|pick one easy stroke to practise
dancing|learned a new step|What style of dance was it?|practise one step to a slow beat
knitting|finished a scarf|What colour is it?|use spare yarn to practise a row
tennis|got my serve right|What helped with the serve?|practise a few slow serves
music|wrote a tune|What does it sound like?|record a few seconds of a tune
drawing comics|finished a page|Who is the main character?|draw a single panel first
learning French|had a short conversation|What did you talk about?|learn one greeting you can use today
birdwatching|spotted a new bird|What did it look like?|watch a quiet spot for a few minutes
camping|spent the night outside|Where did you camp?|make a short packing list
film|finished a short film|What was the film about?|plan the first shot on paper
my bike|fixed the gears|How does it ride now?|check the tyres before a ride
my garden|planted flowers|What flowers did you plant?|look for the sunniest part of the garden
pasta|made noodles from scratch|What sauce went with them?|start with a small ball of dough
my camera|took a clear photo|What was in the photo?|take a picture near a window
bouldering|finished a tricky route|What was the hardest part?|watch how someone else starts a route
the violin|played a whole piece|Which piece did you play?|practise a single phrase slowly""".splitlines()]
NAMES='Maya Nell Theo Dan Jade Luca Lily Gabe Erin Ella Jack Otto Harry Levi Tia Tom Luca Lee Ann Grace Lena Inez Anya Fran Alex Émile Inès Rémi Anaïs Félix Mathéo Luís'.split()
CITIES='Bath Napier Darwin Rome Paris London Rabat Dublin Dublin Sydney Madrid Perth Nelson Lincoln Toronto Osaka Oxford Manila Kyoto Lisbon Bordeaux Lima Cairo Athens Bristol Nantes Melbourne Jakarta Austin Milan'.split()
def marked(action,q):return '['+action+']\n'+q
def turn(r,n):
    pick=r.choice
    (topic,detail,question,tip),(new,second,ask,idea),(other,*_)=r.sample(TOPICS,3)
    start=pick(['This week I’ve been trying','I’ve been thinking about','My latest thing is','I was telling a friend about','I got into','I want to chat about','I’m into','Let’s talk about'])+' '+topic+'.'
    first=pick(['How’s that going?','How are you finding it?','What got you interested in '+topic+'?','What do you enjoy about '+topic+'?'])
    intro=pick(['I','Yesterday I','Last week I','I actually','I finally','This morning I','Guess what, I','I just'])
    news=intro+' '+detail+pick(['!','.','!'])
    h=[(start,first)]
    if r.random()<.6:h.insert(0,(pick(['Hi','Hello there!','Hey, got a minute?','Can we chat?','Hiya','Hey!']),pick(['Of course. What’s on your mind?','Hey!','Sure, go ahead.'])))
    if r.random()<.6:h.append((pick(['I only started recently.','It took a while to get going.','I had a rough start.','The first try was hard.']),pick(['How did it go after that?','And how’s it going now?','What happened next?'])))
    if n=='news':
        cue=pick(['','','acknowledge','acknowledge','','listen','advise'])
        return h,marked(cue,news) if cue else news,pick(['That’s great! ','Nice work! ','Well done! ','That must feel good. '])+question
    if n=='open':
        return h[:-1],pick(['I want to try','I’ve started','I’m getting into','I’m learning about','I’m interested in','Have you heard of','I’ve been busy with','I’ve taken up'])+' '+new+pick(['.','!',' lately.']),pick(['What drew you to '+new+'?','What do you like most about '+new+'?','How did you get into '+new+'?','How’s '+new+' going so far?'])
    h.append((news,question))
    if n=='detail':
        msg=pick(['It was harder than I expected.','I kept getting stuck.','I was disappointed.','It was a bit of a struggle.','I had a setback.','It went badly.'])
        return h,msg,pick(['That sounds frustrating. What happened?','What gave you the most trouble?','Sorry it was tough. Do you want to talk about it?','What was the hardest part?'])
    if n=='shift':
        h.append((pick(['Just listen for a bit.','I don’t want tips.','Let me vent first.','Can we pause?']),pick(['I’m listening.','Sure. Go ahead.'])))
        q=pick(['Now let’s talk about ','New topic, ','Change of subject. I’m into ','Anyway, back to ','What about ','I’d rather talk about ','Can we switch to ','Let’s move on to ','Forget that. I want to discuss '])+new+pick(['.',' instead.','?'])
        cue=pick(['switch','switch','','listen','acknowledge'])
        return h,marked(cue,q) if cue else q,pick(['What interests you about '+new+'?','What do you enjoy about '+new+'?','Sure. How’s '+new+' going?','How did you get into '+new+'?'])
    if n=='return':
        h+=[('Can we talk about '+new+'?', 'Sure. How’s '+new+' going?'),('I '+second+'.',ask)]
        q=pick(['Back to the first thing. What was it?','What was my first topic?','Before '+new+', what were we talking about?','What was I working on earlier?','Remind me what I started with.','What was my earlier topic?'])
        return h,q,pick(['We started with '+topic+'.','You were talking about '+topic+'.'])
    if n=='pause':
        q=pick(['Hold on, I’m still talking.','Wait, I wasn’t done.','Hang on, there’s more.','Please let me finish.','No more suggestions.','One moment, please.','Stop asking me questions.','Let me explain first.','I just need to vent.','Can I finish what I was saying?','No questions for a minute.','Don’t interrupt.','I need to get this out.'])
        cue=pick(['listen','listen','listen','','','acknowledge'])
        return h,marked(cue,q) if cue else q,pick(['Of course. Go ahead.','Take your time. I’m listening.','I’m listening.','Sorry, go on.','Go ahead. I’m here.'])
    if n=='permission':
        h.append((pick(['Just listen for now.','No advice right now.','I need to vent.','I’m not looking for ideas.']),pick(['I’m listening.','Go ahead.'])))
        if r.random()<.5:
            q=pick(['Actually, ask me about it.','You can ask a question now.','One question, please.','Go ahead and ask about '+topic+'.','Ask me something about it instead.'])
            return h,marked('ask',q),pick([question,'What do you like most about '+topic+'?','How do you feel about '+topic+' now?'])
        q=pick(['Okay, one tip now.','Actually, what should I try?','Now give me an idea.','One suggestion would help.','Any advice for '+topic+'?','What can I try next?'])
        return h,marked('advise',q),'For '+topic+', '+tip+'.'
    if n=='end':
        q=pick(['I should get going.','I’m off now.','I need to run.','I’ve got to go now.','Catch you another day!','That’s it, bye.','I have to head out.','Time to sign off.','See you around!','I’ll leave it there.','Nice talking to you, goodbye!','Talk again later.','I’m done for the day.'])
        cue=pick(['close','close','close','','','acknowledge'])
        return h,marked(cue,q) if cue else q,pick(['See you later!','Bye for now!','Take care. See you soon!','Goodbye!','Talk soon. Bye!'])
    if n=='continue':
        q=pick(['Thanks, I’m still here.','Thanks, one more thing.','Thanks. I have more to tell you.','I appreciate that.','Thank you, that helped.','Cheers!','Thanks so much.','Thanks, can we keep going?','I’m not leaving yet.','Thanks for listening.'])
        return h,q,pick(['You’re welcome.','I’m here. Go ahead.','Of course. I’m listening.','Any time. What’s on your mind?'])
    if n=='hello':
        h=[] if r.random()<.35 else h
        return h,pick(['hi','hey','hello','hey there','hi there','hello again','heya','hey, how’s it going','hello, how are you','how are you doing','hi, how are you','g’day','yo','hello there','hey mate','hi again','how are things','can we chat'])+pick(['','!','?',' :)']),pick(['Hey! How’s your day going?','Hi! What’s on your mind?','Hey! Good to hear from you.','Hello! How are you doing?'])
    name,b,c,d=r.sample(list(dict.fromkeys(NAMES)),4)
    city,alt,third=r.sample(list(dict.fromkeys(CITIES)),3)
    if n=='fact':
        who=pick([name,'I',name])
        verb=' live in ' if who=='I' else ' lives in '
        text=who+verb+city+'.'
        if r.random()<.45:
            h=[(who+verb+alt+'.','Thanks for telling me.')]
            return h,pick(['Actually, ','Correction, ','Sorry, ','Update, '])+text,pick(['Thanks for the correction.','Thanks for clearing that up.','Got it. Thanks for the update.'])
        msg=pick([text,text,text,'My name is '+name+'.','I like '+topic+'.',text+' '+b+' lives in '+alt+'.',name+' is friends with '+c+'.'])
        return pick([[],h,h[:1]]),msg,pick(['Thanks for telling me.','Got it.','Okay, thanks for sharing that.','Thanks for sharing.'])
    if n=='path':
        people=[name,b,c,d][:r.randint(2,4)]
        links=[a+' is friends with '+z+'.' for a,z in zip(people,people[1:])]
        answer=people[-1]+' lives in '+city+'.'
        chain=people[0]+"'s friend"*(len(people)-1)
        q=pick(['Where does '+chain+' live?', 'What is '+chain+"'s city?"])
        distractors=[name+' lives in '+alt+'.',people[-1]+' moved away from '+third+'.']
        hist=links+[answer]+distractors
        r.shuffle(hist)
        prefix=pick([answer,answer,answer,' '.join(links+[answer])])
        return [(s,pick(['Okay.','Got it.','Thanks for telling me.'])) for s in hist[-r.randint(1,5):]],prefix+'\n'+q,answer
    raise ValueError(n)

def build(a):
    out=a.out
    out.mkdir(parents=True,exist_ok=False)
    held=a.new/'eval/reserved.jsonl'
    graph=a.new/'evidence/challenge.jsonl'
    assert digest(held)=='d3b8076ccce8850eeb2d6b8823ed574cee695121685c39c663f886571a029319'
    assert digest(graph)=='db4fe7c14c0f65f3a4cc9b2f270bb53787fb81084039651867cce9447790daf5'
    deny=set()
    def reserve(s):deny.add(normalized(s))
    for path in (held,graph):
        for row in stream(path):
            reserve(row['question'])
            for q,_ in row['history']:reserve(q)
    for folder in ('legacy','live','reserved','held','fresh','routed'):
        for row in stream(a.prior/'eval/release'/folder/'candidate.jsonl'):reserve(row['question'])
    tok=tokenizer()
    dev=a.prior/'data/dev.jsonl'
    import shutil
    shutil.copyfile(dev,out/'dev.jsonl')
    exact=set()
    def utterances(x):
        for i,k in enumerate(x):
            if k==1:
                q=tok.decode(x[i+1:x.index(2,i+1)])
                yield normalized(q.split('\n')[-1])
    for path in (dev,a.prev/'data/dev.jsonl'):
        for x,y,g in stream(path):
            exact.add(sha(x))
            if g.startswith(('chat.','local.')):deny.update(utterances(x))
    for f in ('conv_eval','general_qa_eval','valid','test'):
        for row in stream(a.root/(f+'.jsonl')):
            triplet=old.decode(row)
            if triplet:reserve(triplet[1])
    r=random.Random(SEED)
    train=[];used=set();pool=collections.defaultdict(list)
    src=a.prior/'data/train.jsonl'
    assert digest(src)=='617207f6017842f5b4c835a80b4bb1e78c66d6f63903d4f4b4ed58a57bf0a798'
    for x,y,g in stream(src):
        if g.startswith('prose.'):pool['prose'].append((x,y,g));continue
        used.add(sha(x))
        if any(s in deny for s in utterances(x)):continue
        key='local' if g.startswith('local.') else 'old' if g=='old' else 'other'
        pool[key].append((x,y,g))
    for k,n in dict(old=14500,other=9000,local=9500,prose=5500).items():
        rows=pool[k];print(k,len(rows),flush=True);train+=r.sample(rows,n)
    def accept(item,group):
        h,q,ans=item
        if any(normalized(s.split('\n')[-1]) in deny for s in [q]+[s for s,_ in h]):return False
        z=encode(item)
        if z is None or min(z[0])==0 or sha(z[0]) in exact:return False
        key=sha(z[0])
        if key in used:return False
        used.add(key);train.append((*z,group));return True
    source=a.root/'hf_conv_mega.jsonl'
    seen=set()
    for row in stream(source):
        if row['split']!='train' or row['category']!='chat' or row['source'] not in ('hf_conv:empathetic','hf_conv:blended_skill_talk','hf_conv:smoltalk_everyday'):continue
        triplet=old.decode(row)
        if not triplet:continue
        h,q,ans=triplet
        if not h or len(h)>3 or not 8<=len(q)<=220 or not 10<=len(ans)<=190 or ans[-1] not in '.?!' or ans.count('?')>1:continue
        text=' '.join([q,ans]+[s for z in h for s in z])
        if banned(text) or re.search(r'\b(?:grief|mourning|passed away|died|dying|fight|crime|stolen|grieving|accident|drunk|divorce|disease|pregnant|injured|injury|surgery|funeral|death|sex\w*|firearm|war|pain|illness|tips to|step by step)\b',text,re.I):continue
        key=normalized(q)
        if key in seen:continue
        if accept(triplet,'local.'+row['source'].split(':')[1]):seen.add(key)
    print('new local',len(seen),flush=True)
    for name,n in dict(news=2700,open=1800,detail=1250,shift=3300,return_to=2350,pause=2600,
                            permission=2950,end=2100,continue_on=1350,hello=750,fact=4250,path=4800).items():
        k=name.split('_')[0]
        for i in range(n):
            for attempt in range(500):
                if accept(turn(r,k),'new.'+name):break
            else:raise ValueError(('exhausted',k,i))
        print('created',k,n,flush=True)
    dest=out/'train.jsonl'
    stats=collections.defaultdict(collections.Counter)
    with dest.open('w',encoding='utf8',newline='\n') as f:
        for x,y,g in train:
            stats[g].update(rows=1,tokens=len(x)+len(y),supervised=len(y),multi=int(x.count(1)>1))
            f.write(json.dumps([x,y,g],separators=(',',':'))+'\n')
    report=dict(seed=SEED,smoke=False,reserved=digest(held),evidence=digest(graph),prior=digest(src),source={source.name:digest(source)},
                generator=digest(Path(__file__)),train=dict(sha256=digest(dest),groups=stats,**sum(stats.values(),collections.Counter())),
                dev=json.loads((a.prior/'data/data.json').read_text())['dev'])
    assert digest(dev)==report['dev']['sha256']
    dump(out/'data.json',report);print(sum(stats.values(),collections.Counter()))

if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ('new','prior','prev','root','out'):p.add_argument('--'+k,required=True,type=Path)
    build(p.parse_args())
