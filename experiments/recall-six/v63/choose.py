"""Select quantised weights using development dialogue only.

Exact reply match is a reproducible training diagnostic. Multiple sensible
replies are possible. See the separate frozen probes for evaluation.
"""
from collections import defaultdict
import argparse
import json
from pathlib import Path

import torch
from adapt import HERE, OLD, Writer, ORDER, Packed, collate, digest, convert, PARENT, SEED, RELEASE
from lessons63 import generate

WEIGHTS = {'older':.4, 'dialogue':.2, 'language':.2, 'context':.2}
FRACTIONS = (.4, .55, .70, .85, 1.0)


def load(folder, device):
    name = json.loads((folder/'writer.json').read_text())['sha256']
    packed = Packed(device,folder/'recall.bin',name)
    params = [packed.emb,*[t for layer in packed.layers for t in layer],packed.final,packed.read]
    return packed.tok,dict(zip(ORDER,params,strict=True))


def development(tokenizer):
    buckets = defaultdict(list)
    def enc(t):
        return tokenizer.encode(t).ids
    for kind,history,q,a in generate('dev'):
        if kind.startswith(('prior/','proof/')):
            if kind.split('/')[-1] not in ('person','person_history','personal','field','link','reference',
                                            'path','update','roles','boolean','correction','change_subject'):
                continue
            group = 'older'
        elif kind in ('reword','paraphrase'):
            group = 'language'
        elif kind in ('recap','retained','revision','ellipsis'):
            group = 'context'
        else:
            group = 'dialogue'
        x,y = [1,*enc(q),2],[*enc(a),3]
        if len(x)>160 or len(y)>96:
            continue
        for user,reply in history[-12:][::-1]:
            pair=[1,*enc(user),2,*enc(reply),3]
            if len(pair)+len(x)>160:
                break
            x=pair+x
        buckets[group+'/'+kind].append((x,y))
    return buckets


@torch.inference_mode()
def score(net,groups,device):
    counts={}
    for key,rows in groups.items():
        passed=0
        for i in range(0,len(rows),96):
            batch=rows[i:i+96]
            x,b,t,y=[torch.from_numpy(d).to(device) for d in collate(batch)]
            pred=net(x,b,t).argmax(dim=-1)
            # A row passes only if every greedy choice matches through EOS.
            passed+=len(batch)-int(torch.unique(b[pred!=y]).numel())
        counts[key]=[passed,len(rows)]
    def macro(g):
        parts=[x/y for k,(x,y) in counts.items() if k.startswith(g+'/')]
        return sum(parts)/len(parts)
    rates={k:macro(k) for k in WEIGHTS}
    return dict(**rates,balanced=sum(w*rates[k] for k,w in WEIGHTS.items()),counts=counts)


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--input',type=Path,required=True)
    ap.add_argument('--out',type=Path,required=True)
    ap.add_argument('--device',default='cpu')
    args=ap.parse_args()
    root=args.out.resolve()
    if root in (args.input.resolve(),HERE,OLD,OLD.parent/'v61',RELEASE):
        raise ValueError('Use a separate output directory')
    root.mkdir(exist_ok=True,parents=True)
    torch.set_num_threads(4)
    torch.backends.cuda.matmul.allow_tf32=False
    device=torch.device(args.device)
    torch.manual_seed(SEED)
    tok,parent=load(OLD,device)
    _,adapted=load(args.input,device)
    record=json.loads((args.input/'writer.json').read_text())
    assert digest(OLD/'recall.bin')==PARENT==record['recipe']['base']
    assert record['recipe']['data']['train']['rows']>100000, 'Use a full run'
    for name,sha in record['recipe']['source'].items():
        assert digest(HERE/name)==sha, name
    groups=development(tok)
    net=Writer().to(device).eval()
    net.load_state_dict(parent)
    control=score(net,groups,device)
    scores=[]
    for fraction in FRACTIONS:
        state={k:torch.lerp(parent[k],adapted[k],fraction).cpu() for k in ORDER}
        path=root/f'fraction-{round(100*fraction)}.bin'
        # convert() updates state to the same dequantised matrices the player sees.
        convert(state,path)
        net.load_state_dict(state)
        row=dict(alpha=fraction,sha256=digest(path),**score(net,groups,device))
        scores.append(row)
        print({k:row[k] for k in ('alpha',*WEIGHTS,'balanced')},flush=True)
    best=max(scores,key=lambda s:s['balanced'])
    data=dict(parent=record['sha256'],source=digest(Path(__file__)),scores=scores,control=control,
              weights=WEIGHTS,selected=best['alpha'],criterion='Weighted development exact greedy match. Macro by task. Ties prefer less update.')
    if best['balanced']<=control['balanced']:
        raise ValueError('No candidate improved the development objective.')
    path=root/f"fraction-{round(100*best['alpha'])}.bin"
    (root/'recall.bin').write_bytes(path.read_bytes())
    (root/'writer.json').write_text(json.dumps(dict(record,sha256=best['sha256'],interpolation=data),indent=2)+'\n',encoding='utf8',newline='\n')
    print('Selected',best['alpha'],best['sha256'])

if __name__=='__main__':
    main()
