"""Fit the conversation planner and export a self-contained JS model."""
import argparse
import json
import math
import random
from collections import Counter
from pathlib import Path

import torch
from torch import nn
import torch.nn.functional as F
from corpus import generate, FIELDS

OUT = Path(__file__).resolve().parent
SEED, STEPS, BATCH = 4381, 4800, 192
CONTEXT, WIDTH, HEADS, HIDDEN, DEPTH = 40, 64, 4, 128, 4

class Block(nn.Module):
    def __init__(self):
        super().__init__()
        self.a = nn.LayerNorm(WIDTH)
        self.qkv = nn.Linear(WIDTH, 3 * WIDTH)
        self.mix = nn.Linear(WIDTH, WIDTH)
        self.b = nn.LayerNorm(WIDTH)
        self.expand = nn.Linear(WIDTH, HIDDEN)
        self.contract = nn.Linear(HIDDEN, WIDTH)

    def forward(self, x):
        n, t, _ = x.shape
        z = self.qkv(self.a(x)).reshape(n, t, 3, HEADS, WIDTH // HEADS)
        q, k, v = z.permute(2, 0, 3, 1, 4).unbind()
        attention = F.scaled_dot_product_attention(q, k, v, is_causal=True)
        x = x + self.mix(attention.transpose(1, 2).reshape(n, t, WIDTH))
        return x + self.contract(F.relu(self.expand(self.b(x))))


class Planner(nn.Module):
    def __init__(self, vocab):
        super().__init__()
        self.token = nn.Embedding(vocab, WIDTH)
        self.pos = nn.Embedding(CONTEXT, WIDTH)
        self.blocks = nn.ModuleList(Block() for _ in range(DEPTH))
        self.final = nn.LayerNorm(WIDTH)
        self.head = nn.Linear(WIDTH, vocab)
        nn.init.normal_(self.token.weight, std=.16)
        nn.init.normal_(self.pos.weight, std=.07)

    def forward(self, ids):
        x = self.token(ids) + self.pos.weight[:ids.shape[1]]
        for block in self.blocks:
            x = block(x)
        return self.head(self.final(x))



def samples(rows, vocab):
    # Inputs and next-token labels are padded only on the right.
    ids = {word:i for i,word in enumerate(vocab)}
    x = torch.zeros((len(rows), CONTEXT),dtype=torch.long)
    y = torch.full_like(x,-100)
    groups = {name:[] for name in ("read","write","limit","negative")}
    for i,(p,(out,g)) in enumerate(rows.items()):
        group = ["<q>",*p,"<plan>"]
        target = ["@"+k for k in out]+["<stop>"]
        n = len(group)+len(target)-1
        x[i,:n] = torch.tensor([ids[t] for t in group+target[:-1]])
        y[i,len(group)-1:n] = torch.tensor([ids[t] for t in target])
        groups[g].append(i)
    return x,y,groups

def fit(train, vocab, seed, device):
    torch.set_num_threads(2)
    torch.manual_seed(seed)
    model = Planner(len(vocab)).to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=.002, weight_decay=.01, fused=device=='cuda')
    x,y,g = samples(train,vocab)
    x,y = x.to(device),y.to(device)
    draws = []
    for group,n in zip(g.values(),(126,26,20,20)):
        draws.append(torch.tensor(group)[torch.randint(len(group),(STEPS,n))])
    batches = torch.cat(draws,dim=1).to(device)
    for i in range(STEPS):
        batch = batches[i]
        opt.param_groups[0]["lr"] = .002 * min(1., (i+1)/150) * (.54+.46*math.cos(math.pi*i/STEPS))
        with torch.autocast(device, dtype=torch.bfloat16, enabled=device=='cuda'):
            logits = model(x[batch])
            loss = F.cross_entropy(logits.flatten(0,1),y[batch].flatten())
        opt.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(),1.)
        opt.step()
        if (i+1)%400==0:
            print(f"step {i+1} loss {loss.item():.6f}",flush=True)
    return model.cpu().eval()

@torch.no_grad()
def check(model, vocab, dev):
    x,y,_ = samples(dev, vocab)
    prompts = (y==-100).int().argmin(1)+1
    ar = torch.arange(len(dev))
    x[torch.arange(CONTEXT).unsqueeze(0)>=prompts.unsqueeze(1)] = 0
    output = [[] for _ in dev]
    score = [1.]*len(dev)
    for i in range(7):
        probs,ids = model(x)[ar,prompts+i-1].softmax(-1).max(-1)
        x[ar,prompts+i]=ids
        for j,k in enumerate(ids.tolist()):
            if not output[j] or output[j][-1]!="<stop>":
                output[j].append(vocab[k])
                score[j]=min(score[j],probs[j].item())
    rows = []
    for (prompt,(target,family)),pred,p in zip(dev.items(),output,score):
        expected = ["@"+k for k in target]+["<stop>"]
        rows.append(dict(prompt=" ".join(prompt),family=family,expected=expected,predicted=pred,confidence=round(p,7)))
    print("Dev:",Counter((r["family"],r["predicted"]==r["expected"]) for r in rows))
    (OUT/"development.json").write_text(json.dumps(rows,indent=1)+"\n",encoding="utf8",newline="\n")

def main(seed,device):
    rows=generate(seed)
    selection = random.Random(998)
    dev = {}
    for family,n in zip(("read","write","limit","negative"),(512,64,96,96)):
        group = [k for k,(_,f) in rows.items() if f==family and (family!="write" or len(k)>5)]
        for p in selection.sample(group,n):
            dev[p]=rows.pop(p)
    vocab = ["<pad>","<q>","<plan>","<stop>"] + ["@"+k for k in ("read","write","correct","reject",*FIELDS)] + sorted({k for p in rows for k in p})
    print(device,len(rows),len(vocab),flush=True)
    model = fit(rows,vocab,seed,device)
    params = sum(p.numel() for p in model.parameters())
    print(params,"parameters")
    check(model,vocab,dev)
    meta = dict(seed=seed, steps=STEPS, parameters=params, width=WIDTH, hidden=HIDDEN,
                heads=HEADS, layers=DEPTH, context=CONTEXT, vocab=vocab, examples=len(rows))
    with (OUT / "weights.mjs").open("w",encoding="utf8",newline="\n") as f:
        f.write("// Generated by train.py. Flat tensors in row-major order.\n")
        f.write("export const config = "+json.dumps(meta)+";\nexport const weights = {\n")
        for key,tensor in model.state_dict().items():
            values = ",".join(f"{v:.8g}" for v in tensor.flatten().tolist())
            f.write(f'  "{key}":[{values}],\n')
        f.write("};\n")

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed",type=int,default=SEED)
    parser.add_argument("--device",choices=["cuda","cpu"],default="cuda" if torch.cuda.is_available() else "cpu")
    args=parser.parse_args()
    main(args.seed,args.device)
