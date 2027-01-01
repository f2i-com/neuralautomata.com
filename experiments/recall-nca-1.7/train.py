"""Regenerate the 1.7 role decoders on CPU with no evaluation data."""
import json
import torch
from torch import nn
from roles import features, examples, ROOT, VOCAB, np

def main():
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    rows=list(examples())
    x=torch.from_numpy(np.stack([features(t.split(),d>=2) for t,d,_ in rows]))
    d,r=torch.tensor([a[1:] for a in rows]).T
    (ROOT/'runs').mkdir(exist_ok=True)
    loss=nn.CrossEntropyLoss()
    for seed in range(6):
        torch.manual_seed(seed)
        m=nn.Sequential(nn.Linear(x.shape[1],48),nn.ReLU(),nn.Linear(48,7))
        opt=torch.optim.AdamW(m.parameters(),lr=.022)
        for step in range(180):
            z=m(x)
            cost=loss(z[:,:4],d)+loss(z[:,4:],r)
            opt.zero_grad()
            cost.backward()
            opt.step()
        z=m(x)
        correct=int(((z[:,:4].argmax(1)==d)&(z[:,4:].argmax(1)==r)).sum())
        print(seed,len(rows),correct,round(cost.item(),6),flush=True)
        data=dict(vocabulary=VOCAB,weights=[p.detach().numpy().astype(float).round(7).tolist() for p in m.parameters()],
                  seed=seed,train_count=len(rows),train_correct=correct)
        (ROOT/f'runs/roles-{seed}.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
if __name__=='__main__':main()
