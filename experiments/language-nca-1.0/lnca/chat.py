"""A local REPL for the portable learned decoder. No internet or corpus required."""
import argparse,torch
from .portable import portable
from .runtime import parse_action,parse_query,command
from .store import Store
from .tokens import I,WORDS,PERSON,SOURCE,VALUES
from .tasks import say,reply

class Chat:
    def __init__(self,reader,names,people,ticks=7):
        if not 1<=len(names)<=12 or not 1<=len(people)<=4:
            raise ValueError('Use 1–12 names and 1–4 sources')
        if len(set(x.casefold() for x in names))!=len(names) or any(not n.isalnum() or n.casefold() in {v.casefold() for v in VALUES} for n in names):
            raise ValueError('Choose distinct one-word names different from known values')
        if len(set(people))!=len(people):raise ValueError('Duplicate source')
        self.slots=dict(zip(names,['P7','P2']+[v for v in PERSON if v not in ('P7','P2')]))
        self.sources=dict(zip(people,SOURCE))
        self.pretty={v:k for k,v in {**self.slots}.items()}
        self.who={v:k for k,v in self.sources.items()}
        self.ticks=ticks
        self.r=reader
        self.clear()

    def clear(self):
        self.exact=Store()
        self.cells=torch.zeros(1,4,4,32,device=self.r.device)
    @torch.inference_mode()
    def send(self,line):
        left,sep,rest=line.partition(':')
        src=self.sources[left] if sep else 'S0'
        text=rest.strip() if sep else left.strip()
        act=self.r.interpret([(src,text,self.slots)])[0]
        display=lambda x:self.pretty.get(x,x)
        result=dict(action=' '.join(map(display,act)))
        write=parse_action(src,act)
        plan=parse_query(act)
        if write and '?' not in text:
            op,s,p,f,v=write
            if p not in self.pretty or v in PERSON and v not in self.pretty:
                return dict(**result,error='Unregistered slot. No edit.')
            h=self.r.m(self.r.tensor([command(write)]))[:,-1]
            state=self.r.m.step(self.cells,h,self.ticks)
            if op=='WRITE':self.exact.write(s,p,f,v)
            else:self.exact.retract(s,p,f)
            self.cells=state
            return dict(**result,change=self.who[s]+' · '+display(p)+' · '+f+' · '+display(v))
        if plan:
            a=self.exact.trace(*plan)
            b=self.r.trace(self.cells,[plan],self.ticks)[0]
            for k,trace,ids in zip(('exact','grid'),(a,b),self.r.draft([(t[-1]['person'],t[-1]['field'],t[-1]['value']) for t in (a,b)])):
                row=trace[-1]
                result[k]=' → '.join([display(trace[0]['person'])]+[display(t['value']) for t in trace])
                result[k+' draft']=self.r.c.string(ids,self.pretty)
                result[k+' checked']=reply(display(row['person']),row['field'],display(row['value']))
            result['sources']=[tuple(self.who[s] for s in row['sources']) for row in a]
            return result
        if act[0]=='REPLY':
            prefix=say(self.r.c,src,text,self.slots)+[I['REPLY']]
            ids=[]
            for _ in range(16):
                word=int(self.r.m.logits(self.r.m(self.r.tensor([prefix+ids]))[:,-1]).argmax())
                if word==I['STOP']:break
                ids.append(word)
            return dict(action='REPLY',draft=self.r.c.string(ids,self.pretty))
        return dict(**result,change='No edit. Please clarify the person and relation.')

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--names',nargs='+',default=['Lance','Alice','Orla','Vera','Dana','Otis'])
    p.add_argument('--sources',nargs='+',default=['Mia','Jin'])
    p.add_argument('--ticks',type=int,choices=[1,4,7,14],default=7)
    p.add_argument('--demo',action='store_true')
    opt=p.parse_args()
    torch.set_num_threads(2)
    r,data=portable()
    session=Chat(r,opt.names,opt.sources,opt.ticks)
    print(data['name'],'· registered',*opt.names,'· speakers',*opt.sources)
    print('One sentence at a time. Use /reset to clear both stores or /quit to finish.')
    print('Try “Mia: Lance trusts Alice.” and “Mia: Alice lives in Perth.”')
    demo=['Mia: Lance trusts Alice.','Mia: Alice lives in Perth.','Where does the person Lance trusts live?',
          'Mia: Alice lives in Hobart.','Where does the person Lance trusts live?','Who does Lance trust?']
    while True:
        try:
            if opt.demo:
                if not demo:break
                line=demo.pop(0)
                print('>',line)
            else:line=input('> ').strip()
            if line=='/quit':break
            if line=='/reset':
                session.clear()
                continue
            if not line:continue
            for k,v in session.send(line).items():print(k,'·',v)
        except (EOFError,KeyboardInterrupt):break
        except (KeyError,ValueError) as e:
            if opt.demo:raise
            print('Check your input and registered names.',e)

if __name__=='__main__':main()
