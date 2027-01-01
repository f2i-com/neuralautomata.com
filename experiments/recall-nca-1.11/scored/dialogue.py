"""Evidence-driven symmetric comparisons over the frozen Recall 1.10 reader."""
import copy, json
import numpy as np
from previous import dialogue as prior
from previous.dialogue import Reader, REL, VAL, old, claim, rejection
from previous.previous.dialogue import descriptors
from language import units, normalize

LIMIT=32
REASON={
 'waiting':'Neither name has a confirmed value yet. Waiting for evidence.',
 'conflict':'The reports disagree. Neither person was changed.',
 'agreed':'Both people already have the same value. No additional report is needed.',
 'ambiguous':'The comparison is unconfirmed or the evidence is incomplete. No report was added.',
 'cancelled':'The speaker withdrew the unresolved comparison.',
 'resolved':'One person has a clear value. The comparison supplies the missing report.',
 'capacity':'The list of unresolved comparisons is full. This comparison was skipped.',
 'uncertain':'The speaker did not confirm this claim.',
 'stale':'The quoted claim does not match this speaker’s current report.',
}
def contains(link,p,r):
    return r==link['targetField'] and normalize(p) in [normalize(n) for n in link['pairNames']]

def same(a,b):
    return (normalize(a['source'])==normalize(b['source']) and
            a['targetField']==b['targetField'] and
            {normalize(x) for x in a['pairNames']}=={normalize(x) for x in b['pairNames']})

class Session(prior.Session):
    def __init__(self,*args,symmetry='both',**kwargs):
        super().__init__(*args,**kwargs)
        if symmetry not in ('both','left','right','instant','no_records'):raise ValueError(symmetry)
        self.symmetry=symmetry
        self.pending_links=[]

    def copy(self):
        obj=super().copy()
        obj.pending_links=copy.deepcopy(self.pending_links)
        return obj

    def save(self,path):
        meta={k:getattr(self,k) for k in ('people','sources','ticks','phase','exchange','last','topic','context','pair','links',
                   'pending','recent_question','frames','gap','turn','group','policy','comparison','pending_links','symmetry')}
        meta.update(seed=self.net.seed,clamp=list(self.clamp))
        np.savez_compressed(path,bank=self.bank,meta=json.dumps(meta))

    @classmethod
    def load(cls,path,net=None):
        g=super().load(path,net)
        with np.load(path,allow_pickle=False) as f:meta=json.loads(str(f['meta']))
        for k in ('comparison','pending_links','symmetry'):
            if k in meta:setattr(g,k,meta[k])
        return g

    def reuse(self,old_name,new):
        super().reuse(old_name,new)
        self.pending_links[:]=[l for l in self.pending_links if not any(normalize(n) in (normalize(old_name),normalize(new)) for n in l['pairNames'])]

    def reuse_speaker(self,old_name,new):
        super().reuse_speaker(old_name,new)
        self.pending_links[:]=[l for l in self.pending_links if normalize(l['source']) not in (normalize(old_name),normalize(new))]

    def observe(self,link):
        """Two queries. No fact value is ever kept in the pending list."""
        names=link['pairNames']
        checks=[self.retrieve(p,link['targetField']) for p in names]
        ev=[dict(person=p,**e) for p,(_,_,rows) in zip(names,checks) for e in rows]
        states=[x[0] for x in checks]
        if 'ambiguous' in states:return 'ambiguous',None,ev,False
        if 'conflict' in states:return 'conflict',None,ev,True
        ready=[i for i,s in enumerate(states) if s=='resolved']
        if not ready:return 'waiting',None,ev,True
        if len(ready)==2:
            match=checks[0][1]==checks[1][1]
            return ('agreed' if match else 'conflict'),None,ev,False
        i=ready[0]
        if self.symmetry in ('left','right') and i!=int(self.symmetry=='right'):
            return 'ambiguous',None,ev,False
        return 'resolved',(names[i],names[1-i],checks[i][1],checks[i][2][0]['source']),ev,False

    def forget_undo(self,src):
        for q in self.pending_links:
            if normalize(q['source'])==normalize(src):q['undo']=False

    def skip(self,src,original,turn,reason):
        self.tick()
        self.pending=None
        self.clear_scope()
        return dict(rejection(src,original,REASON[reason]),turn=turn,original=original,split='Evidence check',
                    inherited='',fromTurn=None,scopeScore=None)

    def decide(self,link,original,turn,op='link'):
        src,field=link['source'],link['targetField']
        status,take,evidence,keep='ambiguous',None,[],False
        if op=='undo':
            if any(same(link,q) for q in self.pending_links):
                self.pending_links[:]=[q for q in self.pending_links if not same(link,q)]
                status='cancelled'
        elif op!='reject':
            if op=='link':
                self.forget_undo(src)
                self.pending_links[:]=[q for q in self.pending_links if not same(link,q)]
            status,take,evidence,keep=self.observe(link)
            if keep and self.symmetry!='instant':
                if len(self.pending_links)<LIMIT:
                    unchanged=op=='retry' and status==link.get('status')
                    link['status']=status
                    self.pending_links.append(link)
                    if unchanged:return None
                else:status='capacity'
        info={k:link[k] for k in ('pairNames','targetField','linkTurn')}
        info.update(anchor='',recipient='',destinationField=field,evidence=evidence,status=status,
                    split='Symmetric comparison',fromTurn=None,pointer=None,scopeScore=None,inherited='')
        if take:
            a,p,v,owner=take
            r=REL.index(field)
            info.update(anchor=a,recipient=p,inherited=owner+': '+claim(a,r,v))
            text=claim(p,r,v)
            line=dict(act='report',person=p,relation=field,value=v,source=src,error='',direction='',reason=REASON[status],
                      correction=False,inverse=False,text=src+': '+text,turn=turn,original=original,**info)
            line=self.put(line)
            if not line['error']:
                self.focus(line)
                self.frames=descriptors([line],text,self.people,self.sources,turn)
                self.group=[p];self.gap=0
            else:self.clear_scope()
            self.pending=None
            return line
        line=self.skip(src,original,turn,status)
        line.update(info)
        return line

    def settle(self,emitted,original,turn):
        # Only affected links are reconsidered. A successful resolution removes
        # one link before its newly written address can wake the next link.
        changes=[(l['person'],l['relation']) for l in emitted if l['act'] in ('report','withdraw') and not l['error']]
        resolved=[]
        for p,r in changes:
            for link in list(self.pending_links):
                if not contains(link,p,r):continue
                self.pending_links.remove(link)
                line=self.decide(link,original,turn,'retry')
                if line is None:continue
                resolved.append(line)
                if line['act']=='report' and not line['error']:
                    changes.append((line['person'],line['relation']))
        return resolved

    def withdraw(self,src,body,turn,original):
        l=self.parse(src+': '+body+'.')
        if not l['error'] and l['act']=='report':
            p=old.find(self.people,l['person'])
            s=old.find(self.sources,src)
            r=REL.index(l['relation'])
            v=self.value(l['value'],r)
            if min(p,s,v)>=0 and self.bank[0,p,r,s,v]>=.999:
                l.update(act='withdraw',value='',reason='The speaker withdrew a matching report.',
                         turn=turn,original=original,split='Quoted withdrawal',inherited='',pointer=None,scopeScore=None,fromTurn=None)
                l=self.put(l)
                self.focus(l)
                self.clear_scope()
                return l
        return self.skip(src,original,turn,'stale')

    def feed(self,text):
        lines=[]
        for original in filter(str.strip,text.splitlines()):
            src,parts=units(original,self.symmetry!='no_records')
            owner=src or 'Narrator'
            turn=self.turn
            if parts is None:parts=[('raw',original)]
            for kind,body in parts:
                self.turn=turn
                undo=next((q for q in reversed(self.pending_links) if normalize(q['source'])==normalize(owner) and q['undo']),None)
                if kind=='pair':
                    pair,field,op=body
                    link=dict(pairNames=pair,targetField=field,linkTurn=turn,source=owner,undo=True)
                    if op=='undo':
                        link=next((q for q in self.pending_links if same(q,link)),link)
                    emitted=[self.decide(link,original,turn,op)]
                elif kind=='undo' and undo:
                    emitted=[self.decide(undo,original,turn,'undo')]
                elif kind=='blocked':
                    emitted=[self.skip(owner,original,turn,'uncertain')]
                elif kind=='withdraw':
                    emitted=[self.withdraw(owner,body,turn,original)]
                else:
                    clause=body if kind=='raw' or not src else src+': '+body
                    emitted=super().feed(clause)
                for l in emitted:
                    l.update(turn=turn,original=original)
                    if kind=='record' and l['act']=='report' and l['split']!='Named comparison':l['split']='Reported evidence'
                    if l['act'] in ('report','withdraw') and not l['error']:self.forget_undo(l['source'])
                lines.extend(emitted)
                if self.pending_links:lines.extend(self.settle(emitted,original,turn))
            self.turn=turn+1
        return lines
