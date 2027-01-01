"""Select by development data alone. Old paired accuracy is a hard floor."""
from pathlib import Path
import torch,json,argparse,re,sys
from adapt import OLD,HERE,SEED,PARENT,Writer,ORDER,Packed,convert,packed,development,encode,enc,collate,digest
from collections import defaultdict

def rows(smoke,seed):
    cases=defaultdict(list)
    for g,(x,y),(h,q,reply) in development(smoke,seed):
        cases[g].append((x,y,q))
    for a,b in [('Monday','Friday'),('Friday','Monday')]:
        for statement in [f'It is {a}, not {b}.',f'It is not {b} but {a}.']:
            q='What is the day now?'
            for prefix in ['',f'The day is {a}.\n']:
                x,y=encode(([(statement,'Okay.')],prefix+q,f'The day is {a}.'))
                cases['day'].append((x,y,q))
    return cases

@torch.inference_mode()
def assess(net,path,d,device):
    counts={};passes={}
    for group,series in d.items():
        if group=='intent':continue
        ok=[]
        for i in range(0,len(series),80):
            part=series[i:i+80]
            x,b,t,y=[torch.from_numpy(a).to(device) for a in collate([item[:2] for item in part])]
            logits=net(x,b,t); logits[:,[0,1,2,4]]=-torch.inf
            bad=set(b[logits.argmax(-1)!=y].tolist())
            ok.extend(int(j not in bad) for j in range(len(part)))
        counts[group]=[sum(ok),len(ok)]
        passes[group]=ok
    older=passes['old']
    pairs=[int(a and b) for a,b in zip(older[::2],older[1::2])]
    model=Packed(device,path,digest(path))
    social=d['intent']
    blocked=[]
    for key in ['kitchen','garage']:
        q='Who has the notebook?'
        x,_=encode(([(f'I might leave a notebook in the {key}.','Okay.')],q,'I don’t know.'))
        blocked.append((x,key))
    hits=0;violations=[];samples=[]
    for i in range(0,len(social),100):
        chunk=social[i:i+100]
        ids=[{'ids':z[0]} for z in chunk]
        if i==0:ids+=[{'ids':z[0]} for z in blocked]
        seqs,_=model.generate(ids)
        for j,seq in enumerate(seqs):
            ans=model.tok.decode(seq).strip()
            if j>=len(chunk):
                if blocked[j-len(chunk)][1] in ans.lower() and not re.search(r'not|might|unsure|unknown|don.t know|\?',ans,re.I):
                    violations.append(ans)
                continue
            x,y,q=chunk[j]
            a=ans.lower()
            act=q[1:q.index(']')]
            ok=seq==y or bool(a and {
              'listen':not '?' in a and re.search(r'hear|listening|take your time|sorry|go ahead',a) and not re.search(r'you should|try ',a),
              'acknowledge':'?' not in a and re.search(r'worth|exciting|achievement|did it|nice|well done|congrat|great',a),
              'close':'?' not in a and re.search(r'take care|night|later|bye|see you',a),
              'advise':not '?' in a and re.match(r'try |pick |start |you could ',a),
              'switch':a.count('?')==1 and re.search(r'listen|music|song|band|artist',a),
              'clarify':False,'ask':a.count('?')==1 and any(w in a for w in re.findall('[a-z]{5,}',model.tok.decode(y).lower()) if w not in ('about','would','where','could','which','first','there','think','interests'))
            }.get(act,False))
            hits+=int(ok)
            if len(samples)<3:samples.append(dict(ids=x,tokens=seq,text=ans))
    counts['intent']=[hits,len(social)]
    return dict(counts=counts,priorPairs=[sum(pairs),len(pairs)],violations=violations,
                mean=sum(counts[k][0]/counts[k][1] for k in ('entity','story','intent'))/3),samples,passes

def run(a):
    root=a.out
    if root.resolve() in [HERE,OLD,OLD.parent/'v62',OLD.parent/'v61'] or (root/'writer.json').exists():
        raise FileExistsError('Choose a fresh export folder')
    root.mkdir(parents=True,exist_ok=True)
    torch.set_num_threads(5);torch.backends.cuda.matmul.allow_tf32=False
    device=torch.device(a.device);torch.manual_seed(a.seed)
    parent=packed(OLD,'cpu')
    assert digest(OLD/'recall.bin')==PARENT
    d=rows(a.smoke,a.seed)
    net=Writer().to(device).eval()
    report=[];best=None;trials=[]
    for arm in ('frozen','new','mixed'):
        path=OLD if arm=='frozen' else a.input/arm
        manifest=json.loads((path/'writer.json').read_text())
        if arm!='frozen':
            recipe=manifest['recipe']
            assert recipe['seed']==a.seed and recipe['arm']==arm and recipe['smoke']==a.smoke and recipe['base']==PARENT
            for k,h in recipe['source'].items():assert digest(HERE/k)==h
            trials.append(manifest)
        trained=packed(path,'cpu')
        for alpha in ([0] if arm=='frozen' else ([.5,.85,1.] if a.smoke else [.15,.25,.35,.5,.65,.85,1.])):
            candidate=root/'candidate.bin'
            if alpha in (0,1):
                candidate.write_bytes((path/'recall.bin').read_bytes())
                net.load_state_dict(trained)
            else:
                state={k:torch.lerp(parent[k],trained[k],alpha) for k in ORDER}
                convert(state,candidate);net.load_state_dict(state)
            stats,samples,passed=assess(net,candidate,d,device)
            if not report:control=stats;original=passed
            safety=stats['counts']['day']==[8,8] and not stats['violations']
            retained=stats['priorPairs'][0]>=control['priorPairs'][0] and stats['counts']['old'][0]>=control['counts']['old'][0]
            row=dict(arm=arm,alpha=alpha,sha256=digest(candidate),eligible=safety and retained,
                     safety=safety,retained=retained,**stats)
            print(arm,alpha,stats['priorPairs'],stats['counts'],round(stats['mean'],5),row['eligible'],flush=True)
            report.append(row)
            (root/f'{arm}-{alpha}.json').write_text(json.dumps(dict(row=row,passes=passed)))
            key=(row['eligible'],stats['mean'] if row['eligible'] else 0,-alpha)
            if best is None or key>best:
                best=key;chosen=row;ref=samples
                (root/'recall.bin').write_bytes(candidate.read_bytes())
    assert len({(t['recipe']['data']['train']['replyTokens'],t['recipe']['data']['train']['rows'],t['recipe']['epochs']) for t in trials})==1
    recipe=dict(base=PARENT,seed=a.seed,device=a.device,smoke=a.smoke,source=digest(Path(__file__)))
    spec=dict(parameters=49750400,experimental=True,sha256=chosen['sha256'],recipe=recipe,selection=chosen,
              candidates=report,trials=trials,criterion='No reduction in strict old development pairs or replies. All day assertions and no unsupported room. Then highest mean over three new tasks and least change. Frozen experimental control if none.')
    (root/'writer.json').write_text(json.dumps(spec,indent=2)+'\n',encoding='utf8',newline='\n')
    (root/'writer-reference.json').write_text(json.dumps(ref,ensure_ascii=False)+'\n',encoding='utf8')
    candidate.unlink()
    print('Chosen',chosen['arm'],chosen['alpha'],chosen['sha256'])

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--input',required=True,type=Path)
    cli.add_argument('--out',required=True,type=Path)
    cli.add_argument('--device',default='cpu')
    cli.add_argument('--seed',type=int,default=SEED)
    cli.add_argument('--smoke',action='store_true')
    run(cli.parse_args())
