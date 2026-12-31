"""Fit the excitation part of a recurrent local rule to separate maze rollouts."""
import json
from pathlib import Path
from subprocess import check_output

import torch
from torch import nn

here = Path(__file__).resolve().parent
pairs = json.loads(check_output(['node', 'survey.mjs', '--samples'], cwd=here))
torch.set_num_threads(1)
torch.manual_seed(251)
inputs = torch.tensor([[m >> k & 1 for k in range(8)] for m in range(256)], dtype=torch.float)
index = [m for m, _ in pairs]
expected = torch.tensor([[s] for _, s in pairs], dtype=torch.float)
net = nn.Sequential(nn.Linear(8, 8), nn.ReLU(), nn.Linear(8, 1))
optim = torch.optim.Adam(net.parameters(), lr=0.025)
criterion = nn.BCEWithLogitsLoss()
for _ in range(800):
    loss = criterion(net(inputs[index]), expected)
    optim.zero_grad()
    loss.backward()
    optim.step()

with torch.no_grad():
    prediction = net(inputs)
    assert torch.equal(prediction[index] > 0, expected.bool())
    print('Training neighbourhoods', len(index))
    print('All masks correct', ((prediction > 0) == (inputs.sum(1,keepdim=True)>=2)).sum().item(), 'of 256')
    print('Minimum absolute logit', prediction.abs().min().item())
    weights = {k: [round(v, 8) for v in p.flatten().tolist()] for k,p in net.named_parameters()}
    (here / 'weights.json').write_text(json.dumps(weights, indent=2)+'\n')
