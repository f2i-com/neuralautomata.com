"""Post-evaluation review veto. Never create, invert or approve a proposal."""
import re
from review113 import checked

DROP=re.compile(r'\b(?:drop|discard|delete|remove|forget|scratch|cross out|strike out)\s+(?:(?:a|an|the)\s+)?([^\s.,!?;:]+)',re.I)
DOUBT=re.compile(r'\b(?:doubt|doubts|uncertain|unsure|less (?:certain|sure|confident)|no longer (?:certain|sure|confident)|can.t (?:quite )?(?:recall|remember|be positive)|not (?:entirely |at all )?sure|not prepared to say)\b',re.I)
REJECT='The proposed value appears to be the one to remove. Restate the full fact with the intended value.'
MISSING='This sounds like doubt about a fact. No matching record was identified. Restate a complete fact to add it.'

def guard(d):
    for c in d['claims']:
        text=d['turns'][c['turn']]
        if c['mode']=='new' and DOUBT.search(text):return dict(d,claims=[],reason=MISSING)
        if c['mode']!='correction':continue
        pair=d['routes'][c['turn']].get('direction')
        if pair and any(m[1].lower()==pair['to'].lower() for m in DROP.finditer(text)):
            return dict(d,claims=[],reason=REJECT)
    return d

def checked114(d,reg):return guard(checked(d,reg))
