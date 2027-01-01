"""Only short plans for training. Zero word-level labels."""
import random
from .tokens import FIELDS,PERSON
from .planner import EDGES
from .tasks import question
NAMES='Lee Zoe Alba Kerry Lou Henri Emil Naomi Otto Fran Iris Art'.split()

def generate(r,n):
    for j in range(n):
        fields=[r.choice(EDGES) for _ in range(r.randrange(3))]+[r.choice(FIELDS)]
        name=r.choice(NAMES)
        reg=dict(zip(NAMES,r.sample(PERSON,len(PERSON))))
        prefix=name
        for f in fields[:-1]:
            prefix=r.choice(['the person ','the person ','the one ','the friend '])+prefix+' '+f
        last=fields[-1]
        q=question(prefix,[last])
        if last=='job':
            q=r.choice([q,'What does '+prefix+' work as?','What is '+prefix+"'s job?"])
        if last=='city':
            q=r.choice([q,'In which city does '+prefix+' live?', 'Where does '+prefix+' live now?'])
        if last=='colour':
            q=r.choice([q,'Which color does '+prefix+' like?','What colour does '+prefix+' prefer?'])
        q=r.choice(['','','','Hey, ','Please tell me, ','So, '])+q
        yield q,reg,[reg[name],*fields,'STOP']
