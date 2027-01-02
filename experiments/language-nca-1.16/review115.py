"""Post-study UI veto for attributed commands and contradictory value roles."""
import json,re
from lnca.io import ROOT
from revision.writer import checked115,unquote

RULES=dict(
    report=r"\b(?:illustration|illustrative|example|hypothetical|mock|role[- ]play|sample (?:line|message|instruction)|(?:the|their|her|his) (?:advice|suggestion|example|instruction) (?:was|is)|(?:guide|manual|book|example) (?:says|describes|shows)|(?:heard|remember|recall) .{1,48}\b(?:ask|asking|say|saying|request|requesting|tell|telling|instruct|instructing|suggest|suggesting))\b",
    remove=r"\b(?:out goes|take out|leave out|swap out|boot|banish|strike|cross out|erase|exclude|discard|throw out|phase out|scrap|omit|retire|cancel|ditch|kick out)\s+(?:(?:a|an|the)\s+)?$",
    insert=r"\b(?:in goes|swap in|slot in|ink in|type in|bring in|put in|insert|keep|retain|choose|opt for|stick with)\s+(?:(?:a|an|the)\s+)?$",
    replaces=r"^\s+(?:supersedes|replaces|displaces|takes the place of|wins over)\b",
    prior=r"\bnow\s+[^,;.!?]+[,; ]+\s*(?:it\s+)?was\s+(?:(?:a|an|the)\s+)?$",
    reportMessage='This may be a retelling or an example. Restate the change as your own instruction.',
    orderMessage='The wording conflicts with the proposed direction. Restate the full fact before review.')

def reviewed(d,reg):
    d=checked115(d,reg)
    names={v:k for k,v in reg.items()}
    for c in d['claims']:
        if c['mode']=='check':continue
        t=unquote(d['turns'][c['turn']]).lower()
        if re.search(RULES['report'],t):return dict(d,claims=[],reason=RULES['reportMessage'])
        if c['mode']!='correction':continue
        old,new=(names.get(v,v).lower() for v in [c['previous']['action'][4],c['candidate'][4]])
        for m in re.finditer(r'[^\W_]+',t):
            before=t[:m.start()];after=t[m.end():]
            if ((m[0]==new and (re.search(RULES['remove'],before) or re.search(RULES['prior'],before)))
                    or (m[0]==old and (re.search(RULES['insert'],before) or re.search(RULES['replaces'],after)))):
                return dict(d,claims=[],reason=RULES['orderMessage'])
    return d

def export():
    return ('window.REVIEW115='+json.dumps(RULES,separators=(',',':'))+';\n').encode()
if __name__=='__main__':(ROOT/'viewer/approval/rules.js').write_bytes(export())
