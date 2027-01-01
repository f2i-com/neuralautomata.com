"""Portable inference on a typed sentence. No access to the memory or to earlier answers."""
import json
import numpy as np
from .grammar import ROOT,L,VOC,ID

class Pointer:
    def __init__(self,seed=1):
        model=json.loads((ROOT/f'runs/pointer-{seed}.json').read_text())
        assert model['vocab']==VOC
        self.seed=seed
        self.w={k:np.asarray(x) for k,x in model['weights'].items()}

    def scan(self,x,backward):
        suffix='_reverse' if backward else ''
        def get(k):return self.w['gru.'+k+'_l0'+suffix]
        a=x@get('weight_ih').T+get('bias_ih')
        w,b=get('weight_hh'),get('bias_hh')
        h=np.zeros(40);states=np.empty((L,40))
        for i in (range(L-1,-1,-1) if backward else range(L)):
            recurrent=w@h+b
            gates=1/(1+np.exp(-a[i,:80]-recurrent[:80]))
            n=np.tanh(a[i,80:]+gates[:40]*recurrent[80:])
            h=n+gates[40:]*(h-n)
            states[i]=h
        return states

    def predict(self,types,positions,mode='learned'):
        names=[i for i,v in enumerate(types) if v=='n']
        if mode=='nearest':
            # A positional control. Select the last name to the left and first
            # one to the right with no learned role, passivity or negation cues.
            return [((max([j for j in names if j<i],default=names[0]),1.),
                     (min([j for j in names if j>i],default=L),1.)) for i in positions]
        w=self.w
        x=w['embedding.weight'][[ID[t] for t in types]+[0]*(L-len(types))]
        h=np.concatenate([self.scan(x,False),self.scan(x,True)],1)
        def layer(k):return h@w[k+'.weight'].T+w[k+'.bias']
        q=layer('q').reshape(L,2,32)
        k=layer('k').reshape(L,2,32)
        skip=layer('skip')
        result=[]
        for i in positions:
            pair=[]
            for head in (0,1):
                scores=[]
                for j in names:
                    d=min(32,max(0,j-i+16))
                    scores.append(q[i,head]@(k[j,head]+w['rkey'][head,d])/np.sqrt(32)+w['rel'][head,d])
                scores.append(skip[i,head])
                p=np.exp(scores-np.max(scores));p/=p.sum()
                ix=p.argmax()
                pair.append(((names+[L])[ix],float(p[ix])))
            result.append(pair)
        return result
