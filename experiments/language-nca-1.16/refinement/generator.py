"""Augment the initial reply stream with contextual arguments and two-clause decisions."""
from language116 import (options,random,TOKEN,REG,WAIT,NO,YES,YES2,NO2,WAIT2,WHO,LEAD,TAILS,
                         JOINERS,stream as first)
FIELDS=options("city|hometown|job|title|occupation|work|colour|favorite|shade|trust|help|helping|following|friend|contact|person|name|location|address|place|role|town|profession|colour preference|home|note|relationship|file|entry|line|field|record|choice|answer|detail|fact")
ADOPT=YES2+options("put down|mark|please write|please put|please include|write down|save|go with|take|make|put in|I am choosing|adopt|include|pick|we'll take|give me|let us take|now use|go for|implement|do make|please use|do use|use|use|enter|take up|select|please record|record|list|switch to|change to|replace it with|I will follow|go ahead and use|settle on|add|type in|put it down as|log|I will go with|I prefer|change the record to match|I will take|carry on with|let's try|note|let's follow|I'm saying yes to|let's change it to|put on file|put it as|we can adopt|update it to|I'm backing|make it|I decided in favour of|please proceed with|I confirm")
KEEP=options("keep|keep using|retain|don't touch|please leave|I choose to keep|stay with|stick with|I'm sticking with|revert to|go back to|I'm going back to|return to|I stand by|don't alter|no need to change|leave|preserve|I'd like to retain|I want to keep|I will keep|keep showing|I'm keeping|I still want|stay on|use|restore|leave it at|forget about changing")
OLD=options("old|original|first|previous|earlier|current|existing|initial|unchanged|saved|former|prior")
NEW=options("new|suggested|proposed|alternative|other|latest|second|replacement|different|revised|recommended|updated|latter")
VOICE=options("they|she|he|my manager|my colleague|my uncle|my neighbour|our friend|someone|my coach|my relative|my editor|my teammate|my cousin|my sister|my friend|our adviser|my mate|the other speaker|that person")
VERB=options("suggested|proposed|offered|mentioned|recommended|picked|wanted|chose|asked for|wants|requested|put forward|gave me|brought up|said|prefers|had in mind")
TAIL=options("for that|after all|now|in my file|right away|on the record|on file|in writing|in its place|today|instead|in the notes|for me|just like that|from now on|on my behalf|this time|in that field|in that entry|as we discussed|this once|for real|as of now|going forward|there|in the end|on the page|for them|as requested")
STARTS=[options("I am thinking about it|I haven't said yes|I am still considering it|ask me tomorrow|no answer yet|maybe|it sounds interesting|I didn't decide yet|I am not ready|I'm looking at it|I need time|I'm waiting to decide|there's no decision yet|it was only an idea|let me mull it over|all hypothetical|I'm looking into it|I'm not sure yet"),
 NO+options("no|on reflection, no|I've changed my answer to no|that was a mistake|ignore my last instruction|please disregard that|I take back my decision|stop|scratch that|I can't stand by that|no deal|absolutely not|I changed my mind against it|I'm reversing that request|turn that down|no, let's not|I've decided to pass|no edits|hold it|call that off"),
 YES+options("yes|that works for me|fine by me|all right|that gets my vote|it has my approval|I am in|make it a yes|I'm with them|I have come around|I've changed my answer to yes|I changed my mind in favour of it|I agree|yes please|I'll take it|that sounds good|I'm convinced|I'll follow that advice|agreed|I approve|that's my choice|that's settled|I will take them up on it")]
def stream(kind,seed):
    r=random.Random(1160927+seed);p=r.choice
    old=first('reply',seed+914)
    while True:
        if r.random()<.32:
            yield next(old)
            continue
        label=r.choices([0,1,2],[30,32,38])[0]
        field=p(FIELDS);what=p([field,*TAILS,'one','thing','version','option','wording','value'])
        who=p(VOICE);verb=p(VERB)
        item=p(['the '+p(NEW)+' '+field,'what '+who+' '+verb,'the '+field+' '+who+' '+verb,
                'the '+what+' '+who+' '+verb,'the '+p(NEW)+' '+what,'it','that','their '+what,
                'that '+p(TAILS),'the '+p(TAILS)+' for the '+field,
                p(['his','her','their',"my friend's",who+"'s"])+' '+p(['choice','recommendation','idea','suggestion','pick','advice','proposal','version','option'])])
        keep='the '+p(OLD)+' '+p([field,what,'one','record','value','entry','version'])
        action=p(ADOPT)+' '+item
        decline=p([p(KEEP)+' '+keep,p(NO2)+' '+item,"don't "+p(['use','save','write','make','record','act on'])+' '+item,p(NO)])
        pause=p([p(WAIT2)+' '+item,p(WAIT),who+' '+p(['wants to','would','asked me to','said to','might','would like to'])+' '+action,
                 p(['if I','what if I','I might','maybe I will','could we','suppose we'])+' '+action,
                 p(["I haven't decided whether to","I'm not ready to","I'm still considering whether to","I am thinking about whether to","I might"])+' '+action])
        s=[pause,decline,action][label]
        if r.random()<.38:s+=' '+p(TAIL)
        if r.random()<.5:s=p(STARTS[label])+p(['. ','. ',', ','! '])+s
        if r.random()<.48:s=p(LEAD)+p(JOINERS)+s
        elif r.random()<.42:s=p(['about','for','as for','speaking of','regarding'])+' the '+field+', '+s
        if r.random()<.23:s+=' '+p(['for the','on the','about the','in the'])+' '+field
        words=TOKEN.findall(s.replace("'",p(["'","'","’"]))+p(['.','.','!','','.']))
        if len(words)<=48 and len(' '.join(words))<=180:
            yield [['WRITE','S0','P0','city','Hobart']],words,[label],[[]],[[]]
