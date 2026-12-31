"""Train Bloom's local colour transition and export a browser checkpoint."""
from pathlib import Path
from base64 import b64encode
from time import perf_counter
import json
import numpy as np
import torch
from torch import nn

HERE = Path(__file__).resolve().parent
SIZE = 65
PERIODS = [96, 48, 24, 12, 6, 3]
SEED = 802
WIDTH = 64
STEPS = 20000

def flower():
    # Vector construction integrated over each cell's area. The intermediate
    # layers are opaque; averaging their coverage gives premultiplied RGBA.
    sampling = 8
    d = (np.arange(SIZE*sampling) + .5)/sampling - SIZE/2
    x, y = np.meshgrid(d, d)
    r = np.hypot(x, y)
    theta = np.arctan2(y, x)
    canvas = np.zeros((*r.shape, 4))
    def paint(mask, colour):
        canvas[mask, :3] = np.broadcast_to(colour, (*r.shape, 3))[mask]
        canvas[mask, 3] = 255
    def mix(c1, c2, amount):
        f = np.clip(amount, 0, 1)[...,None]
        return np.array(c1)*(1-f) + np.array(c2)*f
    def sector(offset):
        return ((theta*8/np.pi+1-offset)%2) - 1
    def drop(angle, base, length, halfwidth):
        t = (r-base)/length
        edge = halfwidth*np.sin(np.pi*np.clip(t, 0, 1))**.8
        inside = (t>0) & (t<1) & (np.abs(angle) < edge)
        return t, edge - abs(angle), inside

    # Amethyst back petals and isolated sparks.
    b = sector(1)
    t, margin, ok = drop(b, 3, 20, .65)
    paint(ok, mix([54, 26, 152], [200, 80, 253], t - b*.6))
    paint(ok & (margin<.16), [194,137,255])
    paint((abs(b)*.39*r + abs(r-25)*.75 < 1.35), [255,173,40])

    # A ring of fluted blue petals with a turquoise outer lip.
    a = sector(0)
    t, margin, ok = drop(a, 5, 26, .64)
    paint(ok, mix([31,56,213], [0,231,215], t+.33*np.sign(a)))
    paint(ok & (margin<.10), mix([43,99,255], [107,255,234], t*1.5))
    paint(ok & (abs(a)*r*.39 < .56) & (t>.3), [169,255,241])
    paint(ok & (t<.76) & (abs(a)<.27), mix([12,18,75], [32,86,243], t))
    paint(ok & (t<.67) & (abs(a)*r*.39<.56), [96,224,255])

    # The small golden rosette and its dark inset.
    core = (r < 8.6 + 2.15*np.cos(8*theta))
    paint(core, mix([253,94,25], [255,238,84], (r-4.1)/6 + a*.48))
    paint(r<4.6, [86,35,157])
    paint(r<3.6, [255,164,29])
    paint(r<2.1, [255,252,188])
    return np.rint(canvas.reshape(SIZE,sampling,SIZE,sampling,4).mean((1,3))).astype('uint8')

def signal():
    # Exact solution of the transport rule on an undamaged grid. Used to
    # sample local transitions in training. Inference propagates the signal.
    d = np.arange(SIZE) - SIZE//2
    x, y = np.meshgrid(d,d)
    columns = []
    for period in PERIODS:
        for axis in (x,y):
            phase = axis*2*np.pi/period
            columns.extend((np.cos(phase), np.sin(phase)))
    return np.stack(columns,-1).reshape(SIZE*SIZE,-1)

def train():
    torch.manual_seed(SEED)
    device = torch.device('cuda:0' if torch.cuda.is_available() else 'cpu')
    if device.type=='cpu':
        torch.set_num_threads(4)
    target = flower()
    def tensor(a):
        return torch.as_tensor(a, device=device, dtype=torch.float32)
    state = tensor(target)/255
    mean = sum(state.roll(step, axis) for step in [-1,1] for axis in [0,1])/4
    state, mean = state.reshape(-1,4), mean.reshape(-1,4)
    cues = tensor(signal())
    net = nn.Sequential(nn.Linear(cues.shape[1]+8,WIDTH), nn.ReLU(),
                        nn.Linear(WIDTH,WIDTH), nn.ReLU(), nn.Linear(WIDTH,4)).to(device)
    optim = torch.optim.Adam(net.parameters(), lr=.0035)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(optim, STEPS, eta_min=.0001)
    # Allow the clamped decoder to return exactly zero on the empty field.
    desired = state - (state[:,3:] == 0)*.035
    n = len(cues)
    started = perf_counter()
    for i in range(STEPS):
        # Synthetic incomplete local states cover birth, fading, repair and
        # small off-target fluctuations. No backpropagation through time.
        u, v = torch.rand((2,n,1), device=device)
        noise = .22*torch.randn((2,n,4), device=device)
        prior = (state + noise[0]).clip(0,1) * (3*u-.75).clip(0,1)
        neighbours = (mean + noise[1]).clip(0,1) * (3*v-.35).clip(0,1)
        a, b = torch.rand((2,n,4), device=device)
        prior = torch.where(u>.82, a, prior)
        neighbours = torch.where(v>.84, b, neighbours)
        inputs = torch.cat((cues, prior, neighbours), dim=1)
        predicted = net(inputs)
        gain = .80 + .05*neighbours[:,3:]
        loss = (predicted - (gain*desired + (1-gain)*prior)).square().mean()
        optim.zero_grad(set_to_none=True)
        loss.backward()
        optim.step()
        sched.step()
        if i%750 == 0 or i+1==STEPS:
            print(i+1, float(loss.detach()), 'elapsed', round(perf_counter()-started,2), flush=True)
    layers = []
    for layer in net:
        if isinstance(layer,nn.Linear):
            layers.append(dict(weight=layer.weight.detach().cpu().numpy().T.astype(float).round(7).flatten().tolist(),
                               bias=layer.bias.detach().cpu().numpy().astype(float).round(7).tolist()))
    model = dict(size=SIZE, periods=PERIODS, layers=layers)
    (HERE/'model.mjs').write_text('// Generated by train.py\nexport const model = ' +
        json.dumps(model, separators=(',',':'))+';\n', encoding='utf-8')
    (HERE/'target.mjs').write_text('// Reference only, separate from the trained transition.\n' +
        "export const targetBytes = Uint8Array.from(atob('" + b64encode(target).decode() +
        "'), c => c.charCodeAt(0));\n",encoding='utf-8')

if __name__ == '__main__':
    train()
