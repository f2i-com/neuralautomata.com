"""Application review after both 1.16 experiments. Preserve evidence and offsets."""
import json,re
from lnca.io import ROOT
from writer112 import message
from writer113 import resolve,REASON
from refinement.editor import Editor116,reviewed116
P=dict(
    polite=r"^(\s*(?:please\s+)?replace\s+[^,;.!?:\s]+\s+with\s+[^,;.!?:\s]+)(\s*[,—–-]?\s+please\s*[.!]?\s*)$",
    prefix=r"^(\s*please)\s*,(?=\s+replace\s)",
    conditional=r"\b(?:if(?! you please)|unless|in case|on condition|provided that|only when|suppos\w*|imagin\w*|hypothetic\w*|were to|should (?:she|he|they|we) ever)\b",
    future=r"\b(?:i|we)\s+(?:am |are )?(?:intend\w*|plan\w*|hope|expect|aim|mean to|will|might|consider\w*)\b|\b(?:i|we).(?:ll|m|re) (?:going to|planning to|thinking of|hoping to|replace|change|update|switch)\b|\b(?:tomorrow|eventually|next (?:month|year|week)|one day|someday|in the future)\b",
    belief=r"\b(?:i|we)\s+(?:personally |still |really |now )?(?:think|believe|reckon|suppose|suspect|guess|assume|feel|wonder|doubt)\b|\b(?:my (?:view|opinion|belief|impression)|in my opinion|seems (?:to me|like)|as far as i know)\b",
    mention=r"\b(?:someone|somebody|he|she|they|my \w+|our \w+|a \w+|the \w+)\s+(?:has |just |would |had )?(?:says?|told|wants?|suggest\w*|recommend\w*|propos\w*|asked|instruct\w*|prefers?|said)\b|\b(?:a quote|example|sample|illustration|quoted|for instance)\b",
    cancel=r"^\s*(?:(?:actually|wait|hold on|sorry|on second thought|i changed my mind|please|no|now|correction|i|let.s)\b[\s,.!—–-]*)*(?:cancel|withdraw|retract|rescind|forget|undo|scratch|take back|discard|disregard|ignore|revoke|never mind|take (?:it|that) back)\b(?:\s+(?:that|it|what|i|just|said|asked|please|them|all|both|of|this|my|the|pending|last|previous|earlier|correction|request|edit|change|instruction|update|suggestion|statement|message|entry|draft|fact|changes|requests|edits|instructions|city|job|colour|color|trust|help|follow|about|one|for|now))*[\s.,!]*$",
    fields=r"\b(city|job|colour|color|trust|help|follow)\b",
    every=r"\b(?:all|both)\b")
WHY=dict(conditional='The change depends on a condition. Confirm the event and the change before saving.',
         future='A future plan does not confirm a change now.',
         belief='An opinion alone does not establish a correction.',
         mention='This appears to be a report or an example.',
         cancel='Pending request withdrawn. Saved records stay in place.',
         ambiguous='More than one pending change could be meant. Restate the changes to keep.')
def find(k,t):return re.search(P[k],t,re.I)
def normalize(t):
    # Blank out only the courtesy suffix on a complete command. No embedded clauses.
    u=re.sub(P['prefix'],lambda m:m[1].ljust(len(m[0])),t,flags=re.I)
    return re.sub(P['polite'],lambda m:m[1]+'.'.ljust(len(m[2])),u,flags=re.I)
def scope(t):
    return next((k for k in ['conditional','future','belief','mention'] if find(k,t)),None)
def finish(d,turns,reg):
    d['turns']=list(turns);d['text']='\n'.join(turns)
    names={v:k for k,v in reg.items()}
    def show(v):return names.get(v,v)
    cs=d['claims']
    for k,(t,r) in enumerate(zip(turns,d['routes'],strict=True)):
        category=scope(t)
        affected=[c for c in cs if c['turn']==k and c['mode']=='correction' and c['later']<=k]
        if category and (r.get('option') or affected):
            state={'conditional':'hypothetical','mention':'suggestion'}.get(category,'undecided')
            if 'discussion' in r:r['discussion']['state']=state
            r.update(commitment=category,reason=WHY[category],kind='CHAT')
            if affected:cs[:]=[c for c in cs if c not in affected]
            if not cs and k==len(turns)-1:d['reason']=WHY[category]
        if not k or not find('cancel',t):continue
        keyword=find('fields',t)
        field=keyword[1].lower() if keyword else None
        field={'color':'colour','trust':'trusts','help':'helps','follow':'follows'}.get(field,field)
        def matches(c):
            return c['turn']<k and c.get('later',-1)<=k and (not field or c['candidate'][3]==field)
        pending=[c for c in cs if matches(c) and c['mode']!='check']
        if not pending:
            if r.get('discussion',{}).get('state')=='declined':
                r['discussion'].update(raw='withdrawal',score=None)
            continue
        why='ambiguous' if len(pending)>1 and not find('every',t) else 'cancel'
        c=pending[-1]
        cs[:]=[a for a in cs if not matches(a)]
        r.update(kind='CHAT',reason=WHY[why],commitment=why)
        if c['mode']=='correction':
            r['discussion']={'origin':c['turn'],'from':show(c['previous']['action'][4]),
                             'to':show(c['candidate'][4]),'state':'declined','score':None,'raw':'withdrawal'}
        if not cs:d['reason']=WHY[why]
    for i,c in enumerate(cs):c['index']=i
    return d
class Final116(Editor116):
    def details(self,items):
        original=list(items);normalized=[]
        for turns,*rest in original:
            for t in turns:message(t)
            normalized.append(([normalize(t) for t in turns],*rest))
        reports=super().details(normalized)
        for d,(t,reg,source,year,events),(norm,*_) in zip(reports,original,normalized,strict=True):
            # A withdrawn single change must not trip the duplicate-address guard
            # on a later, fully restated request. Preserve original evidence offsets.
            if d['reason']==REASON['repeated']:
                for k in range(len(t)-2,0,-1):
                    if not find('cancel',t[k]) or find('fields',t[k]):continue
                    prefix=super().details([(norm[:k],reg,source,year,events)])[0]
                    if len(prefix['claims'])!=1:break
                    c=prefix['claims'][0]
                    if c['mode']!='correction':break
                    restart=['.'.ljust(len(s)) for s in norm[:k+1]]+norm[k+1:]
                    newer=super().details([(restart,reg,source,year,events)])[0]
                    if not newer['claims'] or any(a['turn']<=k for a in newer['claims']):break
                    d['routes'][:k]=prefix['routes']
                    d['routes'][k+1:]=newer['routes'][k+1:]
                    d['claims']=[c,*newer['claims']]
                    d['reason']=''
                    break
            finish(d,t,reg)
        return reports
def final_review(d,reg):
    turns=[normalize(t) for t in d['turns']]
    if turns==d['turns']:return reviewed116(d,reg)
    return dict(reviewed116(dict(d,turns=turns),reg),turns=d['turns'],text=d['text'])
def export():
    data=json.dumps(dict(patterns=P,why=WHY),separators=(',',':'))
    return ('window.FINAL116='+data+';\n'+(ROOT/'review_study/review.cjs').read_text(encoding='utf8')).encode()
if __name__=='__main__':(ROOT/'viewer/commitment/review.js').write_bytes(export())
