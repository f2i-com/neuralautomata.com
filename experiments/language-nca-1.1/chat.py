"""Run the frozen statement reader, aligned planner and cellular memory on your own examples."""
import argparse
import torch
from lnca.tokens import PERSON,SOURCE,VALUES,ROOT
from lnca.cells import Grid
from lnca.planner import Planner,load_planner
from lnca.runtime import parse_action
from lnca.tasks import reply

DEFAULT_NAMES='Lance Alice Orla Rafi Edda Vera Dana Mara Otis'.split()
DEFAULT_SOURCES=['Mia','Jin']
QUESTION='Where does the person the person the person the person the person Lance trusts helps follows trusts helps live?'
DEMO=['Mia: Lance trusts Alice.','Mia: Alice helps Orla.','Mia: Orla follows Rafi.',
      'Jin: Rafi trusts Edda.','Jin: Edda helps Vera.','Mia: Vera lives in Perth.',QUESTION,
      'Mia: Correction, Vera lives in Hobart.',QUESTION,'Jin: Vera lives in Sydney.',QUESTION,
      'Jin: I retract that Vera lives in Sydney.',QUESTION]

class Session:
    def __init__(self,names=DEFAULT_NAMES,sources=DEFAULT_SOURCES):
        if not 1<=len(names)<=12 or not 1<=len(sources)<=4:raise ValueError('Use 1–12 names and 1–4 sources.')
        for group in (names,sources):
            if len(set(s.casefold() for s in group))!=len(group) or not all(s.isalnum() for s in group):
                raise ValueError('Use distinct one-word names.')
        if {x.casefold() for x in names}&{x.casefold() for x in VALUES}:
            raise ValueError('A name matches a reserved value.')
        self.registry=dict(zip(names,['P7','P2']+[x for x in PERSON if x not in ('P7','P2')]))
        self.sources=dict(zip(sources,SOURCE))
        self.display={v:k for k,v in list(self.registry.items())+list(self.sources.items())}
        self.writer=load_planner()
        self.planner=Planner(load_planner(ROOT/'weights/extended-11.npz'))
        self.grid=Grid()

    def send(self,line):
        name,sep,text=line.partition(':')
        if sep and name.strip() not in self.sources:raise ValueError('Unregistered source.')
        s=self.sources[name.strip()] if sep else 'S0'
        text=text.strip() if sep else line.strip()
        label=lambda x:self.display.get(x,x)
        if '?' in text:
            plan,tags=self.planner.infer([(text,self.registry)])[0]
            if not plan:return ['No valid read plan. Check the registered names and wording.']
            path=self.grid.trace(*plan)
            rows=[f"{i}. {label(t['person'])} · {t['field']} → {label(t['value'])}  " +
                  ', '.join(map(label,t['sources'])) for i,t in enumerate(path,1)]
            tail=path[-1]
            rows.append(reply(label(tail['person']),tail['field'],label(tail['value'])))
            return rows
        if not text:raise ValueError('Enter one sentence.')
        tokens=self.writer.interpret([(s,text,self.registry)])[0]
        op=parse_action(s,tokens)
        if not op:return ['No write. The statement reader emitted '+' '.join(map(label,tokens))]
        action,s,p,f,v=op
        if p not in self.display or (v in PERSON and v not in self.display):return ['Unregistered slot. No write.']
        if action=='WRITE':self.grid.write(s,p,f,v)
        else:self.grid.retract(s,p,f)
        return [' · '.join(map(label,op))]

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--names',nargs='+',default=DEFAULT_NAMES)
    p.add_argument('--sources',nargs='+',default=DEFAULT_SOURCES)
    p.add_argument('--demo',action='store_true')
    args=p.parse_args()
    torch.set_num_threads(2)
    session=Session(args.names,args.sources)
    print('Language NCA 1.1 · registered',*args.names,'· sources',*args.sources)
    print('Try “Mia: Lance trusts Alice.” and “Who does Lance trust?”')
    print('Use ? for questions. Check each interpreted write. /reset clears memory. /quit exits.')
    if args.demo:
        for line in DEMO:
            print('>',line)
            print(*session.send(line),sep='\n')
        return
    while True:
        try:
            line=input('> ').strip()
            if line=='/quit':break
            if line=='/reset':
                session.grid=Grid()
                continue
            if line:print(*session.send(line),sep='\n')
        except (ValueError,KeyError) as e:print('Check input.',e)
        except (EOFError,KeyboardInterrupt):break

if __name__=='__main__':main()
