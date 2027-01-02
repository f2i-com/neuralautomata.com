"""Short synthetic questions with training-only span annotations. No evaluation prompts imported."""
import random,re
from .tokens import FIELDS,PERSON
from .planner import EDGES
from .examples import NAMES
# Single * marks the word expressing the requested value. Braces hold the nested subject.
FRAMES={
 'city':[
 'Where does {} *live','Which *city is {} in','Where is {} *living','What *city does {} call home',
 'Give me the *city where {} lives','What is the home *city of {}','Where does {} *reside',
 'Which *town is {} based in','Where is {} *based','Where is the *home of {}','What is {}’s *city',
 'Which *city does {} live in','Where does {} currently *live','Where is {} *staying',
 'In which *city does {} live','What is the place {} calls *home','Where does {} *live now',
 'Where is {}’s *residence','Where has {} *settled','What *city is home to {}','What *location is listed for {}'],
 'job':[
 'What is {}’s *job','What is the *job of {}','What does {} do for a *living','What *job does {} have',
 'What does {} *work as','What is the *occupation of {}','How does {} earn a *living',
 'What *profession is {} in','What kind of *work does {} do','What does {} *do',
 'What is {}’s *career','What does {} do for *work','What does {} do *professionally',
 'What is {} *employed as','What is the *trade of {}','Which *role does {} hold',
 'Give me the *occupation for {}','What *line of work is {} in','Which *job belongs to {}'],
 'colour':[
 'What *colour does {} like','Which *color does {} prefer','What is {}’s favourite *colour',
 'What *hue would {} choose','What is the favorite *color of {}','What *shade does {} like best',
 'What *color is {} fond of','Give me the preferred *colour of {}','What is {}’s *colour',
 'Which *colour is preferred by {}','What is the *color that {} likes','Which *colour does {} prefer',
 'Which *color does {} like','Which *colour is {}’s favourite','Which *color would {} pick'],
 'trusts':[
 'Who does {} *trust','Whom does {} *trust','Who is *trusted by {}','Who has {}’s *trust',
 'Who does {} have *faith in','Who can {} *trust','Who does {} *rely on','Who is the person {} *trusts',
 'Who gets the *trust of {}','In whom does {} put their *trust','Who does {} *believe in',
 'Who does {} put *confidence in','Who is someone {} *trusts','Who does {} *count on'],
 'follows':[
 'Who does {} *follow','Whom does {} *follow','Who is *followed by {}','Who does {} *track',
 'Who is the person {} *follows','Whose lead does {} *follow','Who does {} *follow now',
 'Who is {} *following','Who does {} keep *following','Who has {} as a *follower',
 'Who does {} *trail','Who is someone {} *follows','Who is {} a *follower of'],
 'helps':[
 'Who does {} *help','Whom does {} *help','Who is *helped by {}','Who gets *help from {}',
 'Who receives *assistance from {}','Who does {} *assist','Who is *assisted by {}',
 'Who does {} lend a *hand to','Who is the person {} *helps','Who does {} *support',
 'Who is {} *helping','Who does {} *aid','Who is given *help by {}','Who is someone {} *helps']
}
SIMPLE={'trusts':'Who does {} *trust','helps':'Who does {} *help','follows':'Who does {} *follow',
        'colour':'What *colour does {} like','job':'What is {}’s *job','city':'Where does {} *live'}
PREFIX=['','','','Hey, ','Please tell me, ','So, ','Can you tell me ','I was wondering, ',
        'Do you know ','Please, ','Remind me, ','Quick question, ','Could you tell me ']
TRAIL=['?','?','?','.','',' please?',' again?',' right now?',' these days?',' exactly?']
LINK={'trusts':['trusts','relies on','has faith in','counts on','puts trust in'],
      'helps':['helps','assists','supports','aids','gives help to'],
      'follows':['follows','trails','tracks','is following']}
NONSENSE=['What about {}','Who is {}','Is {} okay','Why does {} smile','How old is {}','Where did {} go',
          'What did {} eat','Who met {}','What is {}’s name','Where is {} going','What does {} like',
          'What do you know about {}','How is {} today','What does {} own','Tell me about {}']
def tagged(r,fields,name,simple):
    subj=name
    for f in fields[:-1]:
        begin='the person ' if simple else r.choice(['the person ','the person ','the one ','the person whom ',
            'the friend ','the individual ','the person that ','whoever ','someone '])
        verb=f if simple or r.random()<.75 else r.choice(LINK[f])
        subj=begin+subj+' @'+verb
    fmt=(SIMPLE[fields[-1]] if simple else r.choice(FRAMES[fields[-1]])) if fields else r.choice(NONSENSE)
    return r.choice(PREFIX[:6] if simple else PREFIX)+fmt.format(subj)+('?' if simple else r.choice(TRAIL))

def examples(seed,n,*,simple=False):
    r=random.Random(seed)
    for i in range(n):
        name=r.choice(NAMES)
        fields=[r.choice(EDGES) for _ in range(r.randrange(3))]+[r.choice(FIELDS)]
        if r.random()<.1:fields=[]
        text=tagged(r,fields,name,simple or r.random()<.24)
        labels=[]
        j=0
        for mark,w in re.findall(r"([*@]?)([^\W_]+|[^\w\s])",text):
            if mark=='@':
                labels.append(1+EDGES.index(fields[j]))
                j+=1
            elif mark=='*':labels.append(4+FIELDS.index(fields[-1]))
            else:labels.append(0)
        assert sum(k>0 for k in labels)==len(fields)
        yield text.replace('*','').replace('@',''),{name:r.choice(PERSON)},fields,labels
