"""Train on paired speech acts. The opening, field and names are deliberately absent."""
import random
from language116 import YES,NO,WAIT,WHO,LEAD

def split(s):return s.split('|')
OBJECTS=[
 split("objection|objections|objection|objection|opposition|opposition|opposition to it|refusal|refusal|veto|veto|protest|complaint|dissent|reservation|reservations|misgivings|concerns|resistance|pushback|criticism|disagreement|negative vote|no vote|rejection|rejection|ban|block|hold|disapproval|warning against it|argument against it|case against it|insistence that we leave it|vote against it|decision to refuse|decision to oppose it|request to stop it|instruction to leave it alone|request not to do it|order to keep the old one|opposition to the proposal|objection to the change"),
 split("request|request|request|requests|instruction|instruction|instructions|order|order|directive|suggestion|proposal|recommendation|approval|approval|consent|permission|authorisation|authorization|endorsement|support|support for the change|backing|go-ahead|agreement|acceptance|demand|application|invitation|command|amendment|edit|correction|change|choice|update|call for the change|decision to accept|vote for it|vote in favour|decision to proceed|request to do it|instruction to make the change|request for the change|request for the update|order to proceed")]
VERBS=split("withdraw|withdraw|withdraw|retract|retract|cancel|rescind|take back|take back|drop|drop|reverse|revoke|remove|abandon|recall|back down from|back away from|set aside|strike out|scrap|erase|forget|discard|undo|renounce|give up|waive|let go of|stand down from|go back on|pull back|shelve|backtrack on|walk back|call off|lift|release|nullify")
GER=split("withdrawing|withdrawing|taking back|retracting|pulling|dropping|reversing|giving up|rescinding|lifting|removing|waiving|cancelling|revoking|abandoning|calling off|backing away from|walking back")
PAST=split("withdrawn|withdrawn|retracted|taken back|rescinded|dropped|reversed|lifted|waived|removed|forgotten|revoked|cancelled|canceled|abandoned|reconsidered|dismissed")
ADJ=split("previous|prior|earlier|former|initial|original|old|last|recent|formal|written|strong|first|only|standing|remaining|own|whole|main")
LEADS=LEAD+split("to clarify|in writing|after a rethink|upon reflection|please note that|after a lot of thought|for the record|just so we're clear|following our talk|to be clear|I have changed my position|about the proposed change|about that change|as of today|sorry about that|right then")
END=split("now|after all|immediately|this time|from before|from earlier|after some thought|at this point|as of now|entirely|in full|to that|regarding the proposal|about this|from the notes|about the edit|on this issue|today|without conditions")
YES1=YES+split("please proceed|go ahead with the change|make that edit|please make the change now|use the alternative|change it now|I agree to the change|I am saying yes|I approve it|I give you permission to proceed|you have my permission|do what was suggested|switch it|record the proposed value|please update the entry|we can make the change|please enter the new one|now carry on|make it official|please go ahead with this|I'm ready for you to do it|you may proceed|make the replacement|the change has my approval|apply the update|I approve|do it now|let the change go through|I'm authorising the change|the update can go ahead|go for it|make the swap|put the second one down|let it go through|replace it now|do make the change")
NO1=NO+split("do nothing|that's not permission|do not update it|don't act on it|don't do anything|no updates|keep the saved entry|stay with the original|leave it alone|leave the current one in place|I still say no|stop the update|please don't proceed|the change is off|I refuse the change|no edits please|the new one is wrong|I oppose it|do not go ahead|hold off on the change|nothing is to change|leave everything as is|I did not say yes|keep things as they are|do not record a change|don't change it yet|I'm not asking you to act")
UNSURE=WAIT+split("I'm just removing the objection|that's all|I still have to decide|nothing more|I'll let you know|that isn't a decision|let's talk later|I haven't given the go-ahead|no decision yet|I'm just clearing that up|I'm undecided about the change")
BASE=split("I V my X|I V my X|I V my X|I hereby V my X|I now V my X|I want to V my X|I'd like to V my X|let me V my X|I officially V my X|I'm G my X|I am G my X|we V our X|I'm formally G my X|I've P my X|I have P my X|I have now P my X|my X is P|my X is hereby P|my X has been P|consider my X P|please consider my X P|please V my X|V my X|please disregard my X|strike my X from the record|I no longer stand by my X|I no longer have any X|my X no longer stands|my X is off the table|my X is gone|my X no longer applies|my X is no longer in effect|my X is void|there goes my X|I'm taking my X back|I'm dropping the X I made|I V the X I made earlier|I V that X|I V the X|the X I raised is P|as for my X, I take it back|that X of mine is P|my X has been lifted|I withdraw what I said about my X|forget my X|my X, I V it")
BLOCK=split("I don't V my X|I won't V my X|I haven't P my X|I am not G my X|I have never P my X|I'm not going to V my X|I didn't V my X|I did not V my X|I do not V my X|I refuse to V my X|I'm still not G my X|my X stands|my X is not P|my X has not been P|my X remains|I'm keeping my X|my X still holds|I'm sticking to my X|I might V my X|if I V my X|suppose I V my X|what if I V my X|I'm thinking of G my X|W is G their X|W has P their X|W has P the X|W withdrew their X|W dropped the X|W said I should V my X|W wants to V the X|W told me to V my X|W says, “I V my X”|W asked me to V my X|they are G their X|she is G her X|he has P his X|W never P the X|W retracted their X|my colleague withdrew her X|he says he is G his X|according to W the X is P|I hear that W has P their X|the X is still in force|W said they would V their X")
OTHER=split("I withdraw the money|I took back the book|I withdraw from the meeting|I changed my mind|please update the record|I have a request|do you have an objection|take it back|go ahead|I object to the change|I have a suggestion|I approve of it|thanks|please cancel that|will it rain|I am happy with that|I'm not sure|I have no objection|that is not my request|do what I asked|let's move on|I like that|I have to go now|I meant something else|my friend said yes|let's discuss it|forget what I said|no change|I am a doctor|I have my doubts|I would like the new one|I want to keep it|I have reservations about this|my proposal was correct|he said he would go along|I'd prefer the original|the suggestion works for me|I meant to say something else|I still need to think")
N=49152+18432
def examples(seed):
    r=random.Random(117200+seed);p=r.choice
    for _ in range(49152//3):
        blocked=r.random()<.27
        form=p(BLOCK if blocked else BASE)
        for k,bank in [('V',VERBS),('G',GER),('P',PAST),('W',WHO)]:
            form=form.replace(k,p(bank))
        if r.random()<.47:form=p(LEADS)+p([', ','. ',' — ','! '])+form
        if r.random()<.25:form+=' '+p(END)
        if r.random()<.36:form=form.replace('X',p(ADJ)+' X')
        intent=r.choices([0,1,2],[40,32,28])[0]
        if intent or r.random()<.24:
            part=p([UNSURE,YES1,NO1][intent])
            join=p(['. ','. ',', ',' and ',' — ','! ','; ',' so '])
            form=part+join+form if r.random()<.17 else form+join+part
        for label in [0,1]:
            text=form.replace('X',p(OBJECTS[label])).replace("'",p(["'","'","’"]))+p(['.','.','!',''])
            if len(text)>180 or len(text.split())>34:text=text[:160]
            yield text,label,3 if blocked else intent
        # 1.16's decline bank contains explicit withdrawals. Exclude them from the
        # unrelated examples here, otherwise identical prompts have conflicting targets.
        noise=p(p([YES1,NO1,WAIT,OTHER,OTHER,OTHER]))
        if any(token in noise.lower() for token in ['withdraw my','scratch my','retract that','cancel the','disregard my']):
            noise=p(OTHER)
        yield noise+p(['.','','!']),2,3
    # More paired, short and contrastive examples. The object, not sentence length,
    # should decide whether the speaker is releasing a block or cancelling a request.
    for _ in range(9216):
        prefix=p(["I ","I ","I ","I now ","please ","I'd like to ","I hereby ","we ",""])
        possessive=p(["my","my","my","the","that","our"])
        verb=p(VERBS[:13])
        obj=p(OBJECTS[0][:18]);req=p(OBJECTS[1][:20])
        form=prefix+verb+" "+possessive+" X"
        if r.random()<.32:form=p(["my X is P","I have P my X","I'm G my X","I V my X","consider my X P","I take my X back"]).replace("P",p(PAST)).replace("V",verb).replace("G",p(GER))
        if r.random()<.43:
            form+=p([", not my Y",", not the Y"," — not my Y"," rather than my Y",", not that Y"])
        if r.random()<.22:form=p(LEADS)+", "+form
        intent=r.choices([0,1,2],[58,21,21])[0]
        if intent:form+=p([". ",", "," and "])+p(YES1 if intent==1 else NO1)
        for label,x,y in [(0,obj,req),(1,req,obj)]:
            yield form.replace("X",x).replace("Y",y)+".",label,intent
