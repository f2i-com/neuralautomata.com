"""Read-only questions over one ongoing Recall NCA grid.

This interface keeps only the tensors and the network between calls. The caller
specifies whether an utterance is a fact or a question. It is not a parser.
"""
from pathlib import Path
import torch
from model import LIKES, COLOURS, NAMES, Grid, load_model

DEFAULT=Path(__file__).resolve().parent/'runs/retention/seed-1.pt'


class Memory:
    def __init__(self,checkpoint=DEFAULT,device='cpu'):
        self.net=load_model(checkpoint).to(device)
        if not isinstance(self.net,Grid):
            raise ValueError('Expected a 1.3 checkpoint')
        self.reset()

    def reset(self):
        self.state=self.net.initial(1)

    def step(self,state,word):
        token=None if word is None else self.net.vocab.new_tensor([word],dtype=torch.long)
        return self.net.step(state,token)

    @torch.inference_mode()
    def tell(self,person,colour):
        ids=NAMES.index(person.title()),LIKES,16+COLOURS.index(colour.lower())
        for i in ids:
            self.state=self.step(self.state,i)

    @torch.inference_mode()
    def wait(self,ticks):
        if not isinstance(ticks,int) or ticks<0:
            raise ValueError('Expected a nonnegative integer')
        for _ in range(ticks):
            self.state=self.step(self.state,None)

    @torch.inference_mode()
    def ask(self,person,*,advance=True):
        """Return probabilities. A query costs nine silent ticks on the main grid
        unless advance=False requests a pure snapshot. Only ask about people
        already introduced. This task has no 'unknown' target.
        """
        probe=tuple(t.clone() for t in self.state)
        for i in [NAMES.index(person.title()),LIKES]+[None]*7:
            probe=self.step(probe,i)
        p=self.net.read(probe).softmax(-1)[0]
        if advance:
            self.wait(9)
        return dict(zip(COLOURS,p.tolist()))


if __name__=='__main__':
    memory=Memory()
    memory.tell('Will','red')
    memory.tell('Bill','blue')
    memory.tell('Maya','gold')
    print('Will before',memory.ask('Will'))
    memory.tell('Will','green')
    memory.wait(24)
    for person in ['Will','Bill','Maya']:
        print(person,memory.ask(person))
