"""Synthetic paired-value utterances. The destination has no special input marker."""
import random,re
from language114 import (options, REG, TOKEN, SOURCE, DEST, LEADS, CHANGE, AMB, NONE, JOIN, HEDGE, TAIL)

LABELS=['OTHER','REPORTED','EDIT','TENTATIVE']
LOST=options('drop|remove|delete|discard|leave out|eliminate|omit|cross off|cut|strike|forget|take out|ignore|scratch|cancel|cross out|erase|reject|lose|let go of|get rid of|rule out|skip|exclude|strike out|ditch|clear out|do away with|give up|let go of|do not use')
KEEP=options('choose|keep|select|use|save|include|write|take|pick|accept|enter|record|put in|type|add|go with|retain|stick with|prefer|mark|leave in|fill in|put down|set it to|make it|change it to|use the value|log|insert|switch to|opt for|leave it as|read|put')
REM=options('instead of|rather than|in place of|in lieu of|not|over|in preference to|as a replacement for|in substitution for')
TO=options('in favour of|in favor of|for|and go with|and substitute|and use|and choose|in exchange for|and put in|and enter|and insert|and record|and write|and make it')
EXTRA=options("""N should replace O|O should be replaced by N|replace O with N|substitute N for O|swap O for N|replace O by N|use N where O is|O gets replaced with N|I want N instead of O|the right one is N not O|O was the wrong entry. Enter N|the one to remove is O. Put N|what I wanted was N, not O|N belongs where I put O|make O read N|for O please read N|it says O, but it should say N|when I wrote O I meant N|change my answer from O to N|I need O changed to N|I said O but meant N|O was the old value, N is the new one|for Ada I meant N instead of O|for Ada's record it was N not O|the correct entry is N, not O|set it to N, replacing O|use N, never O|I got it mixed up. That's N, not O|I confused it with O. The correct value is N|make it N instead, not O|O needs changing to N|I was mistaken when I said O. It's really N|let N stand in place of O|switch from O to N|revise O to N|O needs to give way to N|O is no good, the replacement is N|put N wherever you see O|scratch out O, type N in its place|O was entered in error. It is N|turn O into N|that was supposed to be N, not O|I had it as O earlier but it is N|N is correct and O should be removed|N is right. O was my mistake|the word is N and not O|set the value to N rather than O|not O. Definitely N|N is the one to keep, O is the one to remove""")
QOLD=options("""did I say O|was it O|is that O|O|did I put O|did I write O|did I give you O|did I tell you it was O|was O my answer|have I got O there|did I just say O|have I said O before|have you got O|is O on file|what did I say, O|do we have O down|why did I say O|was it really O|did I mention O|does that say O|I said O, didn't I|you have O, right|did we record O|is it still showing O|did I have O for Ada|did I say Ada liked O|O again|have I got that as O""")
QFULL=options("did I get that wrong|what did I say|can I make a correction|what was that|remember my answer|did I get it right|was that my mistake|can I fix that|did you get that|can we change it|did you hear me|sorry, what|where was I|see the error")
QENDING=options("are you sure|would that be right|is that so|is that correct|is that true|can you check|is this what I said|is that what I said|do you agree|should we|shall we|is that possible|what do you think")
ASK=options("""did I say O or N|was it O or N|could it be N instead of O|can we change O to N|what if we replaced O with N|would you choose N or O|did I mean N when I said O|what happens if I swap O for N|should I replace O with N|did I tell you O rather than N|was N supposed to replace O|which did I say, N or O|is it N not O|am I meant to put N instead of O|was O an error for N|change O to N|N, not O|should we keep O and discard N|which was it, O or N|which of N and O is saved|was it O? Or N|wasn't it O? Maybe N|can you check O against N|has O been changed to N|is N on file or O|did I say O? Could it be N|is it O? I'm wondering about N|do you know if it was O or N|who said to change O to N""")
SAID=options("said|says|wrote|whispered|told me|asked|suggested|insisted|replied|was saying|announced|declared|yelled|texted me|sent the message|posted|read aloud|commented|joked|claimed|is quoted as saying|sent me a note saying|was quoted as saying|typed|emailed|once wrote|advised|remarked|was told|heard someone say")
WHO=options('Ada|my brother|she|he|a colleague|our teacher|my friend|another person|a stranger|somebody|they|a friend of mine|the speaker|the manager|a neighbour|the other person|a classmate|someone else|the caller')
REPORT=options("""this is a quote|for example|an example would be|the example reads|the book says|I'm quoting Ada|her words were|he wrote this|here is a sample|an illustration|here is the sentence|they used this example|I saw this on a sign|the note said|the message I got was|the example in the manual says|I remember hearing|I read the words|those exact words were|someone told me to|the line is|the exercise said|as a test|suppose someone said|if I said|imagine I said|what if I said|I didn't say|do not do this|just repeating what I heard|the instructions read|this is only an example|I heard someone say|don't change anything|a hypothetical example|the quoted text was|no edits please""")
AFTER=options("is what she said|was her example|is what they wrote|said Ada|he told me|according to Ada|was in the book|was on a card|is a sample instruction|was his suggestion|was an example|is a quotation|is what I heard|was only a test|was just an example|was in their message|is what someone else said|is not my request")
PREFIX=LEADS+options('please correct this|to clarify|one last fix|a small change|sorry about that|correction for Ada|I need to fix something|on second thought|I had that wrong|quick update|after checking|my mistake|I got the words mixed up|looking again|please fix my mistake|actually|I was wrong|that should be|the correction is|please')
NO=options("no|sorry|my mistake|no sorry|oops|wait|actually|nope|sorry about that|I misspoke|my error|no, actually|no, my mistake|I checked|that's wrong")
def make_edit(r):
    pick=r.choice;t=r.random()
    if t<.32:return pick(CHANGE+EXTRA)
    if t<.59:
        a=pick(LOST)+' O';b=pick(KEEP)+' N'
        return pick([a+pick(JOIN+[' and '])+b,b+pick(JOIN+[' and '])+a])
    if t<.72:return pick(KEEP)+' N '+pick(REM)+' O'
    if t<.84:return pick(LOST)+' O '+pick(TO)+' N'
    a=pick(SOURCE);b=pick(DEST)
    return pick([a+pick(JOIN)+b,b+pick(JOIN)+a])

def stream(kind,seed):
    r=random.Random(115023+seed)
    pick=r.choice
    while True:
        alt=r.random()
        text=make_edit(r)
        label=2
        if alt<.18:
            label=0
            text=pick([pick(ASK)+'?',pick(AMB+NONE),text+', '+pick(QENDING)+'?',pick(ASK)+'?'])
        elif alt<.36:
            label=1
            intro=pick([pick(WHO)+' '+pick(SAID),pick(REPORT)])
            quote='"'+text+'"'
            if r.random()<.16:quote=text
            text=pick([intro+pick([': ',', ',' '])+quote,intro+' '+quote,quote+' '+pick(AFTER)])
        elif alt<.57:
            if r.random()<.74:
                text=pick(QOLD)+'? '+(pick(NO)+', ' if r.random()<.74 else '')+pick(DEST+['N','N','N instead','I meant N','it should say N','I should have said N','change it to N','actually N','N is the correction'])
            else:text=pick(QFULL)+'? '+text
        elif alt<.69:
            label=3
            text=pick([pick(HEDGE)+' '+text,text+', '+pick(TAIL)])
        if label!=1 and r.random()<.36:text=pick(PREFIX)+pick([', ',': ','. ',' — ',' '])+text
        if r.random()<.34 and label==2:text+=pick([', please',' please',' for me',' in the record',' for Ada',' this time',' on file',' instead',' now'])
        if r.random()<.21:
            text=re.sub(r'\b([ON])\b',lambda m:pick(['a ','an ','in ',''])+m[0],text)
        if r.random()<(.79 if .69<=alt else .27):
            text=re.sub(r'\b([ON])\b',lambda m:'"'+m[0]+'"',text)
        if not text.endswith('?'):text+=pick(['.','!','','.'])
        words=TOKEN.findall(text)
        if words.count('O')!=1 or words.count('N')!=1 or len(words)>48 or len(' '.join(words))>180:continue
        src,dst=words.index('O'),words.index('N')
        words[src]=words[dst]='Perth'
        yield [['WRITE','S0','P0','city','Hobart']],words,[label],[[dst] if label>=2 else []],[[src] if label>=2 else []]
