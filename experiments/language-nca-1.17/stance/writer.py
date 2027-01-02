"""Decide what the speaker took back while preserving original evidence and approval."""
import json,re
from .train import load,predict,packed,OBJECT,INTENT,SLOTS
from lnca.io import ROOT
from lnca.tokens import PERSON,VALUES
from writer112 import message
from writer113 import timeline,resolve,REASON
from revision.writer import candidates,description
from review_study.application import Final116,final_review

RULES=dict(
 topic=r"\b(?:object\w*|oppos\w*|protest\w*|veto\w*|complaint\w*|rescission|refusal\w*|block\w*|resistance|pushback|prohibition|disapproval|misgiving\w*|concern\w*|caveat\w*|reservation\w*|dissent\w*|obstacle\w*|ban|hold|rejection\w*|disagreement\w*|criticism|negative vote|vote against|no vote|request\w*|order\w*|instruction\w*|directive\w*|permission|appeal|authori[sz]\w*|endorsement|demand\w*|approval|consent|proposal|recommendation|suggestion|application|support|command|go.ahead|mandate|backing|agreement|decision|what I asked)\b",
 release=r"\b(?:withdraw\w*|withdrew|retract\w*|rescind\w*|revok\w*|revoc\w*|waiv\w*|abandon\w*|take\w* back|taking back|took back|taken back|take .+ back|drop\w*|scrap\w*|cancel\w*|remov\w*|revers\w*|undo\w*|releas\w*|set\w* aside|disregard\w*|lift\w*|pull\w*|recall\w*|back\w* (?:away|down|off)|walk\w* back|give\w* up|forget|strike|struck|discard\w*|overturn\w*|renounc\w*|shelv\w*|stand\w* down|abandon\w*|no longer|off the table|gone|void|off the record|call\w* off|let\w* go|erase\w*|clear\w*|end(?:ing|ed)?|soften\w*|backtrack\w*|no more|ceas\w*|overrule\w*|not .+ anymore)\b",
 reject=r"\b(?:i (?:strongly |still )?(?:object|oppose|protest|veto|refuse|reject|am against)|my (?:veto|objection) stands|i.m (?:opposed|against)|i (?:have|raise) (?:an|my) objection)\b",
 third=r"\b(?:someone|somebody|she|he|they|her|his|their|(?:my|our|the|a) (?!(?:(?:original|earlier|previous|prior) )?(?:objection|request|veto|opposition|order|complaint|instruction|refusal|approval|protest|dissent|rejection|reservation|consent|proposal|directive|permission|support|suggestion|demand))\w+)\s+(?:just |had |has |have |is |are |now |already |also )*(?:said|says|thinks?|asks?|wants?|retract\w*|withdraw\w*|withdrew|drop\w*|lift\w*|remov\w*|rescind\w*|took|pulled|told|approv\w*|would|agrees?)\b|\b(?:their|his|her)\s+(?:\w+ )?(?:objection|request|veto|opposition|refusal)\b|\b(?:according to|on behalf of|quoted|for example|in theory)\b",
 uncertain=r"\b(?:if|unless|maybe|might|perhaps|would|could|considering|thinking of|suppose|imagine|hypothetical\w*|never|don.t|won.t|didn.t|haven.t|isn.t|hasn.t|not (?:going|withdrawing|retracting|withdrawn|dropping|rescinding|taking|lifting|withdraw|retract|cancel|rescind|do|approve|authori\w*|permission)|still (?:stand\w*|object\w*|oppose\w*)|remain\w* (?:in place|opposed)|refuse to|in force)\b",
 stop=r"\b(?:leave (?:it|things|that|everything)|keep (?:it|the|what|things)|no (?:changes?|action|updates?|edits?)|do nothing|do not|do n.t|hold off|stay with|stick with|not yet|not ready|wait for|not asking|not saying|no go.ahead)\b",
 proceed=r"\b(?:go ahead|proceed|carry (?:on|out)|make|do (?:it|that|the|so|as)|use|change (?:the|it|that|this)|enter|record|save|update|adopt|implement|instruct|apply|accept|approve|endorse|agree|authori[sz]e|support|yes|give .+ (?:permission|go.ahead)|green light|go (?:with|for|through)|goes ahead|goes through|put|switch|write|replace|enact|allow|move (?:ahead|forward)|log|have my (?:consent|permission|approval)|let.s|i want|put .+ into effect|you (?:can|may))\b",
 toward=r"^\s*(?:to|with|into|for)\s+(?:(?:a|an|the|in)\s+)?$",
 away=r"^\s*(?:instead of|over|rather than|in place of|not|replaces|from)\s+(?:(?:a|an|the|in)\s+)?$",
 switch=r"\b(?:chang\w*|mov\w*|replac\w*|switch\w*|swap\w*|trad\w*|from|correct\w*|updat\w*)\b",
 fields=dict(city=r"\b(?:city|town|residence|hometown|location)\b",job=r"\b(?:job|occupation|profession|job title)\b",colour=r"\b(?:colour|color|shade)\b",trusts=r"\btrusts?\b",follows=r"\bfollows?\b(?! (?:through|that|the|their|her|his|your|up|it))",helps=r"\bhelps?\b"),
 objCut=.72,yesCut=.70)
WHY=dict(ask='The objection was withdrawn. Please confirm whether to make the change.',
 cancel='The request was withdrawn. The saved value stays in place.',
 adopt='The speaker withdrew the objection and asked to proceed. Review the change.',
 hold='No clear personal authorisation to change this fact.',
 opposed='The speaker opposes this change. The saved value stays in place.',
 missing='No single current change for this speaker. Restate the complete fact.',
 keep='The requested destination is already saved. No change is needed.')

def cue(k,t):return bool(re.search(RULES[k],t,re.I))
def release(t):return cue('topic',t) and cue('release',t)
def effect(q,t):
    if (re.search(r'["“”«»?]',t) or cue('third',t) or cue('uncertain',t) or
        q['score']<RULES['objCut'] or q['object']=='other' or q['intent']=='blocked'):return 'hold'
    if q['object']=='request':return 'cancel'
    if cue('stop',t) or q['intent']=='no':return 'hold'
    return 'adopt' if q['intent']=='yes' and q['intentScore']>=RULES['yesCut'] and cue('proceed',t) else 'ask'

def reviewed117(d,reg):return final_review(d,reg)

def bind(d,reg,events,q):
    """Only bind to one literal, typed old/new pair in this speaker's current history."""
    turns=d['turns'];last=len(turns)-1;text=turns[last];routes=d['routes']
    names={v:k for k,v in reg.items()}
    lookup={k.casefold():v for k,v in reg.items()};lookup.update({v.casefold():v for v in VALUES})
    active,future=timeline(events,d['source'],d['year'])
    options=[];offset=0
    for k,t in enumerate(turns):
        ms=message(t);ids=[lookup.get(m[0].casefold()) for m in ms]
        choices=candidates(active,ids)
        if len(choices)>1:options.append(None)
        if len(choices)==1:
            prev,pair=choices[0];_,s,p,f,old=prev['action']
            i,j=pair
            if ids[j]==old:i,j=j,i
            a,b=sorted(pair)
            between=' '+t[ms[a].end():ms[b].start()].strip(',. ')+' '
            keep=(i==b and cue('toward',between) and cue('switch',t[:ms[a].start()])
                  or i==a and cue('away',between) or routes[k].get('direction',{}).get('decision')=='keep')
            if keep or p not in names or old in PERSON and old not in names or (p,f) in future:options.append(None)
            else:
                def span(idx):return [offset+ms[idx].start(),offset+ms[idx].end()]
                options.append(dict(turn=k,mode='correction',previous=prev,candidate=['WRITE',s,p,f,ids[j]],
                    reference=span(i),cue=None,claim=[offset,offset+len(t)],
                    spans=dict(person=span(ids.index(p)) if p in ids else None,value=span(j)),
                    priorText=description(prev['action'],reg),subject=names[p]))
        offset+=len(t)+1
    def stop(reason):
        d.update(claims=[],reason=WHY[reason])
        routes[-1].update(kind='CHAT',reason=WHY[reason])
    if len(options)>1 and all(options) and all(v['candidate']==options[-1]['candidate'] for v in options):
        options=options[-1:]
    if len(options)!=1 or not options[0]:
        if options and (q or cue('reject',text)):stop('missing')
        return
    c=options[0];k=c['turn'];op=c['candidate'];old=c['previous']['action'][4]
    if q and last>k and (any(ids) or any(f!=op[3] and re.search(rx,text,re.I) for f,rx in RULES['fields'].items())):
        stop('missing');return
    def show(v):return names.get(v,v)
    def attach(index,state,kind,reason,score,raw):
        routes[index].update(kind=kind,reason=WHY[reason],
            discussion={'from':show(old),'to':show(op[4]),'origin':k,'state':state,'score':score,'raw':raw})
    if cue('reject',turns[k]) and not release(turns[k]):
        attach(k,'declined','CHAT','opposed',None,'withdrawal')
        if not q and k!=last:return
    elif not q:return
    if q:
        act=effect(q,text)
        routes[last]['withdrawal']=dict(q,effect=act)
        state={'ask':'undecided','cancel':'declined','hold':'declined','adopt':'decided'}[act]
        attach(last,state,'CORRECTION' if act in ('ask','adopt') else 'CHAT',act,q['score'],q['object'])
    else:act='opposed'
    if any(a['mode']!='check' and a['candidate'][2:4]!=op[2:4] for a in d['claims']) and act in ('ask','adopt'):
        stop('missing');return
    cs=[a for a in d['claims'] if a['candidate'][2:4]!=op[2:4] and a['turn']<last]
    if act in ('ask','adopt'):
        status='ASK' if act=='ask' else 'REVIEW'
        cs.append(dict(c,decision=True,initial=status,status=status,raw=act.upper(),scores=None,
            later=last if last!=k else -1,reason=WHY[act],
            question='Should I change the record so that '+description(op,reg)+'?' if act=='ask' else None))
    for i,a in enumerate(cs):a['index']=i
    d.update(claims=cs,reason='' if cs else WHY[act])

class Writer117(Final116):
    def __init__(self,seed=11,initial=None):
        super().__init__(11,initial)
        self.stance=load(seed)
    def details(self,items):
        items=list(items);reports=super().details(items)
        queries=list(dict.fromkeys(d['turns'][-1] for d in reports if release(d['turns'][-1])))
        scores=dict(zip(queries,predict(self.stance,queries),strict=True))
        for d,(_,reg,_,_,events) in zip(reports,items,strict=True):
            q=scores.get(d['turns'][-1])
            if q or any(cue('reject',t) for t in d['turns']):bind(d,reg,events,q)
        return reports

def export():
    data=dict(weights=packed(),objects=OBJECT,intents=INTENT,slots=SLOTS,rules=RULES,why=WHY)
    return ('window.STANCE117='+json.dumps(data,separators=(',',':'))+';\n').encode()
if __name__=='__main__':(ROOT/'viewer/stance/weights.js').write_bytes(export())
