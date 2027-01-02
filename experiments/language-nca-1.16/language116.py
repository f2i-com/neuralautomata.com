"""Balanced role and commitment training with neutralised values."""
import random,re
from language115 import REG,TOKEN,options,make_edit
from revision.generator import TOPICS
from routing.expand import generate
from lnca.tokens import PERSON,VALUES

OPEN=['hypothetical','suggestion','decided','other']
FOLLOW=['undecided','declined','decided','other']
WHO=options("my friend|a colleague|another person|the manager|the team|my neighbour|a teacher|the person on the phone|my brother|my sister|somebody else|someone|they|she|he|the customer|a visitor|one of my colleagues|the editor|our client|my assistant|my partner|a classmate|an adviser|the clerk|the director|people at work|the other speaker|a reader|my boss|Ada")
SAY=options("suggests|suggested|wants|proposed|proposes|recommends|recommended|wanted|would prefer|was talking about|would like|is asking for|is in favour of|argued for|recommended that we consider|is considering|was thinking of|advised|was in favor of|is suggesting|was pushing for|would support|is calling for")
TELL=options("suggested we|proposed that we|asked me to|urged me to|told me to|thinks we should|thinks I should|asked us to|recommended that I|said to|said we could|told us to|wants me to|advised me to|is asking me to|would like us to|said I ought to|insists we|requested that I|wrote to say we should|suggested I|suggested that I|wants us to|would rather we|said I should|says to|asked if we could|recommended we")
ACTION=options("change O to N|replace O with N|put N instead of O|switch from O to N|substitute N for O|use N rather than O|make it N, not O|list N instead of O|drop O and put N|go from O to N|swap O for N|enter N in place of O|update F from O to N|make N the new value instead of O|move from O to N|amend O to N|set F to N instead of O|trade O for N|remove O and use N|correct O to N|choose N over O|write N instead of O|record N, not O|use N for F rather than O|choose N|use N for F|change that to N|write down N")
GERUND=options("changing O to N|replacing O with N|putting N instead of O|swapping O for N|moving from O to N|changing F from O to N|switching from O to N|N instead of O|N, not O|N rather than O|N over O|N in place of O|a change from O to N|a switch to N from O|listing N rather than O|N as a replacement for O|making it N instead of O|N over O for F|N for F instead of O|N for F")
COND=options("if|suppose|imagine|just imagine|what if|let's say|let's pretend|assuming|in the event that|if one day|what would happen if|how about if|say|just suppose|consider what would happen if|imagine for a moment that|in a world where|if it turned out that|hypothetically, if|if at some point|pretend|supposing|if in the future|think about what happens if|as a thought experiment, suppose")
CHANGE=options("we changed O to N|I replaced O with N|N replaced O|it was N rather than O|it were N instead of O|Ada switched from O to N|Ada moved from O to N|Ada moved to N from O|Ada preferred N to O|Ada chose N instead of O|F went from O to N|F were N rather than O|we put N instead of O|N took the place of O|we made it N, not O|N were the answer and not O|that entry changed to N from O|we swapped O for N|it became N instead of O|we had N where O is now|we went with N over O|Ada lived in N now|Ada were a N|Ada liked N|Ada helped N|Ada trusted N|Ada followed N|F became N|Ada moved to N|we used N")
TAIL=options("we would need to make a change|I'd have to update the record|that would change things|would anything change|we might write N|it would be different|we would have to adjust it|would it matter|that might work|I might be happier|how would it read|they would have to correct that|what would the answer be|we would have to fix our notes|we'd have to change F|would that be allowed|we could edit it later|the record would look different")
SUGGEST=options("W SAY G|W TELL A|W TELL A|W SAY G|W said, “A”|W's proposal is to A|W thinks N should replace O|the suggestion from W was to A|the idea of G came from W|W has put forward the idea of G|I've been asked to A|I heard W ask us to A|I remember W asking us to A|the advice was to A|A, W suggested|A, according to W|G was W's suggestion|A was what W recommended|W suggested that F be N instead of O|one proposal was to A|W floated the idea of G|W thinks it should be N, not O|W thinks Ada should move from O to N|W asked for N rather than O|W thinks Ada should live in N|W thinks we should list N for Ada|W would go with N over O|W told me Ada should switch from O to N")
HYP=options("C X|C X|C X, T|C X, T|T if X|we could A if needed|I might A if things change|I would A if that happened|I am considering G|I'm just imagining G|in theory, we could A|for the sake of argument, A|picture this. X|one possibility would be G|G is a possibility|I wonder what it would be like to A|let's explore G|as an example, A|in a hypothetical situation, X|in a possible future X|for example, imagine G")
ACT=options("I have decided to|I've decided to|I want you to|please|go ahead and|I've made up my mind to|I'd like you to|my decision is to|I have chosen to|I want to|I am asking you to|I'm ready to|we've decided to|I need you to|I have settled on this,|the final decision is to|I confirm we should|I choose to|I agree we should|I've chosen to|we should now|I decided we should|you can now|my final answer is to|I now want to")
INTRO=options("actually|sorry|listen|regarding F|quick change|for F|about F|about Ada|a note on F|F|by the way|on that subject|the entry for F|speaking of F|just to be clear|one more thing|from my notes|something about F|on reflection|about that|for the record|just so you know|a quick note")
YES=options("go ahead|go ahead with it|please do that|please make that change|make the change|put that into effect|do it|let's do it|use the new one|switch to the new one|change it|make it so|let's go with the new value|I accept|I'll take that suggestion|I agree with them|I'll go with that|I've decided to do it|I want the change|replace it|I want to adopt it|we'll go with the proposed change|I am going to accept their recommendation|I choose the new option|update the record|apply the change|that is my decision too|I support it|I'm in favour of it|let's go with their suggestion|the suggestion is right|I'm taking that advice|record the new value|consider it decided|I accept the proposal|adopt it|use that instead|I do want to change it|I approve the change|let's make the switch|that is what I want|I have made up my mind in favour of it|please act on it|the new one is correct|I am agreeing to it|carry it out|I will accept it|we should make that change|I'm saying yes to it|I want to follow their advice|I'm choosing the alternative|I am on board|my answer is yes|let's take them up on it|that suggestion works for me|let's proceed|yes, that is what I want|go with the second one|I will go along with that|the new one gets my vote|I'm convinced, make the change")
NO=options("keep the original|keep it as it was|leave it as it was|don't make the change|I take it back|I withdraw that|I withdraw my request|leave the record alone|keep it the way it is|I've decided against it|I'm not going to do it|forget the change|don't do that|stick with the old value|stick with what we had|I won't take that advice|I don't agree with them|I reject the proposal|I decline|I'm turning that down|I'll pass|no change|I disagree|I won't go with that|I won't do it|cancel the change|cancel that|let's not do that|I'm keeping the old one|I don't want it|I don't want to change anything|don't change anything|we're not doing it|keep what you have|the old one was right|I retract that change|scratch my request|I prefer the original|I'm not accepting that|do not apply it|I want to leave it alone|leave everything unchanged|let's leave it alone|I'm sticking with the first one|I don't approve|I've ruled it out|disregard my last request|I'm saying no|no, thanks|I choose the first option|I would rather not|I decided not to go ahead|let's scrap it|I'm not convinced, leave it alone|I opted against the suggestion|I changed my mind, cancel that|forget that last instruction|back to the original|I don't think so|I refuse|I won't accept it|let it stand|leave things as they are|that's a no|I won't be going ahead|I have no intention of doing that")
WAIT=options("I haven't decided|I don't know yet|I haven't made up my mind|still thinking|let me think about that|maybe later|I am not sure|I might do it|that was only a suggestion|we could do it|I need more time|I'll decide later|I'm considering it|I'm on the fence|I need to think about it|I have my doubts|I can't decide|there is no decision yet|I haven't agreed to it|I might say yes|I'm just thinking out loud|I am still weighing it up|we would have to think about that|that would be interesting|that would be quite a change|I'm still unsure|the idea sounds interesting|it's hypothetical|it's only an idea|that's just a possibility|I don't know how I feel about it|it might work|there's no rush|hold off for now|let's wait and see|nothing is settled|what would happen then|they still want me to do it|that would be a surprise|I'm waiting for more information|I wonder if I should|no decision has been made|I'd have to check|that would take a lot of work|no commitment yet|I'll sleep on it|I'm undecided|I need to check with them|it depends|that could make sense|they are still recommending it|I have changed my mind|I could go either way|I'm not ready to decide")
LEAD=options("actually|on second thought|I changed my mind|I've changed my mind|after all|wait|hang on|on reflection|come to think of it|thinking about it|after some thought|instead|well|in the end|finally|having considered it|I thought about it|just a minute|sorry|okay|you know what|after thinking it over|as for me|as for that suggestion|I reconsidered|after reconsidering|my decision|however|but|on balance|I thought it over|all right|having slept on it|now|at first I wasn't sure but|I'm changing my answer|I've been thinking|that said")
TAILS=options("change|update|edit|switch|suggestion|proposal|revision|replacement|idea|plan|new entry|new version|request|recommendation|alternative|decision")
JOINERS=[', ','. ',' — ',': ','; ',' ']
YES2=options("please proceed with|I accept|I approve|I agree with|I am taking|I'm adopting|go ahead with|implement|let's go with|I am going with|I favour|I want|I choose|follow through with|let's proceed with|I am in favour of|I decided to adopt|I endorse|put through|carry out|I'm happy with|put into effect|I support|I say yes to")
NO2=options("cancel|undo|I reject|disregard|I don't want|I disagree with|don't proceed with|I won't accept|don't act on|I won't go ahead with|ignore|I have decided against|I'm not going with|drop|I decline|I take back|forget|scrap|do not carry out|let's abandon|I'm rejecting|I've ruled out|I oppose|I'm not in favour of|don't make|do not use|I am against")
WAIT2=options("I might accept|I'm considering|I'm thinking about|I am unsure about|I'm uncertain about|I'm undecided about|I haven't decided about|we could consider|I'm still debating|let me think about|I haven't decided on|I can't decide on|I'll think about|I'm not sure about|I'm looking into|I have yet to approve|I am still weighing up|I need more time to consider|it was just|I'm wondering about|I have no opinion on")

def reply(r,label):
    pick=r.choice
    if r.random()<.44:
        words=pick([WAIT2,NO2,YES2][label])+' '+pick(['the','this','that','their','your','the'])+' '+pick(TAILS)
    else:words=pick([WAIT,NO,YES][label])
    if r.random()<.58:words=pick(LEAD)+pick(JOINERS)+words
    if label in [1,2] and r.random()<.24:
        first=pick([WAIT,NO,YES][3-label])
        words=first+pick(['. Actually, ','. Wait, ',', but now ','. On second thought, ','. I changed my mind. '])+words
    if label==0 and r.random()<.33:
        words=pick(WHO)+' '+pick(['would like to','says to','told me to','wants to','would','asked me to','would prefer to'])+' '+pick(['make the change','leave it alone','go ahead','accept it','cancel it','keep the original'])
    return words

def stream(kind,seed):
    r=random.Random(116406+seed+(100 if kind=='reply' else 0));pick=r.choice
    noise=generate(seed+11604)
    while True:
        label=r.choices(range(4),[27,27,29,17])[0]
        if label==3:
            _,words,*_=next(noise)
            if len(words)>48:continue
            yield [['WRITE','S0','P0','city','Hobart']],words,[3],[[]],[[]]
            continue
        if kind=='reply':s=reply(r,label)
        else:
            act=pick(ACTION) if r.random()<.82 else make_edit(r)
            if label==0:s=pick(HYP)
            elif label==1:s=pick(SUGGEST)
            else:
                s=pick(['A','A','A','I was wrong. A','I have decided on G','F is now N, not O','Ada lives in N, not O','Ada likes N now','Ada moved from O to N','Ada moved to N','I meant N instead of O']) if r.random()<.5 else pick(ACT)+' A'
            for k,v in [('C',pick(COND)),('X',pick(CHANGE)),('T',pick(TAIL)),('G',pick(GERUND)),('A',act),
                        ('W',pick(WHO)),('SAY',pick(SAY)),('TELL',pick(TELL))]:
                s=re.sub(r'\b'+k+r'\b',v,s)
            if r.random()<.42:s=pick(INTRO)+pick(JOINERS)+s
            if r.random()<.2:s+=pick([', at work',' yesterday',' last week',' this morning',' for F',' on the record',' in the notes',' this time',' again'])
            s=re.sub(r'\bF\b',pick(TOPICS),s)
            if r.random()<.25:s=re.sub(r'\b([ON])\b',r.choice(['a ','an ','in '])+r'\1',s)
        words=TOKEN.findall(s.replace("'",r.choice(["'","'","’"]))+pick(['.','.','!','','.']))
        if not words or len(words)>48 or len(' '.join(words))>180:continue
        if kind=='open' and words.count('N')!=1:continue
        dst=[i for i,w in enumerate(words) if w=='N'];src=[i for i,w in enumerate(words) if w=='O']
        for i in src+dst:words[i]='Perth'
        yield [['WRITE','S0','P0','city','Hobart']],words,[label],[dst],[src]
