"""Counterbalance context and attribution instead of letting length predict intent."""
import random,re
from language115 import (REG,TOKEN,options,make_edit,stream as original,PREFIX,SAID,WHO,
    QFULL,QOLD,DEST,ASK,AMB,HEDGE,TAIL,NO,JOIN,KEEP,LOST,REPORT,AFTER)

TOPICS=options("the job title|work|employment|occupation|the city|the home city|location|city of residence|the name|home town|where Ada lives|the town|the place|the location|Ada's job|what Ada does|the occupation|favourite colour|the color|the colour|Ada's favorite color|the colour Ada likes|the colour preference|the person Ada trusts|who Ada helps|who Ada trusts|the person Ada helps|the person Ada follows|who Ada follows|the name of the person Ada trusts|the spelling|Ada's city|the entry|Ada|the value|the position|the correct answer|the name I gave you|that record")
END=options("for F|regarding F|when it comes to F|in the box for F|in my last message|on file|in our records|in the notes for F|next to F|in the field for F|as F|under F|in F|in that slot|as the answer for F|for the question about F|on that line|in the list|in my first reply|on the form|instead|from now on|in the database|please|in the last line|for Ada|as my final answer|for this one")
START=options("regarding F|about F|on F|for F|F|F|F update|F correction|as for F|for the record|on the subject of F|for the line about F|let me correct F|an update to F|in F|one fix for F|as far as F goes|concerning F|about my answer|a change for F|when you asked me about F|on the subject of F|my answer to F|the line for F|on the question of F|quick note on F|F change|the entry for F")
WHICH=options("what have you got for F|remember F|did you note F|did I tell you about F|can we change F|can you check F|which one did I mention|what do you have listed|what about F|did I answer the question|what did I say about F|what did I give you for F|do you have that written down|how did I spell it|where does Ada live|who did I say Ada helps|who does Ada trust|did you enter it|is F in there|is there an entry for F|what did you put down")
SINGLE=options("did I say O for F|have you got O listed|do you have O for F|did I write O in the record|did I tell you O|did I name O|did you hear me say O|is O what I said|did I just give you O|was O down as F|have I said O|did you have it as O|did I tell you O was F|did I put down O|was O my choice|did I list O under F|did I say it was O|I wrote O for F, didn't I|is the entry O|did I mention O earlier")
RESP=options("I should have said N|it should have been N|it's N|use N|N is the right one|change that to N|make it N|put N|correct it to N|N is my answer|I mean N|I meant N|it was N|I was wrong, it's N|put down N|list N|it's actually N|please correct it to N|write N there|that needs to be N|replace it with N")
ADDITIONAL=options("trade O for N|swap O for N|O goes, N stays|O out and N in|take O out and put N in|leave O off, go with N|take out O. N goes there|strike O, enter N|instead of O use N|in place of O use N|replace O with N|replace O by N|change O to N|amend O to N|it went from O to N|correct F from O to N|set F to N instead of O|the correct F is N not O|I had O under F but N is correct|N goes in the space marked O|the word N replaces O|the value O changes to N|N is what should go there, not O|I gave O for F but meant N|I meant to say N, not O|I misspoke about F. That's N, not O|N as F, not O|N in lieu of O|N not O for F|delete O, add N|N belongs there in place of O|substitute N for O|make it N where I put O|it should read N, not O|N should be there instead of O|I withdraw O. Use N|set N in place of O|use N where I said O|take N over O|write N, cross out O|N supersedes O|N takes the place of O|convert O to N|O is to be replaced with N|O gives way to N|O was a slip for N|revise the record from O to N|redo that as N, not O")
SPEECH=options("read|said|says|asked|requests|wanted|proposed|suggested|asked us to|called for|instructed us to|told me to|urged me to|demanded|recommended|told the clerk to|proposed we|said to|indicated that we should|wanted me to|suggested we|advised me to|wanted us to|once told me|was suggesting|wants to|wants me to|insisted we|requested we|invited us to|warned us to|said we should")
RETELL=options("according to W|was what W said|was the suggestion from W|is what W wanted|was a request from W|is how W put it|said W|W said|W suggested|W told me|is what W told us|is what W said|was the advice W gave me|was their proposal|as W put it|is what W asked me to do|was what W proposed|was their suggestion|W requested|W said we should|was the instruction I heard|was just an example|is what the note said|is not what I want|was what I heard")
def stream(kind,seed):
    r=random.Random(1151000+seed);pick=r.choice
    previous=original(kind,seed+123)
    while True:
        if r.random()<.22:
            yield next(previous);continue
        label=r.choices([0,1,2,3],[12,23,55,10])[0]
        t=r.random()
        s=pick(ADDITIONAL) if r.random()<.45 else make_edit(r)
        if t<.18:s=pick(SINGLE+QOLD)+'? '+(pick(NO)+', ' if r.random()<.55 else '')+pick(DEST+RESP)
        elif t<.38:s=pick(QFULL+WHICH)+'? '+s
        if r.random()<.53:s=pick(START+PREFIX)+pick([', ',': ',' — ','. ',' - ','; ',' '])+s
        if r.random()<.45:s+=pick([' ', ', '])+pick(END)
        if label==3:s=pick([pick(HEDGE)+' '+s,s+', '+pick(TAIL)])
        if label==0:s=pick([pick(ASK),pick(AMB),s+', is that right',s,pick(WHICH)+'? '+pick(ASK)])+'?'
        if r.random()<.25:
            s=re.sub(r'\b([ON])\b',lambda m:pick(['a ','an ','in ',''])+m[0],s)
        if r.random()<.52:s=re.sub(r'\b([ON])\b',lambda m:'"'+m[0]+'"',s)
        if label==1:
            if r.random()<.32:s='"'+s+'"'
            w=pick(WHO+['Ada']*6)
            intro=pick([w+' '+pick(SAID+SPEECH),pick(REPORT),w+' '+pick(SPEECH)])
            if r.random()<.53:s=intro+pick([' ',' ',': ',', '])+s
            else:s+=pick([', ',' — ',' ','. '])+pick(AFTER+RETELL).replace('W',w)
        if not s.endswith('?'):s+=pick(['.','!','','.'])
        words=TOKEN.findall(re.sub(r'\bF\b',pick(TOPICS),s))
        if words.count('O')!=1 or words.count('N')!=1 or len(words)>48 or len(' '.join(words))>180:continue
        src,dst=words.index('O'),words.index('N')
        words[src]=words[dst]='Perth'
        yield [['WRITE','S0','P0','city','Hobart']],words,[label],[[dst] if label>=2 else []],[[src] if label>=2 else []]
