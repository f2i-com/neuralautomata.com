"""Inspect how Language NCA 1.9 handles uncertain statements before updating XDB."""
import argparse,json,re
from pathlib import Path

import torch
import xdb18
from flex import INVERSE
from reader17 import Reader17
from writer19 import Writer19
from history17 import Timeline,snapshot
from lnca.tokens import PERSON,SOURCE,VALUES,GROUPS
from lnca.tasks import reply,surface

DEFAULT_NAMES='Lance Alice Orla Rafi Edda Vera Dana Mara Otis'.split()
DEFAULT_SOURCES=['Mia','Jin']
SLOTS=['P7','P2']+[x for x in PERSON if x not in ('P7','P2')]
FORMAT='lnca-chat-1.8'
DEMO=['Mia: Alice is trusted by Lance.','Mia: Alice helps Orla.','Mia: Perth is home to Orla.',
      'Mia: Maybe Orla lives in Sydney.',
      'Find the person helped by the person trusted by Lance. Where does that person live?','Mia: Alice trusts Dana.','Mia: Alice follows Mara.',
      'Mia: Mara lives in Darwin.','Who does Alice trust?','Who is trusted by Alice?',
      'Who trusts Alice?','Jin: Orla trusts Alice.','Who trusts Alice?',
      'Where does the person Alice follows live?','What city does the person Alice follows call home?',
      'Mia: Actually, Hobart.','Where does she live?','Mia: She likes green.',
      'What is her favourite colour?','Jin: Mara lives in Perth.','Where does Mara live?',
      'Jin: I retract that Mara lives in Perth.','Where does Mara live?']

def load_chat(path):
    if path is None:return None
    try:data=json.loads(path.read_text(encoding='utf-8'))
    except FileNotFoundError:return None
    if (not isinstance(data,dict) or set(data)!={'format','registry','sources','image'}
            or data['format']!=FORMAT or not all(isinstance(data[k],dict) for k in ('image','registry','sources'))):
        raise ValueError('Expected a saved chat in the lnca-chat-1.8 format.')
    return data


def labels(requested,defaults,slots,saved):
    if saved is not None:
        if (not isinstance(saved,dict) or not all(isinstance(v,str) for v in saved.values())
                or set(saved.values())!=set(slots[:len(saved)])):
            raise ValueError('Invalid saved registry.')
        defaults=sorted(saved,key=lambda name:slots.index(saved[name]))
    names=defaults if requested is None else requested
    if (not 1<=len(names)<=len(slots) or not all(isinstance(n,str) and n.isalnum() for n in names)
            or len({n.casefold() for n in names})!=len(names)):
        raise ValueError('Use 1–12 distinct one-word names and 1–4 distinct one-word sources.')
    registry=dict(zip(names,slots))
    if saved is not None and registry!=saved:raise ValueError('Registry differs from saved chat.')
    return registry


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

def interpretation(decision):
    labels={'clear':'direct assertion','aside':'doubt about a side detail',
            'qualified':'doubt about the main fact','source':'questionable source'}
    best=decision['kind']
    score=decision['scores'][best]
    shown='>0.999' if score>.999 else f'{score:.3f}'
    return f'Model reading · {labels[best]} · score {shown}'

class Session:
    def __init__(self,names=None,sources=None,xdb=None,confirm=None):
        self.path=Path(xdb) if xdb is not None else None
        self.confirm=confirm
        saved=load_chat(self.path)
        self.registry=labels(names,DEFAULT_NAMES,SLOTS,saved and saved['registry'])
        self.sources=labels(sources,DEFAULT_SOURCES,SOURCE,saved and saved['sources'])
        if {x.casefold() for x in self.registry}&{x.casefold() for x in VALUES}:
            raise ValueError('Name matches a reserved value.')
        self.display={v:k for k,v in list(self.registry.items())+list(self.sources.items())}
        self._clear()
        if saved:self._restore(xdb18.apply(saved['image'],[]))
        self.writer=Writer19()
        self.planner=Reader17()

    def reset(self):
        if self.path is not None:raise ValueError('Reset is disabled for saved chats. Start a new file instead.')
        self._clear()

    def _clear(self):
        self.image=None
        self.events=[]
        self.timeline=Timeline()
        self.grid=self.timeline.current
        self.last_decision=None
        self.last_year=None
        self.last_write={}
        self.focus=None
        self.last_plan=None
        self.last_trace=[]

    def _wrapper(self,image):
        return dict(format=FORMAT,registry=self.registry,sources=self.sources,image=image)

    def _restore(self,result,save=False):
        # Replay the actual readback once in chronological order. A failed save
        # must leave the previous timeline and dialogue context intact.
        timeline=Timeline()
        last_write={}
        for event in result['events']:
            action,s,p,f,v=event['action']
            if s not in self.display or p not in self.display or (v in PERSON and v not in self.display):
                raise ValueError('Unregistered XDB slot.')
            for key,slot in [('person',p),('value',v)]:
                pair=(event['spans'] or {}).get(key)
                if pair and slot in PERSON:
                    literal=event['text'][slice(*pair)]
                    if literal.casefold()!=self.display[slot].casefold():
                        raise ValueError('XDB name and registry disagree.')
            timeline.events.append((event['year'],action,s,p,f,v))
            if action=='WRITE':last_write[s]=(p,f)
            elif last_write.get(s)==(p,f):last_write.pop(s)
        timeline.current=snapshot(timeline.events)
        if save and self.path is not None:
            previous=self._wrapper(self.image) if self.image is not None else None
            if load_chat(self.path)!=previous:
                raise ValueError('Chat file changed. Reopen it before appending.')
            xdb18.save_atomic(self.path,self._wrapper(result['image']))
        self.image=result['image']
        self.events=result['events']
        self.timeline=timeline
        self.grid=timeline.current
        self.last_write=last_write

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
        self.last_decision=None
        self.last_trace=[]
        name,sep,text=line.partition(':')
        if sep and name.strip() not in self.sources:
            if '?' in line:sep=''
            else:raise ValueError('Unregistered source.')
        s=self.sources[name.strip()] if sep else 'S0'
        text=text.strip() if sep else line.strip()
        if not text:raise ValueError('Enter one sentence.')
        label=lambda x:self.display.get(x,x)
        # The writer sees the statement alone. Preserve dates and past tense
        # in the evidence, including participles that indicate passive voice.
        stamp=re.fullmatch(r'\[([0-9]{4})\]\s*(.+)',text)
        if not stamp and sep:
            stamp=re.fullmatch(r'(?:in|as of)\s+([1-9][0-9]{3}),\s*([^?]+)',text,re.I)
        prefix=''
        effective=None
        if stamp:
            effective=int(stamp[1])
            prefix=text[:stamp.start(2)]
            text=stamp[2]
            if '?' in text:raise ValueError('Use an as-of phrase for a question. Brackets date a report.')
        original=text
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
        d=self.writer.decode(text,self.registry,s,effective)
        if prefix:
            d['text']=prefix+d['text']
            d['spans']={key:[n+len(prefix) for n in pair] if pair else None
                        for key,pair in d['spans'].items()}
        self.last_decision=d
        rows=['Resolved report · '+d['text']] if text!=original else []
        op=d['action']
        reading=interpretation(d)
        if not op or d['approved'] is not True:return rows+['No write. '+d['reason'],reading]
        action,source,p,f,v=op
        if source!=s or p not in self.display or (v in PERSON and v not in self.display):
            raise ValueError('Invalid source or participant in the proposed action.')
        proposal=((str(effective)+' · ') if effective else '')+' · '.join(map(label,op))
        if self.confirm is not None and self.confirm('\n'.join(rows+[reading,proposal])) is not True:
            self.last_decision=dict(d,action=None,approved=False,reason='Declined.')
            return ['No write. Declined.']
        self._restore(xdb18.apply(self.image,[d]),save=True)
        self.focus=p if v not in PERSON else None
        if self.confirm is None:rows.append(reading)
        return rows+[f'XDB #{len(self.events)} · '+proposal]


def confirm_write(proposal):
    print(proposal)
    return input('Append to the saved chat? [y/N] ').strip().casefold() in ('y','yes')

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--names',nargs='+')
    p.add_argument('--sources',nargs='+')
    mode=p.add_mutually_exclusive_group()
    mode.add_argument('--demo',action='store_true',help='Run an in-memory example.')
    mode.add_argument('--xdb',type=Path,metavar='FILE',help='Save the registry and confirmed events in a chat file.')
    args=p.parse_args()
    torch.set_num_threads(2)
    try:
        session=Session(args.names,args.sources,args.xdb,confirm_write if args.xdb else None)
    except (ValueError,RuntimeError,OSError) as exc:
        p.error(str(exc))
    print('Language NCA 1.9 · registered',*session.registry,'· sources',*session.sources)
    if args.xdb:
        print('XDB ·',args.xdb,'·',len(session.events),'events. Review each proposed change. /quit exits.')
    else:
        print('In-memory XDB. Check each interpreted action. /reset clears memory. /quit exits.')
    if args.demo:
        for line in ['Mia: [2008] Alice lives in Perth.',
                     'Mia: [2011] Alice is trusted by Lance.',
                     'Mia: [2015] Alice lives in Sydney, as far as I know.',
                     'Where does the person Lance trusts live?',
                     'Mia: [2018] I forget the street, but Alice lives in Sydney.',
                     'Where does the person Lance trusts live?',
                     'Jin: [2020] Alice lives in Hobart, per an anonymous tip.',
                     'Where does Alice live?',
                     'Jin: [2021] Alice lives in Hobart.',
                     'Where does Alice live?',
                     'Jin: [2022] I retract that Alice lives in Hobart.',
                     'Where does Alice live?', 'As of 2012, where does Alice live?',
                     'Mia: The teacher’s name is Alice.', 'What is Alice’s job?']:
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
        except (ValueError,KeyError,RuntimeError,OSError) as e:print('Check input.',e)
        except (EOFError,KeyboardInterrupt):break

if __name__=='__main__':main()
