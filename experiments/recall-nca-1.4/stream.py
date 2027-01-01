"""A live Recall NCA 1.4 session. Only the model and its two state tensors persist."""
from pathlib import Path
import torch
from model import ACTS, NAMES, VALUES, RELATIONS, load_model

DEFAULT=Path(__file__).resolve().parent/'runs/main/seed-1.pt'


def utterance(act,person,relation,value=None):
    a=ACTS.index(act)
    p=NAMES.index(person.title())
    r=RELATIONS.index(relation.lower())
    if a in (2,3,5):
        if value is not None:raise ValueError('Retractions and questions take no value')
        v=20
    elif value is None:
        raise ValueError('An object is required')
    elif r==0:
        v=16+VALUES[16:20].index(value.lower())
    else:
        v=NAMES.index(value.title())
    return [a,p,r,v]


class Memory:
    def __init__(self,checkpoint=DEFAULT,device='cpu'):
        self.net=load_model(checkpoint).to(device)
        self.reset()

    def reset(self):
        self.state=self.net.initial(1)

    @torch.inference_mode()
    def _send(self,act,person,relation,value=None):
        fields=utterance(act,person,relation,value)
        turn=self.net.keys.new_tensor([fields],dtype=torch.long)
        self.state=self.net.step(self.state,self.net.encode(turn))

    def report(self,source,person,relation,value):
        self._send(source.upper()+' says',person,relation,value)

    def retract(self,source,person,relation):
        self._send(source.upper()+' retracts',person,relation)

    def aside(self,kind,person,relation,value):
        if kind not in ('Maybe','Jokes','Chat'):raise ValueError('Use Maybe, Jokes or Chat')
        self._send(kind,person,relation,value)

    @torch.inference_mode()
    def wait(self,ticks):
        if type(ticks)!=int or ticks<0:raise ValueError('Expected a non-negative integer')
        for _ in range(ticks):
            self.state=self.net.step(self.state)

    @torch.inference_mode()
    def ask(self,person,relation):
        """Inject a real question and keep its resulting state, including six routing ticks."""
        self._send('Asks',person,relation)
        self.wait(6)
        return dict(zip(VALUES,self.net.output(self.state)[0].softmax(-1).tolist()))

    def answer(self,person,relation):
        probabilities=self.ask(person,relation)
        return max(probabilities,key=probabilities.get)


if __name__=='__main__':
    memory=Memory()
    memory.report('A','Will','trusts','Maya')
    memory.report('A','Will','helps','Luca')
    memory.report('B','Will','trusts','Bill')
    print(memory.answer('Will','trusts'))
    for _ in range(128):
        memory.aside('Maybe','Will','trusts','Tess')
    memory.retract('B','Will','trusts')
    print(memory.answer('Will','trusts'))
    print(memory.answer('Will','helps'))
