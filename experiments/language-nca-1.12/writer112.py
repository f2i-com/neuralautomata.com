"""Read ordinary turns in sequence. Only explicit final review may commit proposals."""
import base64, json, re
import torch
from lnca.tokens import SOURCE,PERSON,FIELDS,VALUES
from lnca.io import ROOT
from history17 import ordinal
from dialogue112 import ROUTE
from dialogue111 import LABEL
from writer110 import Writer110,description,resolve
from writer111 import shift,LIMITS,REASONS
from train18 import TOKEN
from train111 import ground,LOCAL,WIDE,FAR,POS
from train112 import load

WHY=dict(bounds='Use 1 to 12 turns, each up to 180 characters and 48 tokens.',
         single='No single supported statement found in this turn.',
         empty='No supported fact is pending. Add a clear statement first.',
         orphan='There are no earlier pending facts to qualify.',
         size='Review up to six facts at once.',
         repeated='Two proposals target the same address. Review them separately.')
# A literal question mark protects against writing a question as an assertion.
def message(text):
    matches=list(TOKEN.finditer(text))
    if not matches or '\n' in text or '\r' in text or len(text)>180 or len(matches)>48 or any(len(w[0])>40 for w in matches):
        raise ValueError(WHY['bounds'])
    return matches

def register(reg):return tuple(reg.items())

class Writer112:
    def __init__(self,seed=11,initial=None):
        self.initial=initial or Writer110()
        self.features=self.initial.features
        self.router=load('route',seed)
        self.binder=load('bind',seed)

    @torch.inference_mode()
    def _predict(self,items,route=False):
        answers=[]
        for start in range(0,len(items),128):
            chunk=items[start:start+128]
            tokens=[];positions=[];fields=[]
            for text,reg,ops,j in chunk:
                keys,marks=ground(TOKEN.findall(text),ops,reg)
                tokens.append((text,{word:s for _,word,s in keys if s}))
                positions.append([1]*len(keys) if route else marks[j])
                fields.append(0 if route else FIELDS.index(ops[j][3]))
            features=self.features.matrix(self.features.extract(tokens))[:,:,:448]
            m=torch.zeros(features.shape[:2],dtype=torch.long)
            for i,marks in enumerate(positions):m[i,:len(marks)]=torch.tensor(marks)
            z,b=(self.router if route else self.binder)(features,m,torch.tensor(fields))
            labels=ROUTE if route else LABEL
            for prob,tags in zip(z.double().softmax(-1),b.double().sigmoid()):
                raw=labels[int(prob.argmax())]
                scores=dict(zip([s.lower() for s in labels],prob.tolist()))
                answers.append((raw,scores,None if route else tags.tolist()))
        return answers

    def classify(self,items):
        for text,_ in items:message(text)
        return [dict(kind='QUESTION' if '?' in text else raw,raw=raw,scores=scores,reason='')
                for (text,_),(raw,scores,_) in zip(items,self._predict([(s,r,[],0) for s,r in items],True))]

    def decode(self,turns,reg,source='S0',year=None):
        return self.details([(turns,reg,source,year)])[0]

    def details(self,items,forced=None):
        # Batch repeated inputs for evaluation. Unroll in chronological order per conversation.
        unique={};meta=[]
        for turns,reg,source,year in items:
            if not 1<=len(turns)<=12:raise ValueError(WHY['bounds'])
            if source not in SOURCE:raise ValueError('Unknown source.')
            ordinal(year)
            rk=register(reg)
            for text in turns:unique[text,rk]=(text,reg)
            meta.append(dict(text='\n'.join(turns),turns=list(turns),source=source,year=year,reason='',routes=[],claims=[]))
        routes=dict(zip(unique,self.classify(list(unique.values()))))
        needed={}
        for i,((turns,reg,s,y),d) in enumerate(zip(items,meta)):
            rk=register(reg)
            for k,text in enumerate(turns):
                route=dict(routes[text,rk])
                if forced is not None:route['kind']=forced[i][k]
                d['routes'].append(route)
                if route['kind']=='FACT':
                    needed[text,rk,s,y]=(text,reg,s,y)
        initial=dict(zip(needed,self.initial.details(list(needed.values())))) if needed else {}
        tasks=[]
        for (turns,reg,source,year),d in zip(items,meta):
            offset=0;cs=d['claims'];rk=register(reg)
            for k,(text,route) in enumerate(zip(turns,d['routes'])):
                start=offset;offset+=len(text)+1
                if route['kind']=='FACT':
                    old=initial[text,rk,source,year]['claims']
                    if len(old)!=1 or not old[0]['candidate'] or old[0]['candidate'][0]!='WRITE':
                        route['reason']=WHY['single'];continue
                    a=old[0];op=a['candidate']
                    if len(cs)>=6:d['reason']=WHY['size'];break
                    if any(c['candidate'][1:4]==op[1:4] for c in cs):d['reason']=WHY['repeated'];break
                    cs.append(dict(index=len(cs),turn=k,initial=a['status'],candidate=op,
                        spans={u:shift(v,start) for u,v in a['spans'].items()},claim=shift(a['claim'],start),
                        status=a['status'],question=a['question'],raw={'REVIEW':'CLEAR','ASK':'DOUBT','HOLD':'BLOCK'}[a['status']],
                        scores=None,cue=None,reference=None,later=-1,reason=a['reason']))
                elif route['kind']=='FOLLOWUP':
                    if not cs:route['reason']=WHY['orphan'];continue
                    ops=[c['candidate'] for c in cs]
                    for j,c in enumerate(cs):tasks.append((c,k,start,(text,reg,ops,j)))
            if d['reason']:d['claims']=[]
            if not d['claims'] and not d['reason']:d['reason']=WHY['empty']
        results=self._predict([t[3] for t in tasks])
        for (c,k,start,(text,reg,ops,j)),(raw,scores,tags) in zip(tasks,results):
            # Later messages cannot clear a prior hold or outstanding clarification.
            if c['status']=='HOLD':continue
            if raw=='BLOCK' or scores['block']>=LIMITS['block']:why='hold'
            elif raw=='AMBIGUOUS':why='ambiguous'
            elif scores['clear']>=LIMITS['clear']:why='clear'
            else:why='ask'
            if c['status']=='ASK' and why=='clear':continue
            status={'hold':'HOLD','clear':'REVIEW'}.get(why,'ASK')
            def span(col):
                hit=[a for a,t in zip(TOKEN.finditer(text),tags) if a[0].isalnum() and t[col]>=LIMITS['tag']]
                return [start+hit[0].start(),start+hit[-1].end()] if hit else None
            question='Can you confirm that '+description(c['candidate'],reg)+'?' if status=='ASK' else None
            c.update(status=status,question=question,raw=raw,reason=REASONS[why],scores=scores,cue=span(0),reference=span(1),later=k)
        return meta

def export():
    def weights(kind):
        return {k:base64.b64encode(t.numpy().astype('<f4').tobytes()).decode() for k,t in load(kind).state_dict().items()}
    h=dict(route=weights('route'),bind=weights('bind'),roles=ROUTE,reasons=WHY,labels=LABEL,
           limits=LIMITS,local=LOCAL,wide=WIDE,far=FAR,position=POS,fields=FIELDS,values=VALUES)
    return ('window.HEADS112='+json.dumps(h,separators=(',',':'))+';\n').encode()
if __name__=='__main__':(ROOT/'viewer/heads112.js').write_bytes(export())
