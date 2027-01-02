"""CPU-only utterance operator specialist. Its input excludes the claim and the question."""
import random,hashlib,json,time,re
from pathlib import Path
import torch
from torch import nn
from torch.nn.functional import cross_entropy
ROOT=Path(__file__).resolve().parent
forms={
 'utter':'said|says|say|spoke|spoke up|claimed|claims|declared|announced|observed|reported|reports|stated|mentioned|added|replied|explained|wrote|insisted|whispered|shouted|answered|maintained|recounted|remarked|argued|according to|made an announcement|made a statement|made a claim|broke the silence',
 'tell':'told|tells|informed|informs|told @|assured @|notified|briefed|reminded|explained to|said to|spoke to|whispered to|announced to|wrote to|confided in|reported to|mentioned to|shared with|warned|told both|repeated to|relayed to',
 'hear':'heard|hears|overheard|overhears|learned from|was told by|was told|were told|heard from|listened to|heard it from|found out from|learnt from|heard about|read in|was informed by|were informed by',
 'believe':'believes|believe|believed|accepts|accepted|trusts|trusted|is convinced|was convinced|agrees|agreed|thinks|thought|is sure|is certain|is confident|became convinced|is persuaded|was persuaded|supports the claim|takes it as true|accepted the report|no longer doubts|has come to believe',
 'doubt':'doubts|doubted|doubt|is unsure|is skeptical|is sceptical|was skeptical|is uncertain|is unconvinced|was doubtful|is doubtful|has doubts|questions|questioned|suspects|is not sure|is not convinced|expressed doubt|is dubious|has reservations about',
 'reject':'rejects|rejected|reject|disbelieves|refutes|denies|denied|does not believe|doesn t believe|did not believe|does not accept|refused to believe|dismissed|dismisses|called it false|considers it false|is convinced it is false',
 'suspend':'withdrew the claim|retracted|retracted the claim|takes it back|took it back|recanted|no longer believes|has no opinion|is undecided|remains undecided|withholds judgment|has not decided|changed their mind|withdrew support|has stopped believing|suspended judgment',
 'blocked':'did not say|never told|did not tell|has not spoken|might tell|planned to say|wanted to tell|was going to tell|would tell|did not hear|never heard|has not heard|had not heard|was about to say|denied saying|if|suppose|could say|never said|did not report',
 'other':'helped|planned to help|offered to help|went home|lived in|moved from|visited|arrived early|has been here|works|waited|watched|looked at|was there|ate|saw|took notes|sat quietly|was nearby|smiled|walked away|refused to help|went to|helped out|made dinner|did something'
}
labels=list(forms)
def features(t,w=768):
    row=[0.]*w
    for term in t.split():
        padded='^'+term+'$'
        for token in ['='+term]+[padded[i:i+n] for n in (2,3,4) for i in range(len(padded)+1-n)]:
            h=2166136261
            for c in token:h=((h^ord(c))*16777619)&0xffffffff
            row[h%w]+=1 if h&0x80000000 else -1
    return [max(-1.,min(1.,v)) for v in row]
def make(dev=False):
    out={}
    for i,l in enumerate(labels):
        for stem in forms[l].split('|'):
            for p in (['apparently','just','in private','earlier today'] if dev else ['','then','later','now','really','openly','publicly','first','finally','also','last','yesterday','quietly','still','eventually']):
                for tail in (['again','about this'] if dev else ['','that','it','the story']):
                    s=' '.join((p+' '+stem+' '+tail).split())
                    if s in out:assert i==out[s]
                    out[s]=i
    return out
def main():
    torch.set_num_threads(4)
    train=make();dev=make(True)
    assert not set(train).intersection(dev)
    x=torch.tensor([features(t) for t in train]);y=torch.tensor(list(train.values()))
    u=torch.tensor([features(t) for t in dev]);v=torch.tensor(list(dev.values()))
    for seed in [11,23,47]:
        start=time.perf_counter();torch.manual_seed(seed)
        m=nn.Sequential(nn.Linear(768,24),nn.Tanh(),nn.Linear(24,len(labels)))
        opt=torch.optim.AdamW(m.parameters(),lr=.007)
        for _ in range(600):
            ix=torch.randint(len(x),(128,))
            loss=cross_entropy(m(x[ix]),y[ix]);opt.zero_grad();loss.backward();opt.step()
        with torch.no_grad():
            z=m(u);conf,p=z.softmax(1).max(1)
            threshold=next((t for t in [.80,.85,.90,.925,.95,.975,.99] if (conf>=t).sum()>100 and (p[conf>=t]==v[conf>=t]).float().mean()>=.99),.99)
            result=dict(labels=labels,seed=seed,width=768,threshold=threshold,weights={k:w.flatten().tolist() for k,w in m.state_dict().items()})
            path=ROOT/('viewer/speech-weights.js' if seed==11 else 'results/speech-'+str(seed)+'.js')
            path.write_text('globalThis.SpeechWeights='+json.dumps(result,separators=(',',':'))+';\n',encoding='utf8',newline='\n')
            info=dict(steps=600,batch=128,seed=seed,device='cpu',parameters=sum(t.numel() for t in m.parameters()),train=len(x),dev=len(u),correct=int((p==v).sum()),
              threshold=threshold,accepted=int((conf>=threshold).sum()),accepted_correct=int(((conf>=threshold)&(p==v)).sum()),seconds=time.perf_counter()-start,
              source=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),sha256=hashlib.sha256(path.read_bytes()).hexdigest(),torch=str(torch.__version__))
            print(info,flush=True)
            info['checks']=[dict(input=s,logits=z[i].tolist()) for i,s in enumerate(dev) if i%49==0]
            (ROOT/f'results/fit-{seed}.json').write_text(json.dumps(info,indent=2)+'\n',encoding='utf8',newline='\n')
if __name__=='__main__':main()
