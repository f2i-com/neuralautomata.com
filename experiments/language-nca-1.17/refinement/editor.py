"""Recover indirect decisions about a saved value. The first study remains reproducible."""
import base64,json,re
from lnca.io import ROOT
from lnca.tokens import VALUES,PERSON
from writer112 import message
from writer113 import timeline,REASON
from writer116 import Writer116,reviewed116,has,WHY,FOLLOW,description,candidates
from .fit import load

POLICY=dict(
    pause=r"\b(?:wait and see|might|maybe|perhaps|wonder\w*|could|still (?:considering|thinking|weighing|unsure|deciding)|consider\w*|no decision|not (?:ready|certain|sure|decided|an instruction|a decision)|haven.t|have not|let me|yet to|hold off|more time|no answer|decide later|thinking (?:it|about)|think (?:it|about)|possibly|just (?:a|an|discussing)|only (?:a|an|discussing)|on the fence|unsure|undecided|if|suppos\w*|imagin\w*|would|hypothetic\w*)\b",
    veto=r"\b(?:don.t|do not|won.t|will not|not going to|never mind|leave|retain|keep|unchanged|original|declin\w*|undo|against|turn (?:it|them|that|her|him) down|stay|as it was|stick with|reverse that|scratch|retract|veto|pass on|decided not|forget|cancel\w*|not saying|not asking|withdraw\w*|reject\w*|skip (?:that|it)|disregard|back to|ignore|take (?:that|it) back|no changes?|not accept\w*|disagree\w*|unchanged)\b",
    apply=r"\b(?:yes|use|make|put|enter|go ahead|do it|do that|record|follow|accept|take|switch|adopt|write|list|log|choose|pick|agree|apply|save|proceed|go with|approve|doing it|go for|change|new|second|instead|on board|favor|favour|recommendation|carry|follow through|update|confirm|go along|take up|replace|implement)\b",
    # A model score alone cannot establish that a third party is speaking for the author.
    voice=r"\b(?:they|she|he|someone|somebody|my [\w]+|our [\w]+)\s+(?:still |just |has |now )?(?:said|says|wants?|thinks?|decided|asks?|told|will|would|agrees?)\b",
    toward=r"^\s*(?:to|into|with|for)\s+(?:(?:a|an|the|in)\s+)?$",
    away=r"^\s*(?:instead of|over|rather than|in place of|not|replaces|from)\s+(?:(?:a|an|the|in)\s+)?$",
    change=r"\b(?:chang\w*|mov\w*|replac\w*|switch\w*|swap\w*|trad\w*|from|correct\w*|updat\w*)\b",
    keep='The requested destination is already saved. No change is needed.',
    sure=.80)

def cue(k,t):return bool(re.search(POLICY[k],t,re.I))

class Editor116(Writer116):
    def __init__(self,seed=11,initial=None):
        super().__init__(seed,initial)
        self.response=load('reply',seed)

    def details(self,items):
        items=list(items)
        reports=super().details(items)
        for d,(turns,reg,source,year,events) in zip(reports,items,strict=True):
            if len(turns)<2:continue
            lookup={k.casefold():v for k,v in reg.items()}
            lookup.update({v.casefold():v for v in VALUES})
            def ids(ms):return [lookup.get(m[0].casefold()) for m in ms]
            text=turns[-1];ms=message(text);last=len(turns)-1
            if '?' in text:continue
            # Follow one explicit alternative only. Never introduce a second address.
            option=d['routes'][-2].get('option')
            if option is None and last==1:
                first=turns[0]
                if '?' in first:continue
                active,future=timeline(events,source,year)
                words=message(first);values=ids(words)
                choices=candidates(active,values)
                if len(choices)!=1:continue
                prev,pair=choices[0]
                _,_,p,f,old=prev['action']
                names={v:k for k,v in reg.items()}
                if p not in names or old in PERSON and old not in names or (p,f) in future:continue
                i,j=pair
                if values[j]==old:i,j=j,i
                def span(k):return list(words[k].span())
                option=dict(turn=0,mode='correction',previous=prev,initial='REVIEW',status='REVIEW',
                    candidate=['WRITE',source,p,f,values[j]],reference=span(i),cue=None,claim=[0,len(first)],
                    spans=dict(person=span(values.index(p)) if p in values else None,value=span(j)),
                    priorText=description(prev['action'],reg),subject=names[p],reason=REASON['edit'],question=None)
            if not option:continue
            op=option['candidate']
            # A saved value is not necessarily the requested source. Test explicit direction
            # before using the other mentioned value as the candidate on a later turn.
            a,b=option['reference'],option['spans']['value']
            if not (a and b):continue
            left,right=sorted([a,b])
            middle=d['text'][left[1]:right[0]].lower().strip(',. ')
            lead=d['text'][d['text'].rfind('\n',0,left[0])+1:left[0]]
            keep=(a==right and cue('toward',' '+middle+' ') and cue('change',lead)
                  or a==left and cue('away',' '+middle+' ')
                  or d['routes'][option['turn']].get('direction',{}).get('decision')=='keep')
            if keep and not any(ids(ms)):
                d['claims']=[c for c in d['claims'] if c['candidate'][2:4]!=op[2:4]]
                for i,c in enumerate(d['claims']):c['index']=i
                d['reason']='' if d['claims'] else POLICY['keep']
                tail=d['routes'][-1]
                tail.pop('option',None);tail.pop('discussion',None)
                tail.update(kind='CHAT',reason=POLICY['keep'])
                continue
            if any(ids(ms)):continue
            if any(c['mode']!='check' and c['candidate'][2:4]!=op[2:4] for c in d['claims']):continue
            scores,_=self.score(ms,ids(ms),[],self.response,FOLLOW)
            raw=max(scores,key=scores.get)
            if has('quote',text) or has('bare',text) or cue('voice',text):state='undecided'
            elif cue('veto',text):state='declined'
            elif cue('pause',text) or has('unknown',text):state='undecided'
            elif scores['decided']>=POLICY['sure'] and cue('apply',text):state='decided'
            elif raw=='declined':state='declined'
            else:state='undecided'
            current=d['routes'][-1]
            names={v:k for k,v in reg.items()}
            old=option['previous']['action'][4]
            current.update(kind='CORRECTION' if state=='decided' else 'CHAT',reason=WHY[state],option=option,
                discussion={'from':names.get(old,old),'to':names.get(op[4],op[4]),'state':state,'score':scores[raw],
                            'origin':option['turn'],'raw':raw})
            d['claims']=[c for c in d['claims'] if c['mode']=='check' and c['turn']<last and c['candidate'][2:4]!=op[2:4]]
            if state=='decided':
                d['claims'].append(dict(option,decision=True,later=last,scores=scores,raw=raw.upper()))
            for i,c in enumerate(d['claims']):c['index']=i
            d['reason']='' if d['claims'] else WHY[state]
        return reports

def export():
    w={k:base64.b64encode(t.numpy().astype('<f4').tobytes()).decode() for k,t in load('reply').state_dict().items()}
    return ('window.REPLY116='+json.dumps(dict(weights=w,policy=POLICY),separators=(',',':'))+';\n').encode()
if __name__=='__main__':(ROOT/'viewer/decision/weights.js').write_bytes(export())
