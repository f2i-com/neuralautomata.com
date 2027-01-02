"""Post-study veto used at review time. Never creates or redirects a proposal."""
import re

REFUSAL='The replacement direction does not match the saved record. Restate the full fact and its new value.'
VALUE=r'(?:(?:a|an|in)\s+)?([^\s,.!?;:]+)'
CHANGE=re.compile(r'\breplace\s+'+VALUE+r'\s+with\s+'+VALUE+r'(?=[.!?,;:]?\s*$)',re.I)

def checked(report,reg):
    names={v:k for k,v in reg.items()}
    for c in report['claims']:
        text=report['turns'][c['turn']]
        if c['mode']=='check' or not re.search(r'\breplace\b',text,re.I):continue
        match=CHANGE.search(text)
        if c['mode']=='correction' and match and len(re.findall(r'\breplace\b',text,re.I))==1:
            old=c['previous']['action'][4];new=c['candidate'][4]
            expected=(names.get(old,old),names.get(new,new))
            if all(a.lower()==b.lower() for a,b in zip(match.groups(),expected)):continue
        return dict(report,reason=REFUSAL,claims=[])
    return report
