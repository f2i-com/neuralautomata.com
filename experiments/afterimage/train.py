"""Fit a local ternary rule. Synthetic summary states only. Requires PyTorch."""
import itertools
import json
from pathlib import Path
import torch
from torch import nn

torch.set_num_threads(1)
torch.manual_seed(41)
states = list(itertools.product(range(-1, 2), range(-4, 5), range(-4, 5)))
# Preserve a known sign. Otherwise consult returning copies, then nearby pixels.
def teacher(s, e, v):
    first = s or e or v
    return (first > 0) - (first < 0)

x = torch.tensor(states, dtype=torch.float)
y = torch.tensor([[teacher(*row)] for row in states], dtype=torch.float)
model = nn.Sequential(nn.Linear(3, 16), nn.ReLU(), nn.Linear(16, 1))
opt = torch.optim.Adam(model.parameters(), lr=.03)
for epoch in range(3001):
    prediction = model(x)
    error = torch.where(y == 0, prediction.abs(), torch.relu(1 - y * prediction))
    loss = error.square().mean()
    opt.zero_grad()
    loss.backward()
    opt.step()
    if epoch % 100 == 0 and error.max().item() < .3:
        break
with torch.no_grad():
    p = model(x)
    err = float(torch.where(y == 0, p.abs(), torch.relu(1 - y * p)).max())
    print(f"{len(states)} states, {epoch+1} iterations, max margin violation {err:.5f}")
    assert err < .4
    weights = {k: [round(v, 7) for v in p.flatten().tolist()] for k,p in model.named_parameters()}
    Path(__file__).with_name('rule.json').write_text(json.dumps(weights, indent=2)+'\n')
