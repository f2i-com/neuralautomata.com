"""Small role network. Names are completely absent from this training alphabet."""
import json
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parent
DIRECTIONS=['first','second','outgoing','incoming']
# Grammatical number is intentionally retained. A bag alone cannot distinguish
# 'who follows A' from 'A follows who' or 'A helps B' from 'B is who A helps'.
VERBS=[
    ('trust','trusts','trusted','trusting','counts on|relies on|puts faith in|puts his trust in|places her trust in|has confidence in|confides in|depends on|has faith in','rely on|count on|have faith in|depend on|place trust in'),
    ('help','helps','helped','helping','aids|assists|helps out|lends a hand to|gives support to|supports|looks after','assist|help out|aid|lend a hand to|give a hand to|support|look after'),
    ('follow','follows','followed','following','subscribes to|is a follower of|tracks|keeps up with|is subscribed to','subscribe to|keep up with|track')]
EXTRA=[[['A has put their trust in B', 'A places confidence in B'],
  ['A has B trust', 'A earns the trust of B', 'A enjoys the trust of B', 'A is the one who has B trust'],
  ['who has A trust', 'who earns A trust', 'who has the trust of A', 'who can A count on'],
  ['whose trust does A have', 'who puts their trust in A']],
 [['A lends B a hand', 'A gives B a helping hand', 'A lends B a helping hand', 'A gives B a hand', 'A helps B out'],
  ['A gets help from B',
   'A receives support from B',
   'A gets a hand from B',
   'A is assisted by B',
   'A gets a helping hand from B'],
  ['who gets help from A',
   'who gets a helping hand from A',
   'who gets a hand from A',
   'who does A give a hand to',
   'who does A lend a hand to'],
  ['who helps A out', 'who gives A a hand', 'who lends A a helping hand', 'who does A get help from']],
 [['A has started following B', 'A is now following B'],
  ['A has a follower in B', 'A has B as a follower', 'A is being followed by B'],
  ['who is followed by A', 'who has A as a follower', 'who is A a follower of'],
  ['who is a follower of A', 'who is following A now']]]
# The English article 'a' must never be confused with the first slot.
# Only standalone capital A/B are slots in the generated text below.
def examples():
    for r,(root,verb,passive,cont,syn,bare) in enumerate(VERBS):
        classes=[[],[],[],[]]
        for v in [verb,'is '+cont,*syn.split('|')]:
            classes[0]+= ['A '+v+' B','A is the one who '+v+' B','A is the person that '+v+' B',
                           'it is A who '+v+' B',
                           'A '+v+' B these days','A now '+v+' B','A really '+v+' B']
            classes[1]+= ['the person who '+v+' A is B','A is the person whom B '+v,'A is who B '+v,'A is someone B '+v,
                          'it is A that B '+v,'A is the person B really '+v,
                          'A is the one that B still '+v,'A is whom B '+v]
            classes[0]+= ['the one A '+v+' is B','the person that A '+v+' is B','who A '+v+' is B']
            classes[2]+= ['who is the person A '+v,'who is it that A '+v,'A '+v+' who']
            classes[3]+= ['who '+v+' A','who is the one who '+v+' A','which person '+v+' A','who still '+v+' A']
        classes[0]+= ['A '+root+' B','A am '+cont+' B','A are '+cont+' B',
                      'the person '+passive+' by A is B']
        classes[1]+= ['A is '+passive+' by B','A gets '+passive+' by B','A is still '+passive+' by B',
                      'A is being '+passive+' by B','A is the person '+passive+' by B','A is regularly '+passive+' by B']
        for v in [root,*bare.split('|')]:
            classes[2]+=[wh+' '+aux+' A '+adv+v for aux in ['does','do'] for wh in ['who','whom'] for adv in ['','really ']]
            classes[2]+= ['which person does A '+v]
        classes[2]+= ['who is A '+cont,'who am A '+cont,'who is '+passive+' by A',
                      'who gets '+passive+' by A','who is being '+passive+' by A','who are A '+cont]
        classes[3]+= ['by whom is A '+passive,'who is A '+passive+' by','A is '+passive+' by whom',
                      'who has been '+cont+' A','who is currently '+cont+' A']
        for d,items in enumerate(classes):
            items.extend(EXTRA[r][d])
            # Relative-clause heads carry no information about argument order.
            variants=[item.replace('the person','the one') for item in items if 'the person' in item]
            variants+=[item.replace('the one','the person') for item in items if 'the one' in item]
            for item in dict.fromkeys(items+variants):
                assert ('B' not in item or item.index('A')<item.index('B')) and item.count('A')==1 and item.count('B')==int(d<2),item
                yield item,d,r

VOCAB=sorted(set(' '.join(x[0] for x in examples()).split())-{'A','B'})
INDEX={w:i for i,w in enumerate(VOCAB)}
N=len(VOCAB)

def features(tokens,query):
    """Word presence across all spans and separately before, between and after slots."""
    x=np.zeros(4*N+2,np.float32)
    x[4*N+int(query)]=1.
    n=1
    for word in tokens:
        if word in ('A','B'):n+=1
        elif word in INDEX:
            i=INDEX[word]
            x[i]=1
            x[n*N+i]=1
    return x

class RoleNet:
    def __init__(self,seed):
        data=json.loads((ROOT/f'runs/roles-{seed}.json').read_text())
        assert data['vocabulary']==VOCAB
        self.w=[np.array(w) for w in data['weights']]

    def predict(self,tokens,query):
        w,b,u,c=self.w
        y=u@np.maximum(0,w@features(tokens,query)+b)+c
        start=2*int(query)
        d=start+int(y[start:start+2].argmax())
        return DIRECTIONS[d],int(y[4:].argmax())+3
