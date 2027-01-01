"""One sentence per turn. Surface text, synthetic examples and name-blind encoding."""
import re
import unicodedata
import random

REL=['likes','lives','works','trusts','helps','follows']
VAL=[['red','blue','green','gold'],['Sydney','Perth','Hobart','Darwin'],['baker','nurse','pilot','teacher']]
ACT=['report','withdraw','aside','ask']
WORDS=[
 ['P likes V','P really likes V','P prefers V','P loves V','P likes V best','P has a favourite colour V',
  'the favourite colour of P is V','the favorite color of P is V','P’s favourite colour is V','P’s favorite color is V','P enjoys V','V is P’s favourite colour'],
 ['P lives in V','P is living in V','P lives over in V','P is based in V','P moved to V','P now lives in V','P resides in V','P calls V home','P’s home is in V'],
 ['P works as a V','P works as an V','P is a V','P became a V','P is employed as a V','P’s job is V','P works as a V now','P has a job as a V'],
 ['P trusts V','P really trusts V','P puts trust in V','P relies on V','P has faith in V','P depends on V'],
 ['P helps V','P often helps V','P supports V','P lends a hand to V','P assists V','P gives V a hand'],
 ['P follows V','P is following V','P follows V online','P keeps up with V','P is a follower of V']]
SELF=[['I like V','I prefer V','my favourite colour is V','my favorite color is V','I love V'],
      ['I live in V','I moved to V','I am based in V','I now live in V'],
      ['I work as a V','I am a V','my job is V'],
      ['I trust V','I rely on V','I have faith in V'],
      ['I help V','I often help V','I support V'],
      ['I follow V','I am following V']]
QUERY=[['what colour does P like','what color does P like','what is P’s favourite colour','what is P’s favorite color','which colour does P prefer','what colour does P like best','what does P like'],
       ['where does P live','where is P based','where is P living','which city does P live in','where did P move to','where is P’s home'],
       ['what does P do for work','what is P’s job','what does P do','what does P do for a living','what is P’s occupation','what job does P have'],
       ['who does P trust','whom does P trust','who does P rely on','who has P put trust in'],
       ['who does P help','whom does P help','who does P support','who is P helping'],
       ['who does P follow','whom does P follow','who is P following','who does P follow online']]
FIELD=[['P’s favourite colour','P’s favorite color','what colour P likes','the colour P likes'],
       ['where P lives','P’s location','P’s home','where P is based'],
       ['P’s job','what P does for work','P’s occupation'],
       ['who P trusts','whom P trusts'],['who P helps','whom P helps'],['who P follows','whom P follows']]
WRAP=['S: X']*6+['S says X','S said that X','according to S X','S reports that X','S told me X','S thinks X']
PREF=['','','','actually','correction','to clarify','just so you know','now','by the way','well','in fact']
ASIDE=['maybe X','I wonder if X','I heard a rumour that X','perhaps X','just kidding X','I am joking X','what if X','is it true that X','I am not sure if X','I guess X','X just kidding']
WITHDRAW=['S: I retract my claim about X','S: I take back what I said about X','S: forget what I said about X',
          'S: I withdraw my report about X','S: I retract that statement about X','S withdraws the claim about X',
          'S retracts the report about X','S: please disregard my comment about X']
ASK=['X','X','can you tell me X','do you know X','remind me X','please tell me X','hey X']
NAMES=[
 'Iven Tolvi Cato Elara Milo Tamsin Bex Koa Lumi Dara Remy Hiro Jovi Niko Vale Kira'.split(),
 'Fael Yori Mica Tosin Navi Esra Ravi Tali Azra Simu Nila Luce Ora Macie Raya Liam'.split(),
 'Zoë Émile Søren Aïcha Jean-Luc Łucja Renée Akira O’Neil Ada Xia Lía Óscar Niamh Will Bill'.split()]
SPEAKERS=['Sava Arlo Gina Joss Poli Xiaon Meri Hugo'.split(),'Karo Jed Vivi Ona Lenn Falk Aya Leo'.split(),
          'Noor Jin Ana Priya Elif José Fatima Yuri'.split()]
MAX=24
def normalize(name):
    return unicodedata.normalize('NFC',name.replace('’',"'")).lower()


def tokens(line):
    text=unicodedata.normalize('NFC',line).replace('’',"'")
    text=re.sub(r"\bI'm\b",'I am',text,flags=re.I)
    text=re.sub(r"\bwhat's\b",'what is',text,flags=re.I)
    text=re.sub(r"\bwhere's\b",'where is',text,flags=re.I)
    text=re.sub(r"'s\b"," 's",text,flags=re.I)
    return re.findall(r"'[sS]\b|[^\W\d_]+(?:[-'][^\W\d_]+)*|:|[0-9]+",text)


def vocabulary():
    vocab=set()
    for options in WORDS+SELF+QUERY+FIELD+VAL+[WRAP,PREF,ASIDE,WITHDRAW,ASK]:
        for phrase in options:
            vocab.update(normalize(w) for w in tokens(phrase) if w not in ('P','V','S','X'))
    return ['<pad>','<name>']+sorted(vocab)


VOC=vocabulary()
IDS={w:i for i,w in enumerate(VOC)}
def encode(line):
    return [IDS.get(normalize(w),1) for w in tokens(line)]


def draw(rng,split,index):
    names=NAMES[split]
    act=rng.choices(range(4),[5,3,3,4])[0]
    rel=rng.randrange(6)
    i=rng.choice([j for j in range(16) if split!=0 or j%6!=rel])
    p=names[i]
    speaker=rng.choice(SPEAKERS[split])
    v=rng.choice(VAL[rel] if rel<3 else names)
    if act==3:
        template=rng.choice(ASK).replace('X',rng.choice(QUERY[rel]))
        if rng.random()<.3:template='S: '+template
    elif act==1:
        template=rng.choice(WITHDRAW).replace('X',rng.choice(FIELD[rel]))
    else:
        self_ref=rng.random()<.23
        if self_ref:
            claim=rng.choice(SELF[rel])
            speaker=p
            outer='S: X'
        else:
            claim=rng.choice(WORDS[rel])
            outer=rng.choice(WRAP)
            if outer=='S thinks X':act=2
        if act==2 and outer!='S thinks X':claim=rng.choice(ASIDE).replace('X',claim)
        template=outer.replace('X',rng.choice(PREF)+' '+claim)
    fields={'S':speaker,'P':p,'V':v}
    pieces=tokens(template)
    roles=[{'S':1,'P':2,'V':3}.get(w,0) for w in pieces]
    text=' '.join(fields.get(w,w) for w in pieces).replace(" 's","'s").replace(' :',':')
    text+='?' if act==3 else '.'
    assert len(roles)==len(encode(text))<=MAX
    return text,roles,act,rel


def examples(seed,n,split):
    rng=random.Random(seed)
    for i in range(n):
        yield draw(rng,split,i)
