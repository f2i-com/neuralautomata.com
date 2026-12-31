"""Regenerate native outputs and exact overlap flags for evaluation from saved weights."""
import base64
import json
import torch
from corpus import ROOT,tokenize
from train import Language,prompts

def load():
    meta,w=[json.loads(line.split('=',1)[1][:-1]) for line in
            (ROOT/'weights.mjs').read_text(encoding='utf8').splitlines()[1:]]
    vocab=meta['lex'].split(' ')
    net=Language(len(vocab))
    state=net.state_dict()
    for k,p in state.items():
        scale,encoded=w[k]
        raw=torch.frombuffer(bytearray(base64.b64decode(encoded)),dtype=torch.int8)
        state[k]=raw.float().reshape(p.shape)*scale
    net.load_state_dict(state)
    return meta,vocab,net.eval()


@torch.no_grad()
def run():
    torch.set_num_threads(2)
    meta,vocab,net=load()
    ids={word:i for i,word in enumerate(vocab)}
    rows,expected_vocab,_=prompts(meta['seed'],meta['steps']!=2900)
    assert vocab==expected_vocab
    inputs=set()
    answers=set()
    for prefix,reply in rows:
        inputs.add(tuple(prefix[len(prefix)-prefix[::-1].index('<u>'):-1]))
        answers.add(tuple(reply))
        # Also mark complete earlier replies occurring in a training prefix.
        start=None
        for i,w in enumerate(prefix):
            if w=='<a>':start=i+1
            if w=='<end>' and start is not None:
                answers.add(tuple(prefix[start:i+1]))
                start=None

    def generate(q,seed,prior=None):
        words=[]
        if prior:
            words=['<u>',*tokenize(prior[0])[-28:],'<a>',*prior[1][:-1],'<end>']
        words+=[ '<u>',*tokenize(q)[-28:],'<a>']
        prompt=[ids.get(w,1) for w in words[-38:]]
        tokens=[]; probabilities=[]
        rand=(seed*2654435761 & 0xffffffff) or 1234
        for _ in range(meta['response']):
            logits=net(torch.tensor([prompt+tokens]))[0,-1].double()
            scores,idx=(logits/.88).softmax(0).sort(descending=True,stable=True)
            n=int((scores.cumsum(0)<.92).sum())+1
            dist=scores[:n]/scores[:n].sum()
            rand^=rand<<13 & 0xffffffff;rand^=rand>>17;rand^=rand<<5 & 0xffffffff
            k=int((dist.cumsum(0)<(rand+.5)/4294967296).sum())
            tokens.append(int(idx[k]));probabilities.append(round(float(dist[k]),7))
            if vocab[tokens[-1]]=='<end>':break
        phrase=tuple(vocab[i] for i in tokens)
        return dict(q=q,seed=seed,prompt=prompt,ids=tokens,probabilities=probabilities,
                    newQuestion=tuple(tokenize(q)) not in inputs,newReply=phrase not in answers)

    probes=json.loads((ROOT/'probes.json').read_text(encoding='utf8'))
    scenarios=[]
    for q,criterion in probes['independent']:
        scenarios.append(dict(task='development',criterion=criterion,reply=generate(q,1)))
    for q,follow,criterion in probes['followups']:
        first=generate(q,1)
        answer=generate(follow,1,(q,[vocab[t] for t in first['ids']]))
        scenarios.append(dict(task='developmentFollow',criterion=criterion,first=first,reply=answer))
    for topic in probes['topics']:
        q=probes['request'].format(topic)
        for seed in (1,2,3):
            first=generate(q,seed)
            scenarios.append(dict(task='story',topic=topic,reply=first))
            if seed==1:
                answer=generate(probes['follow'],2,(q,[vocab[t] for t in first['ids']]))
                scenarios.append(dict(task='continuation',topic=topic,first=first,reply=answer))
    scenarios.append(dict(task='control',reply=generate(probes['follow'],2)))
    with (ROOT/'native.json').open('w',encoding='utf8',newline='\n') as out:
        out.write(json.dumps(scenarios,separators=(',',':'))+'\n')
    print(len(scenarios),'reference examples',len(answers),'unique target or contextual replies')
if __name__=='__main__':run()
