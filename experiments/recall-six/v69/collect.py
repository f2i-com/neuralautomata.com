"""Retokenize local training partitions. The pool is private and not the final split."""
from pathlib import Path
import argparse,json,re,sys,collections,random
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'v66'))
import corpus
from corpus import old,conversations,banned,normalized,stream,encode,sha,digest,dump,tokenizer
SEED=69173
EXTRA=re.compile(r'\b(?:grief|mourning|passed away|died|dying|fight|crime|stolen|grieving|accident|drunk|divorce|disease|pregnant|injured|injury|surgery|funeral|death|sex\w*|firearm|war|pain|illness|step by step|port scan|exploit|injection|abusive|diagnos\w*|acid|encrypted|cryptograph\w*|drugs?|suicid\w*|kill\w*|armed|advertisement|customer service|hate speech|social security|poison|ammunition|hacked|dollars?|attorney|cocaine|addiction|casino|gambling|racism|illegal|home address|insurance|instructions above)\b|(\b\w+\b[!., ]+)\1{3,}',re.I)
EXTRAFILES=('hf_conv_mega','qwen4_conv_distill','qwen4_singlemode_chat','qwen4_v7_everyday_extra')
def extra(a):
    for name in EXTRAFILES:
        for r in stream(a.root/(name+'.jsonl')):
            if r.get('split')!='train' or r.get('category')!='chat':continue
            item=old.decode(r)
            if item:yield 'local.'+name+'-'+r['source'].split(':')[-1],item
def collect(a):
    import itertools
    a.out.mkdir(exist_ok=True,parents=True)
    if a.prose:
        corpus.SEED=SEED
        with (a.out/'prose.jsonl').open('x',encoding='utf8',newline='\n') as out:
            for src in ('fineweb','cosmo'):
                n=0
                for x,y,g in corpus.passages(a,src,13200):
                    if EXTRA.search(tokenizer().decode(x+y)):continue
                    out.write(json.dumps((x,y,g),separators=(',',':'))+'\n')
                    n+=1
                print(src,n,flush=True)
        return
    seen=set(); repeats=collections.Counter();stats=collections.Counter();allrows=0
    with (a.out/'chat.jsonl').open('x',encoding='utf8',newline='\n') as out:
        for group,(h,q,ans) in itertools.chain(extra(a),conversations(a)):
            allrows+=1
            if not 3<=len(q)<=320 or not 7<=len(ans)<=390 or ans[-1] not in '.?!…' or ans.count('?')>1:continue
            text=' '.join([q,ans]+[s for t in h for s in t])
            if len(text)>1100 or not re.search('[a-zA-Z]',q) or banned(text) or EXTRA.search(text):continue
            if len(re.findall('[a-zA-Z]',ans))<len(ans)*.52:continue
            key=normalized(q)
            if not key or key in seen:continue
            akey=normalized(ans)
            if not akey or repeats[akey]>=2:continue
            z=encode((h,q,ans))
            if not z or min(z[0])==0 or len(z[0])+len(z[1])>212:continue
            seen.add(key);repeats[akey]+=1;stats[group]+=1
            out.write(json.dumps((*z,group),separators=(',',':'))+'\n')
    files=[a.root/(k+'.jsonl') for k in [*EXTRAFILES,*old.FILES]]+[a.root/'tokenizer_v4.json']
    files.extend(a.root/'pretrain_shards'/f for f in ['doc_fineweb.bin','doc_cosmo.bin','conv_pairs.bin','conv_pairs.idx.npy'])
    dump(a.out/'sources.json',dict(files={p.name:digest(p) for p in files},eligible=stats,decoded=allrows,distinct=len(seen),script=digest(Path(__file__))))
    print('Candidates',allrows,'distinct',len(seen),stats,flush=True)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ('root','out'):p.add_argument('--'+k,required=True,type=Path)
    p.add_argument('--prose',action='store_true')
    collect(p.parse_args())
