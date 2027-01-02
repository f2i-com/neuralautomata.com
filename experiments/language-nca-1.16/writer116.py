"""Bound one alternative to a current record. Re-evaluate commitment on each reply."""
import base64,json,re,math
from language116 import OPEN,FOLLOW
from train116 import load
from lnca.io import ROOT
from lnca.tokens import PERSON,GROUPS
from revision.writer import Writer115,candidates,unquote,description,ATTR,PROHIBIT,REASON,resolve
from review115 import reviewed

RULES=dict(
    hyp=r"\b(?:if|suppos(?:e|ing)|imagin\w*|assum(?:e|ing)|pretend|hypothetic\w*|scenario|possibility|thought experiment|for example|in theory|theoretically|considering|might|perhaps|let.s say|would happen|could be|were to|dream\w*|picture this|in principle)\b",
    report=ATTR+r"|\b(?:suggest\w*|propos\w*|recommend\w*|advi[cs]\w*|urge[ds]?|pushed for|asked (?:us|for)|told us|would prefer|idea|thinks|wants|wanted me to|voted for|according to|was asked|floated|said|says|insists? on|prefers|argued for|requests?)\b",
    third=r"\b(?:they|she|he|someone|somebody|my \w+|our \w+|the \w+)\s+(?:still |now |also |has |had )?(?:decided|wants?|said|says|thinks?|agrees?|asks?|suggest\w*|prefers?|would|will|told|accepted|recommends?)\b",
    refuse=PROHIBIT+r"|\b(?:reject\w*|declin\w*|withdraw\w*|disagree\w*|cancel\w*|scratch that|forget (?:it|that)|take (?:that|it) back|against (?:it|that|the|this)|unchanged|as (?:it|they) (?:is|was|are|were)|(?:leave|keep|stick with|retain|stay with|back to) (?:it|that|things|everything|what|the (?:old|current|original|first|existing)|this|our)|no change|no thanks|no longer|not going to|rather not|never mind|no need|veto\w*|won.t|don.t|do not|not to|not accept\w*)\b",
    hold=r"\b(?:undecided|uncertain|unsure|maybe|perhaps|might|could|possibly|would|still (?:thinking|considering|deciding|weighing)|not (?:yet|sure|certain|decided|ready)|haven.t|have not|no decision|hold (?:off|on)|wait|can.t decide|think (?:it|about)|thinking (?:about|it)|on the fence|only (?:a|an|talking|discussing|asking)|just (?:a|an|talking|asking|discussing)|let me think|up in the air)\b",
    direct=r"\b(?:i(?:.ve| have)? (?:decided|choose|want|confirm|accept|approve|agree|intend|instruct|chose|made up my mind)|my (?:final )?(?:decision|choice)|go ahead|make (?:that|the) change|please (?:change|replace|switch|update|use|do)|let.s (?:do|go|make|switch|change)|do it|apply (?:that|it|the)|proceed)\b",
    action=r"^\s*(?:please\s+)?(?:change|replace|switch|swap|update|choose|use|substitute|move|set|drop|put|list|record|make|enter|correct)\b",
    bare=r"^\s*(?:yes|yeah|yep|no|nope|okay|ok|fine|sure|right|thanks|thank you|i changed my mind)[.! ,]*$",
    quote=r'["“”«»‘]|(?:^|\s)'+"'",
    maintain=r"\b(?:keep|retain|leave|stick with|back to|stay with|unchanged|original|as it was)\b",
    withdraw=r"\b(?:withdraw\w*|scratch|retract|forget|cancel|disregard|stop|reverse that|undo|take (?:it|that) back|leave .* alone|no thanks|don.t|do not|never mind|keep|actually no|hold on|wait)\b",
    adopt=r"\b(?:use|choose|pick|switch to|go with|enter|make it|settled on|want|prefer|change it to|please set|record)\b",
    reporter=r"^\s*[\w]+\s+(?:has |had )?(?:said|suggest\w*|asked|wants|recommended|thinks|told|proposed|says|decided)\b",
    tentative=r"\b(?:if|suppos\w*|imagin\w*|assum\w*|pretend|hypothetic\w*|scenario|example|theory|were to|let.s say|considering|what if)\b",
    unknown=r"^\s*(?:no|wait|stop|hold on|wrong|actually no)\b",
    selfReport=r"\b(?:i (?:just |should have |ought to have |already |previously )?said|it says|the (?:form|record|page|entry) (?:says|asks))\b",
    positive=.87,role=.76)
WHY=dict(hypothetical='This is a possible change. The saved fact stays in place.',
         suggestion='A suggestion alone leaves the saved fact unchanged.',
         undecided='No clear decision yet. The saved fact stays in place.',
         declined='The change has been withdrawn. The saved fact stays in place.',
         decided='The speaker chose this change. Review the evidence before saving.',
         missing='No unique current record and alternative for this speaker. State the full change.')
def has(k,t):return bool(re.search(RULES[k],t,re.I))
def reviewed116(d,reg):
    # A later personal decision can refer to a proposal whose own wording is attributed.
    ordinary=[c for c in d['claims'] if not c.get('decision')]
    if len(ordinary)==len(d['claims']):return reviewed(d,reg)
    if ordinary:
        check=reviewed(dict(d,claims=ordinary),reg)
        if len(check['claims'])!=len(ordinary):return dict(d,reason=check['reason'],claims=[])
    return d

class Writer116(Writer115):
    def __init__(self,seed=11,initial=None):
        super().__init__(11,initial)
        self.opening=load('open',seed)
        self.reply=load('reply',seed)

    def intercept(self,d,turn,offset,reg,matches,lookup,active,future):
        text=d['turns'][turn];route=d['routes'][turn];cs=d['claims']
        ids=[lookup.get(m[0].casefold()) for m in matches]
        names={v:k for k,v in reg.items()}
        def show(v):return names.get(v,v)
        def fallback():return super(Writer116,self).intercept(d,turn,offset,reg,matches,lookup,active,future)
        def blocked():
            route.update(kind='CHAT',reason=WHY['missing'])
            return True
        def record(c,state,raw,scores):
            old=c['previous']['action'][4];op=c['candidate']
            same=lambda a:a['candidate'][2:4]==op[2:4]
            if any(same(a) and a['mode']!='check' and not a.get('decision') for a in cs):
                d['reason']=REASON['repeated'];return blocked()
            cs[:]=[a for a in cs if not (same(a) and (a.get('decision') or state=='decided'))]
            route.update(kind='CORRECTION' if state=='decided' else 'CHAT',reason=WHY[state],option=c,
                discussion={'from':show(old),'to':show(op[4]),'state':state,'score':scores[raw],
                            'origin':c['turn'],'raw':raw})
            if state=='decided':
                cs.append(dict(c,decision=True,later=turn if turn!=c['turn'] else -1,
                               scores=scores,raw=raw.upper()))
                if len(cs)>6:d['reason']=REASON['ambiguous']
            return True
        last=d['routes'][turn-1].get('option') if turn else None
        quoted=has('quote',unquote(text));question='?' in text
        if not last and turn and len(cs)==1 and cs[0]['turn']==turn-1 and cs[0]['mode']=='correction' and cs[0]['status']=='REVIEW':
            if reviewed(dict(d,turns=d['turns'][:turn],routes=d['routes'][:turn]),reg)['claims']:
                last=dict(cs[0])
                cs[0]['decision']=True
        if last and question:return fallback()
        seen={v for v in ids if v}
        if last:
            _,_,who,field,new=last['candidate']
            saved=last['previous']['action'][4]
            local=seen.issubset({saved,new,who})
        if last and local and (not seen or len(seen & {saved,new})<2 or has('withdraw',text)):
            scores,_=self.score(matches,ids,[],self.reply,FOLLOW)
            raw=max(scores,key=scores.get)
            if quoted or question or has('third',text) or has('bare',text) or has('hyp',text):
                state='undecided'
            elif has('refuse',text) or has('withdraw',text) or saved in seen and has('maintain',text):state='declined'
            elif has('hold',text) or has('unknown',text):state='undecided'
            elif seen:
                state='decided' if new in seen and saved not in seen and has('adopt',text) and not has('report',text) else 'undecided'
            elif scores['decided']>=RULES['positive']:state='decided'
            elif raw=='declined':state='declined'
            else:state='undecided'
            return record(last,state,raw,scores)
        hyp=has('hyp',re.sub(r'\bif you please\b','',text,flags=re.I))
        own=re.sub(RULES['selfReport'],'',text,flags=re.I)
        report=has('report',own) or has('third',own)
        refuse=has('refuse',text)
        if question and not (hyp or report):return fallback()
        if re.search(r'\bretract\b',text,re.I):return fallback()
        # A registered name introducing a report is not a third operand.
        operands=ids.copy()
        if report and ids and ids[0] in PERSON and has('reporter',text):operands[0]=None
        options=candidates(active,operands)
        if not options:
            return blocked() if has('tentative',text) or report and any(ids) or refuse and any(ids) else fallback()
        if len(options)!=1:return blocked()
        prev,pair=options[0]
        _,source,p,f,old=prev['action']
        if p not in names or old in PERSON and old not in names or (p,f) in future:return blocked()
        scores,tags=self.score(matches,ids,pair,self.opening,OPEN)
        raw=max(scores,key=scores.get)
        i,j=pair
        if ids[j]==old:i,j=j,i
        def margin(k):return tags[k][0]-tags[k][1]
        role=1/(1+math.exp((margin(i)-margin(j))*.5))
        if not (hyp or report or refuse or quoted) and (unquote(text)!=text or has('selfReport',text)):return fallback()
        if hyp:state='hypothetical'
        elif refuse:state='declined'
        elif report or quoted:state='suggestion'
        elif question:return fallback()
        elif has('hold',text):state='undecided'
        elif raw in ('hypothetical','suggestion') and not has('action',text):state=raw
        elif (scores['decided']>=RULES['positive'] and role>=RULES['role']
              and (has('direct',text) or has('action',text))):state='decided'
        else:return fallback()
        # Keep normal literal commands under the inherited direction and quotation checks.
        if state=='decided' and has('action',text):
            before=len(cs)
            if fallback():
                if len(cs)>before and cs[-1]['status']=='REVIEW' and cs[-1]['candidate'][4]==ids[j]:
                    first=cs.pop()
                    if not reviewed(dict(d,claims=[first],turns=d['turns'][:turn+1],routes=d['routes'][:turn+1]),reg)['claims']:return blocked()
                else:return True
            else:return False
        def span(k):return [offset+matches[k].start(),offset+matches[k].end()]
        c=dict(turn=turn,mode='correction',previous=prev,initial='REVIEW',status='REVIEW',
            candidate=['WRITE',source,p,f,ids[j]],reference=span(i),cue=None,claim=[offset,offset+len(text)],
            spans=dict(person=span(ids.index(p)) if p in ids else None,value=span(j)),
            priorText=description(prev['action'],reg),subject=names[p],reason=REASON['edit'],question=None)
        return record(c,state,raw,scores)

def export():
    def pack(kind):
        return {k:base64.b64encode(t.numpy().astype('<f4').tobytes()).decode()
                for k,t in load(kind).state_dict().items()}
    data=dict(rules=RULES,why=WHY,open=pack('open'),reply=pack('reply'),openLabels=OPEN,replyLabels=FOLLOW)
    return ('window.HEADS116='+json.dumps(data,separators=(',',':'))+';\n').encode()

if __name__=='__main__':(ROOT/'viewer/heads116.js').write_bytes(export())
