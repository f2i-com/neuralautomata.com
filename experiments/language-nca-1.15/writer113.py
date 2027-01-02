"""Compare a new turn with earlier pending and saved claims. Decode has no storage side effects."""
import base64,json,re
from collections import Counter
import torch
from lnca.io import ROOT
from lnca.tokens import FIELDS,PERSON,VALUES,GROUPS,SOURCE
from train111 import ground,LOCAL,WIDE,FAR,POS
from train113 import load
from language113 import LABELS
from writer112 import message,register,WHY
from writer111 import shift
from writer110 import description,resolve as ordinary
from routing.model import Conversation
from history17 import ordinal

LIMITS=dict(check=.62,edit=.62,clear=.90,token=.45)
REASON=dict(check='Check this saved record. A reply alone leaves the record intact.',
    edit='Review the old and new values before approving this correction.',
    unsure='Confirm the replacement before reviewing it.',
    pending='A later message raises doubt about this draft.',
    ambiguous='Several earlier facts could change. Include the person, field and replacement.',
    stale='A later record exists. Use a current date for corrections.',
    absent='No matching record for this speaker. Restate a complete fact if this is new information.',
    ignored='No supported change to the earlier facts.',
    repeated='Give only one change per address in a draft.')
EDIT=r'\b(?:correct(?:ion)?|instead of|rather than|replace|scratch|swap|should read|should be|i meant|change from|i said|wrong about)\b'
BOTH=r"\bboth(?: of (?:those|these|the))? (?:facts|statements|claims|updates|points)\b"
SAVED=r"\b(?:saved|previous|stored|recorded|xdb|earlier|on file)\b"
NEGATED=r'\b(?:not|rather than|instead of|no longer|never|isn.t|wasn.t)\s+(?:(?:a|an|in|actually)\s+)?$'
UNSAFE=r'[“”"]|\bretract\b'

def timeline(events,source,year):
    current={};future=set()
    for e in sorted(events,key=lambda x:(ordinal(x['year']),x['seq'])):
        op=e['action']
        if op[1]!=source:continue
        key=tuple(op[2:4])
        if ordinal(e['year'])>ordinal(year):future.add(key);continue
        if op[0]=='RETRACT':current.pop(key,None)
        else:current[key]={k:e[k] for k in ('seq','action','year')}
    return list(current.values()),future

def facts(items,base):
    batch=[];unique={}
    for turns,reg,source,year,events in items:
        if source not in SOURCE or not 1<=len(turns)<=12:raise ValueError(WHY['bounds'])
        ordinal(year)
        for text in turns:unique[text,register(reg)]=(text,reg)
    classified=dict(zip(unique,base.classify(list(unique.values()))))
    needed={}
    for turns,reg,s,y,events in items:
        active,future=timeline(events,s,y)
        routes=[dict(classified[t,register(reg)]) for t in turns]
        for route,t in zip(routes,turns):
            if route['kind']=='FACT':needed[t,register(reg),s,y]=(t,reg,s,y)
        batch.append((routes,active,future))
    return batch,dict(zip(needed,base.initial.details(list(needed.values())))) if needed else {}

class Writer113:
    def __init__(self,seed=11,initial=None):
        self.base=Conversation(initial=initial)
        self.features=self.base.features
        self.net=load(seed)

    def decode(self,turns,reg,source='S0',year=None,events=()):
        return self.details([(turns,reg,source,year,events)])[0]

    @torch.inference_mode()
    def predict(self,tasks):
        for start in range(0,len(tasks),128):
            batch=tasks[start:start+128]
            records=[];fields=[];marks=[]
            for row,j in batch:
                records.append((row['text'],row['mapping']))
                marks.append(row['marks'][j])
                fields.append(FIELDS.index(row['ops'][j][3]))
            x=self.features.matrix(self.features.extract(records))[:,:,:448]
            m=torch.zeros(x.shape[:2],dtype=torch.long)
            for i,ids in enumerate(marks):m[i,:len(ids)]=torch.tensor(ids)
            z,t=self.net(x,m,torch.tensor(fields))
            for (row,j),p,tags in zip(batch,z.double().softmax(1).tolist(),t.double().sigmoid().tolist()):
                raw=LABELS[p.index(max(p))]
                scores=dict(zip([v.lower() for v in LABELS],p))
                indices=[k for k,(u,v) in enumerate(tags[:len(row['matches'])]) if u>=LIMITS['token']]
                ref=[k for k,(u,v) in enumerate(tags[:len(row['matches'])]) if v>=LIMITS['token']]
                row['pred'].append((raw,scores,indices,ref))

    def details(self,items):
        contexts,initial=facts(items,self.base)
        tasks=[];outputs=[]
        for (turns,reg,s,y,events),(routes,active,future) in zip(items,contexts):
            turns=list(turns)
            d=dict(text='\n'.join(turns),turns=turns,year=y,source=s,claims=[],routes=routes,reason='')
            outputs.append(d)
            lookup={k.casefold():v for k,v in reg.items()};lookup.update({v.casefold():v for v in VALUES})
            start=0
            for k,(text,route) in enumerate(zip(turns,routes)):
                offset=start;start+=len(text)+1
                matches=message(text)
                if not d['reason'] and hasattr(self,'intercept') and self.intercept(d,k,offset,reg,matches,lookup,active,future):continue
                if route['kind']=='QUESTION' or re.search(UNSAFE,text,re.I) or d['reason']:continue
                earlier=d['claims']
                pending=[c for c in earlier if c['mode']!='check']
                taken={tuple(c['candidate'][2:4]) for c in pending}
                saved=[e for e in active if tuple(e['action'][2:4]) not in taken]
                # A bare pair reference with exactly two pending claims defaults to this draft.
                if len(pending)==2 and re.search(BOTH,text,re.I) and not re.search(SAVED,text,re.I) and not any(
                    m[0].casefold() in lookup for m in matches):saved=[]
                ops=[c['candidate'] for c in pending]+[e['action'] for e in saved]
                keys,marks=ground([m[0] for m in matches],ops,reg)
                row=dict(text=text,offset=offset,turn=k,reg=reg,route=route,ops=ops,matches=matches,marks=marks,
                         mapping={w:v for _,w,v in keys if v},ids=[lookup.get(m[0].casefold()) for m in matches],
                         pending=pending,saved=saved,future=future,active=active,out=d,pred=[],
                         prior=initial.get((text,register(reg),s,y)))
                if len(turns)==1 and ops:tasks.extend((row,i) for i in range(len(ops)))
                else:
                    self.predict([(row,i) for i in range(len(ops))])
                    integrate(row)
        self.predict(tasks)
        for row,j in tasks:
            if j==0:integrate(row)
        for d in outputs:
            if d['reason']:d['claims']=[]
            if not d['claims'] and not d['reason']:d['reason']=d['routes'][-1]['reason'] or WHY['empty']
            for j,c in enumerate(d['claims']):c['index']=j
        return outputs

def integrate(row):
    d=row['out'];reg=row['reg'];r=row['route'];cs=d['claims']
    if d['reason']:return
    ids=row['ids'];matches=row['matches'];k=row['turn'];start=row['offset'];text=row['text']
    names={v:n for n,v in reg.items()}
    pending=row['pending'];prior=row['prior'];active=row['active']
    flags=Counter(e['action'][4] for e in active)
    def bounds(i):return shift(list(matches[i].span()),start)
    choices=[];checks=[];unclear=False
    for j,((raw,scores,targets,refs),op) in enumerate(zip(row['pred'],row['ops'])):
        _,source,p,f,old=op
        if p not in names or old in PERSON and old not in names:continue
        reference=[bounds(refs[0])[0],bounds(refs[-1])[1]] if refs else None
        related=scores['check']>=LIMITS['check']
        changes=scores['update']+scores['tentative']>=LIMITS['edit']
        if not (related or changes):continue
        if j<len(pending):
            c=pending[j]
            if related and c['status']!='HOLD':
                c.update(status='ASK',raw=raw,scores=scores,question='Can you confirm that '+description(op,reg)+'?',
                         reason=REASON['pending'],reference=reference,later=k)
                r['kind']='FOLLOWUP'
            continue
        prev=row['saved'][j-len(pending)]
        base=dict(turn=k,previous=prev,initial='REVIEW',raw=raw,scores=scores,reference=reference,
                  cue=None,claim=[start,start+len(text)],later=-1,priorText=description(op,reg),subject=names[p])
        if related:
            checks.append(dict(base,mode='check',status='ASK',candidate=op,spans=None,reason=REASON['check'],
                        question='Is it still correct that '+description(op,reg)+'?'))
            continue
        # A correction must copy its proposed value from the message, never from a model vocabulary.
        values={ids[i]:i for i in targets if ids[i] in GROUPS[f] and ids[i] not in (p,old)}
        if len(values)!=1:continue
        value,i=next(iter(values.items()))
        if re.search(NEGATED,text[:matches[i].start()],re.I):continue
        if p not in ids:
            if old not in ids:continue
            if flags[old]!=1:unclear=True;continue
        if any(v is not None and v not in (p,old,value) for v in ids):continue
        if (p,f) in row['future']:unclear=True;continue
        op=['WRITE',source,p,f,value]
        sure=scores['update']>=LIMITS['clear']
        spans=dict(person=bounds(ids.index(p)) if p in ids else None,value=bounds(i))
        choices.append(dict(base,mode='correction',status='REVIEW' if sure else 'ASK',candidate=op,spans=spans,
            reason=REASON['edit' if sure else 'unsure'],
            question=None if sure else 'Can you confirm that '+description(op,reg)+'?'))
    if unclear or len(choices)>1:
        d['reason']=REASON['ambiguous'];r.update(kind='CORRECTION',reason=d['reason']);return
    if choices:
        c=choices[0];address=c['candidate'][2:4]
        cs[:]=[v for v in cs if not (v['mode']=='check' and v['candidate'][2:4]==address)]
        cs.append(c);r['kind']='CORRECTION'
    elif checks:
        for c in checks:
            if not any(v['candidate'][2:4]==c['candidate'][2:4] for v in cs):cs.append(c)
        r['kind']='FOLLOWUP'
    elif r['kind']=='FACT' and prior is not None:
        before=prior['claims']
        a=before[0] if len(before)==1 else None
        op=a and a['candidate']
        if not op or op[0]!='WRITE':r['reason']=WHY['single']
        elif any(v['candidate'][2:4]==op[2:4] for v in cs):d['reason']=REASON['repeated']
        elif any(e['action'][2:4]==op[2:4] for e in active):r['reason']=REASON['ignored']
        elif tuple(op[2:4]) in row['future']:r['reason']=REASON['stale']
        elif re.search(EDIT,text,re.I):r['reason']=REASON['absent']
        else:
            cs.append(dict(mode='new',previous=None,turn=k,initial=a['status'],candidate=op,
              spans={t:shift(v,start) for t,v in a['spans'].items()},claim=shift(a['claim'],start),status=a['status'],
              question=a['question'],raw=a['raw'],scores=None,cue=None,reference=None,later=-1,reason=a['reason']))
    elif r['kind']=='FOLLOWUP' and not any(c['later']==k for c in cs):
        r.update(kind='CHAT',reason=REASON['ignored'])
    if len(cs)>6:d['reason']=WHY['size']

def resolve(report,replies=()):
    rows=ordinary(report,replies)
    for c,row in zip(report['claims'],rows):
        if c['mode']=='check':
            row.update(action=None,approved=False,spans=None,text=report['text'])
        elif c['mode']=='correction' and row['action']:
            prev=c['previous']
            if prev['action'][1:4]!=row['action'][1:4] or prev['action'][4]==row['action'][4]:
                raise ValueError('Correction no longer matches the previous event.')
            prefix=row['text']+'\nCorrects XDB #'+str(prev['seq'])+' · '
            row['text']=prefix+c['priorText']+'.'
            if row['spans']['person'] is None:
                row['spans']=dict(row['spans'],person=[len(prefix),len(prefix)+len(c['subject'])])
    return rows

def export():
    weights={k:base64.b64encode(t.numpy().astype('<f4').tobytes()).decode() for k,t in load().state_dict().items()}
    h=dict(weights=weights,limits=LIMITS,local=LOCAL,wide=WIDE,far=FAR,position=POS,labels=LABELS,
           why=REASON,fields=FIELDS,values=VALUES,unsafe=UNSAFE,edit=EDIT,negated=NEGATED,both=BOTH,saved=SAVED)
    return ('window.HEADS113='+json.dumps(h,separators=(',',':'))+';\n').encode()
if __name__=='__main__':(ROOT/'viewer/heads113.js').write_bytes(export())
