"""Inspect every write and read. The dialogue wrapper and set lookup are explicit code."""
import argparse,re
import torch
from flex import INVERSE
from reader17 import Reader17
from history17 import Timeline
from lnca.tokens import PERSON,SOURCE,VALUES,GROUPS
from lnca.planner import load_planner
from lnca.runtime import parse_action
from lnca.tasks import reply,surface

DEFAULT_NAMES='Lance Alice Orla Rafi Edda Vera Dana Mara Otis'.split()
DEFAULT_SOURCES=['Mia','Jin']
DEMO=['Mia: Lance trusts Alice.','Mia: Alice helps Orla.','Mia: Orla lives in Perth.',
      'Find the person helped by the person trusted by Lance. Where does that person live?','Mia: Alice trusts Dana.','Mia: Alice follows Mara.',
      'Mia: Mara lives in Darwin.','Who does Alice trust?','Who is trusted by Alice?',
      'Who trusts Alice?','Jin: Orla trusts Alice.','Who trusts Alice?',
      'Where does the person Alice follows live?','What city does the person Alice follows call home?',
      'Mia: Actually, Hobart.','Where does she live?','Mia: She likes green.',
      'What is her favourite colour?','Jin: Mara lives in Perth.','Where does Mara live?',
      'Jin: I retract that Mara lives in Perth.','Where does Mara live?']

def execute(g,program,people):
    p,fields=program
    if fields[-1] not in INVERSE:return g.trace(p,fields)
    path=g.trace(p,fields[:-1]) if len(fields)>1 else []
    if path:
        p=path[-1]['value']
        if p in ('Unknown','Conflict'):return path
    field=fields[-1].split(':')[1]
    evidence={}
    for who in people:
        row=g.trace(who,[field])[0]
        if row['value']==p:evidence[who]=row['sources']
    sources=sorted({s for values in evidence.values() for s in values})
    path.append(dict(person=p,field=fields[-1],value=list(evidence) or 'Unknown',sources=sources,evidence=evidence))
    return path

class Session:
    def __init__(self,names=DEFAULT_NAMES,sources=DEFAULT_SOURCES):
        if not 1<=len(names)<=12 or not 1<=len(sources)<=4:raise ValueError('Use 1–12 names and 1–4 sources.')
        for group in (names,sources):
            if len(set(s.casefold() for s in group))!=len(group) or not all(s.isalnum() for s in group):
                raise ValueError('Use distinct one-word names.')
        if {x.casefold() for x in names}&{x.casefold() for x in VALUES}:raise ValueError('Name matches a reserved value.')
        self.registry=dict(zip(names,['P7','P2']+[x for x in PERSON if x not in ('P7','P2')]))
        self.sources=dict(zip(sources,SOURCE))
        self.display={v:k for k,v in list(self.registry.items())+list(self.sources.items())}
        self.writer=load_planner()
        self.planner=Reader17()
        self.reset()

    def reset(self):
        self.timeline=Timeline()
        self.grid=self.timeline.current
        self.last_year=None
        self.last_write={}
        self.focus=None
        self.last_plan=None
        self.last_trace=[]

    def query(self,program,year=None):
        label=lambda k:self.display.get(k,k)
        self.last_plan=program
        self.last_year=year
        self.last_trace=path=execute(self.timeline.at(year),program,self.registry.values())
        tail=path[-1]
        value=tail['value']
        self.focus=(value[0] if len(value)==1 else None) if isinstance(value,list) else (
                    value if value in PERSON else tail['person'])
        rows=[] if year is None else [f"Snapshot at end of {year}"]
        for i,t in enumerate(path,1):
            v=t['value']
            value_text=', '.join(map(label,v)) if isinstance(v,list) else label(v)
            rows.append(f"{i}. {label(t['person'])} · {t['field']} → {value_text}  "+', '.join(map(label,t['sources'])))
        if isinstance(value,list):
            rows.append('Known matches · '+' · '.join(label(p)+' ('+', '.join(map(label,tail['evidence'][p]))+')' for p in value))
        else:rows.append(reply(label(tail['person']),tail['field'],label(value)))
        return rows

    def send(self,line):
        name,sep,text=line.partition(':')
        if sep and name.strip() not in self.sources:
            if '?' in line:sep=''
            else:raise ValueError('Unregistered source.')
        s=self.sources[name.strip()] if sep else 'S0'
        text=text.strip() if sep else line.strip()
        if not text:raise ValueError('Enter one sentence.')
        label=lambda x:self.display.get(x,x)
        self.last_trace=[]
        # Controlled report prefixes allow a dated statement without training a new writer.
        dated=re.fullmatch(r'(?:in|as of)\s+([1-9][0-9]{3}),\s*([^?]+)',text,re.I)
        if dated and sep:
            verbs={'trusted':'trusts','helped':'helps','followed':'follows','lived':'lives','liked':'likes','was':'is'}
            body=re.sub(r'\b(trusted|helped|followed|lived|liked|was)\b',lambda m:verbs[m[0].lower()],dated[2],flags=re.I)
            text='['+dated[1]+'] '+body
        stamp=re.match(r'^\[(\d{4})\]\s*(.+)$',text)
        effective=None
        if stamp:
            effective=int(stamp[1])
            text=stamp[2]
            if '?' in text:raise ValueError('Use an as-of phrase for a question. Brackets date a report.')
        follow=re.fullmatch(r'(?:and|what about|how about)\s+(\w+)\s*\??',text,re.I)
        if follow and self.last_plan and not stamp:
            p=next((p for n,p in self.registry.items() if n.casefold()==follow[1].casefold()),None)
            if p:return self.query((p,self.last_plan[1]),self.last_year)
        corrected=re.fullmatch(r'(?:actually|correction|i meant|sorry)[, ]+(\w+)[.!]?',text,re.I)
        if corrected:
            if s not in self.last_write:return ['Please specify the person and field to correct.']
            p,f=self.last_write[s]
            v=next((v for v in GROUPS[f] if label(v).casefold()==corrected[1].casefold()),None)
            if v is None:return ['That value does not match the last field from this source.']
            text='Correction, '+surface(label(p),f,label(v))
        if re.search(r'\b(he|she|they|his|their|her)\b',text,re.I) and not any(n.casefold() in re.findall(r'[^\W_]+',text.casefold()) for n in self.registry):
            if not self.focus:return ['Please name the person.']
            text=re.sub(r'\b(his|her|their)\b',label(self.focus)+'’s',text,flags=re.I)
            text=re.sub(r'\b(he|she|they)\b',label(self.focus),text,flags=re.I)
        # Date prefixes on statements are explicit syntax, independent of the question network.
        if not sep and not stamp and re.search(r'\d',text):text=text.rstrip('.?')+'?'
        if not stamp and ('?' in text or re.match(r'^(?:who|whom|which|what|where|why|when|how|give|tell|find|name|show|look up|remind|please)\b',text,re.I)):
            result=next(self.planner.details([(text,self.registry)]))
            if result['rejected']:return ['Unsupported question. No memory lookup performed.']
            program=result['plan']
            if not program:return ['No valid read plan. Check the registered names and wording.']
            return self.query(program,result['year'])
        if not stamp and re.search(r'\b\d{4}\b',text):
            raise ValueError('Use a report such as Mia: [2012] Orla lives in Perth.')
        tokens=self.writer.interpret([(s,text,self.registry)])[0]
        op=parse_action(s,tokens)
        if not op:return ['No write. The statement reader emitted '+' '.join(map(label,tokens))]
        action,s,p,f,v=op
        if p not in self.display or (v in PERSON and v not in self.display):return ['Unregistered slot. No write.']
        self.timeline.append(effective,op)
        self.grid=self.timeline.current
        if action=='WRITE':
            self.last_write[s]=(p,f)
        else:
            if self.last_write.get(s)==(p,f):self.last_write.pop(s)
        self.focus=p if v not in PERSON else None
        return [((str(effective)+' · ') if effective else '')+' · '.join(map(label,op))]

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--names',nargs='+',default=DEFAULT_NAMES)
    p.add_argument('--sources',nargs='+',default=DEFAULT_SOURCES)
    p.add_argument('--demo',action='store_true')
    args=p.parse_args()
    torch.set_num_threads(2)
    session=Session(args.names,args.sources)
    print('Language NCA 1.7 · registered',*args.names,'· sources',*args.sources)
    print('Try “Mia: [2008] Orla lives in Perth.” and “Where did Orla live in 2012?”')
    print('Check each interpreted write and plan. /reset clears memory. /quit exits.')
    if args.demo:
        for line in ['Mia: [2021] Orla lives in Hobart.', 'Mia: [2008] Orla lives in Perth.',
                     'Question number 2012. Where does Orla live?', 'As of 2012, where does Orla live?',
                     'For ticket 2021, where did Orla live in 2012?', 'Where did Orla live in 2007?']:
            print('>',line)
            print(*session.send(line),sep='\n')
        session.reset()
        more=['Question number 2012. Where does Orla live?',
              'As of 2012, where does Orla live?',
              'Where does Orla live as of today?',
              'Find the person helped by the one Lance trusts. Where does that person live?',
              'Start with Lance. Find the person helped by the one he trusts. Where does that person live?',
              'What city was home to the person helped by the one Lance trusts in 2012?',
              'Which city was home to the person helped by the one Lance trusts in 2012?']
        for line in DEMO[:4]+more+DEMO[4:]:
            print('>',line)
            print(*session.send(line),sep='\n')
        return
    while True:
        try:
            line=input('> ').strip()
            if line=='/quit':break
            if line=='/reset':
                session.reset()
                continue
            if line:print(*session.send(line),sep='\n')
        except (ValueError,KeyError) as e:print('Check input.',e)
        except (EOFError,KeyboardInterrupt):break

if __name__=='__main__':main()
