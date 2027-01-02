"""Read edit direction without value identities and link genuine follow-ups separately."""
import base64,json,math
import torch
from lnca.io import ROOT
from lnca.tokens import PERSON,GROUPS,FIELDS
from language114 import ROLE,EDIT
from train114 import load
from writer113 import Writer113,resolve,LIMITS
from train111 import ground

CUT=dict(direction=.85,change=.64,sure=.90,check=.58,follow=.36,confirm=.58)
KEEP='The requested value is already on file. No change needed.'
UNCLEAR='Please restate the correction with the person, field and new value.'
def pair(row,j):
    if j<len(row['pending']):return None
    _,_,p,f,old=row['ops'][j]
    vals=[i for i,v in enumerate(row['ids']) if v]
    if len(vals)!=2 or p in row['ids'] or old not in row['ids']:return None
    if any(row['ids'][i] not in GROUPS[f] for i in vals):return None
    return vals if row['ids'][vals[0]]!=row['ids'][vals[1]] else None

def direction(row,j,pair,raw,scores,tags):
    op=row['ops'][j];old=op[4];ids=row['ids']
    names={v:k for k,v in row['reg'].items()}
    def display(v):return names.get(v,v)
    a,b=pair
    def margin(i):return tags[i][0]-tags[i][1]
    if margin(a)>margin(b):a,b=b,a
    confidence=1/(1+math.exp((margin(a)-margin(b))*.5))
    edit=scores['change']+scores['tentative']
    ambiguous=sum(e['action'][4] in (ids[a],ids[b]) for e in row['active'])!=1
    if raw=='NONE':state='unrelated'
    elif edit<CUT['change'] or confidence<CUT['direction'] or ambiguous:state='unclear'
    elif ids[b]==old:state='keep'
    elif scores['change']>=CUT['sure']:state='change'
    else:state='confirm'
    route=row['route']
    route['direction']={'from':display(ids[a]),'to':display(ids[b]),'saved':display(old),'decision':state,'score':confidence}
    if state in ('keep','unclear'):
        route.update(kind='CHAT',reason=KEEP if state=='keep' else UNCLEAR)
    if state in ('keep','unclear','unrelated'):
        return ('NONE',dict(check=0.,update=0.,tentative=0.),[],[])
    return (raw,dict(check=0.,update=scores['change'],tentative=scores['tentative'],
                     none=scores['none'],unclear=scores['unclear']),[b],[a])

class Writer114(Writer113):
    def __init__(self,seed=11,initial=None):
        super().__init__(11,initial)
        self.models={k:load(k,seed) for k in ('dir','link')}

    @torch.inference_mode()
    def predict(self,tasks):
        super().predict(tasks)
        if not tasks:return
        edits=[]
        for start in range(0,len(tasks),128):
            part=tasks[start:start+128]
            records=[(r['text'],r['mapping']) for r,j in part]
            x=self.features.matrix(self.features.extract(records))[:,:,:448]
            fields=torch.tensor([FIELDS.index(r['ops'][j][3]) for r,j in part])
            mask=torch.zeros(x.shape[:2],dtype=torch.long)
            for i,(r,j) in enumerate(part):
                m=r['marks'][j];mask[i,:len(m)]=torch.tensor(m)
            z,t=self.models['link'](x,mask,fields)
            for (r,j),p,h in zip(part,z.double().softmax(1).tolist(),t.double().sigmoid().tolist()):
                positions=pair(r,j)
                if positions:
                    edits.append((r,j,positions));continue
                raw,scores,targets,refs=r['pred'][j]
                route=r['route']
                pending=j<len(r['pending'])
                if not pending and scores['update']+scores['tentative']>=LIMITS['edit']:continue
                s=dict(zip([v.lower() for v in ROLE],p))
                positive=s['check']+s['block']
                cutoff=CUT['follow'] if pending and route['raw']=='FOLLOWUP' else CUT['check']
                if positive>=cutoff:
                    refs=[i for i,u in enumerate(h[:len(r['matches'])]) if u[1]>=LIMITS['token']]
                    # Pass an accepted check through the inherited score threshold.
                    r['pred'][j]=('CHECK',dict(check=1.,update=0.,tentative=0.,link=positive),[],refs)
                else:
                    if pending and s['confirm']>=CUT['confirm'] and route['raw']=='FOLLOWUP':
                        route['affirmed']=True
                    r['pred'][j]=('NONE',dict(check=0.,update=0.,tentative=0.),[],[])
        for start in range(0,len(edits),128):
            part=edits[start:start+128];records=[];marks=[]
            for r,j,indices in part:
                words=[m[0] if i not in indices else 'Perth' for i,m in enumerate(r['matches'])]
                keys,m=ground(words,[['WRITE','S0','P0','city','Hobart']],{})
                records.append((' '.join(words),{w:v for _,w,v in keys if v}))
                marks.append(m[0])
            x=self.features.matrix(self.features.extract(records))[:,:,:448]
            mask=torch.zeros(x.shape[:2],dtype=torch.long)
            for i,m in enumerate(marks):mask[i,:len(m)]=torch.tensor(m)
            z,t=self.models['dir'](x,mask,torch.full((len(part),),FIELDS.index('city')))
            for (r,j,indices),p,h in zip(part,z.double().softmax(1).tolist(),t.double().tolist()):
                scores=dict(zip([v.lower() for v in EDIT],p))
                r['pred'][j]=direction(r,j,indices,EDIT[p.index(max(p))],scores,h)

    def details(self,items):
        results=super().details(items)
        for d in results:
            for r in d['routes']:
                if r.get('affirmed') and r['kind']=='CHAT' and not r.get('direction'):r.update(kind='FOLLOWUP',reason='')
            for c in d['claims']:
                s=c.get('scores')
                if s and 'link' in s:s['check']=s.pop('link')
        return results

def export():
    def pack(net):return {k:base64.b64encode(t.numpy().astype('<f4').tobytes()).decode() for k,t in net.state_dict().items()}
    h=dict(link=pack(load('link')),direction=pack(load('dir')),roles=ROLE,edits=EDIT,cut=CUT,keep=KEEP,unclear=UNCLEAR)
    return ('window.HEADS114='+json.dumps(h,separators=(',',':'))+';\n').encode()
if __name__=='__main__':(ROOT/'viewer/heads114.js').write_bytes(export())
