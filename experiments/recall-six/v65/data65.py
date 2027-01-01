"""Build a local, filtered reply-only curriculum. No downloads, inference or raw text exports."""
import sys,re,json,random,hashlib,unicodedata,collections,argparse
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v64'))
from adapt import encode,pairs,development,sha,digest,tokenizer

FILES={
'english_foundation':('smoltalk_eng:everyday-conversations',),
'hf_clean_assistant_mega':('hf_clean:smoltalk_everyday','hf_clean:smol_magpie_ultra','hf_clean:ultrachat'),
'qwen4_v5_everyday_chat':('qwen4_v5:',),
'qwen4_v6_master_chat':('qwen4_v6:',),
'qwen4_v7_general_chat':('qwen4_v7:',),
'qwen4_v9_long_conv_rc':('qwen4_v9:chat',)}
BAN=re.compile(r'https?:|www[.]|[@<>\[\]{}]|[0-9]{4}|[\\]|(?:^|\s)[+]\d|\b(?:kill|suicid\w*|self.harm|nsfw|porn\w*|explicit|nudes?|sex\w*|murder|therap\w*|diagnos\w*|doctor|medical|cancer|medication|dose|abuse|drug\w*|bomb\w*|exploit\w*|bypass|hack\w*|weapon\w*|phish\w*|bitcoin|politic\w*|invest\w*|password|secret|login|address|credit.card|calendar|timer|escalat\w*|tool\w*|flow.run|mode|reminder|booking|booked|sent|email|assistant|bot|openai|gpt\w*|llm|qwen\w*|AI|chatgpt|as a model|smoltalk|softn|recall|nca|zipp|as an|training data|my name|your name|call me|i live|my number|i.ve saved|i.ll remember|tell me a joke)\b',re.I)
RESERVED=re.compile(r'\b(?:tomas|noemi|nuria|sona|bjorn|bjørn|asa|idil|zoe|dvorak|lucja|łucja|maite|eoghan|bookbinding|weaving|stargazing|sketching|chess|drumming|pottery|cycling)\b')
def norm(s):
    return ' '.join(re.sub('[^\\w ]',' ',''.join(c for c in unicodedata.normalize('NFD',s.casefold()) if not unicodedata.combining(c))).split())
def lines(f):
    with f.open(encoding='utf-8-sig') as stream:
        for l in stream:yield json.loads(l)
def decode(r):
    u=r.get('prompt','').partition('[USER]')[-1]
    if r.get('user_raw') and '[USER]' not in u:u=r['user_raw']
    msgs=[s.strip() for s in re.split(r'\[(?:USER|ASST)\]',u)]
    a=r.get('reply_raw') or r['target'].removesuffix(' [EOS]')
    if len(msgs)%2!=1 or not a.strip():return
    return list(zip(msgs[:-1:2],msgs[1:-1:2]))[-2:],msgs[-1],a.strip()
TOPICS={'garden':'plant a few seeds in a small pot','guitar':'play a slow chord change','baking':'test one small batch first','painting':'mix two colours on scrap paper','running':'start with a gentle walk','cooking':'taste the sauce as you cook','photography':'try a shot in natural light','writing':'write one sentence about today','bike':'check the tyres before riding','reading':'choose a short story','sewing':'try one seam on spare cloth','piano':'play the first bar slowly','drawing':'start with a simple outline','knitting':'practise a row on spare wool','singing':'hum the opening notes slowly','tennis':'practise a slow serve','swimming':'take one easy lap','dancing':'try a single step to a slow beat'}
def extra(rng,accent):
    p=rng.choice
    while True:
        if accent:
            a,b=rng.sample(['Iñés','María','Félix','Léon','François','José','Søren','Chloé','Sofía','Gaël','Anaïs','Béla','Róisín','Adrián Silva','Alizée','Niko','Mika','Lee','Evan','Mary','Shin'],2)
            x,y=rng.sample('Napier Albury Broome Townsville Toowoomba Cairns Auckland Hobart Melbourne Wellington Brisbane Perth'.split(),2)
            def one(x,y):
                msg=f'{a} lives in {x}. {b} lives in {y}.'
                return [(msg,'Okay.')],f'{a} lives in {x}.\nWhere does {a} live?',f'{a} lives in {x}.'
            yield [one(x,y),one(y,x)]
        else:
            topic,other=rng.sample(list(TOPICS),2)
            cue=p(['I spent the weekend on','I had a go at','I’ve been trying','I’m new to','Today I tried','I had a rough day with','A friend got me into'])
            h=[(f'{cue} {topic}.',p(['Got it.','Okay.','How was it?','Tell me more.']))]
            k=p(['listen','advise','ask','switch','acknowledge'])
            def act(k):
                q,a={
                 'listen':(p(['Please listen.','Just listen, thanks.','I need to vent.','Please just hear me out.','No questions, just listen.']),p(['I’m here. Take your time.','I hear you.','I’m listening.','Go ahead. I’m here.'])),
                 'advise':(p(['Give me one idea.',f'One suggestion for {topic}?','What could I try?','Can I have one tip?']),f'For {topic}, try this: {TOPICS[topic]}.'),
                 'ask':(p(['Ask me about it.',f'Ask me about {topic}.','Your turn to ask.']),p([f'What drew you to {topic}?',f'What do you like about {topic}?'])),
                 'switch':(p([f'Let’s talk about {other} instead.',f'Can we switch to {other}?']),f'Sure. What got you into {other}?'),
                 'acknowledge':(p(['I finally did it!','It worked!','That went really well.']),p(['Nice work!','That’s great to hear.','You did it!']))}[k]
                return h,'['+k+']\n'+q,a
            yield [act(k),act(p([a for a in ('listen','advise','ask','switch','acknowledge') if a!=k]))]
def build(root,legacy,reserved,out,seed=650271,tiny=False):
    out.mkdir(parents=True,exist_ok=False)
    held={norm(r['question']) for r in lines(reserved)}
    rng=random.Random(seed);deny=set();blocked=set();counter=collections.Counter()
    sources={};pools=collections.defaultdict(list)
    def exclude(f):
        for r in lines(f):
            if 'question' in r:deny.add(norm(r['question']))
            if 'ids' in r:blocked.add(sha(r['ids']))
    for f in [reserved,legacy/'challenge.jsonl',legacy/'legacy/v63.jsonl',legacy/'live/v64-v64.jsonl',legacy/'fresh/v64-v64.jsonl']:exclude(f)
    for f in ['test','valid','general_qa_eval','conv_eval']:
        for r in lines(root/(f+'.jsonl')):
            t=decode(r)
            if t:deny.add(norm(t[1]))
    dev=[(x,y,g) for g,(x,y),row in development(tiny,seed+31)]
    blocked.update(sha(x) for x,y,g in dev)
    seen=set()
    for file,sources_allowed in FILES.items():
        f=root/(file+'.jsonl');sources[file]=digest(f)
        for r in lines(f):
            counter['seen']+=1
            if r['split']!='train' or r['category']!='chat' or not r['source'].startswith(sources_allowed):counter['out_of_scope']+=1;continue
            row=decode(r)
            if not row:counter['format']+=1;continue
            h,q,a=row
            text=' '.join([s for pair in h for s in pair]+[q,a])
            if not (2<=len(q)<=185 and 5<=len(a)<=190 and len(text)<560 and a[-1] in '?!.…' and a.count('?')<=1 and not BAN.search(text) and not RESERVED.search(norm(text)) and re.search('[a-zA-Z]',q)):
                counter['quality']+=1;continue
            key=norm(q)
            if key in deny or key in seen or any(norm(s) in deny for s,_ in h):
                counter['held_or_duplicate']+=1;continue
            t=encode(row)
            if not t or sha(t[0]) in blocked or len(t[1])>64 or min(t[0])==0:
                counter['tokens']+=1;continue
            seen.add(key);pools[file].append((*t,'chat.'+file))
    chat=sum(pools.values(),[]);rng.shuffle(chat)
    # Independent prompt split for a small next-reply loss diagnostic.
    validation=chat[:32 if tiny else 384]
    blocked.update(sha(x) for x,y,g in validation)
    dev+=validation
    chosen=chat[len(validation):][:64 if tiny else 8192]
    assert len(chosen)>0
    rows=chosen.copy()
    for i,(g,n) in enumerate(dict(old=21000,entity=3600,story=6000,intent=3000,topic=5100,accent=1300).items()):
        stream=extra(rng,g=='accent') if g in ('topic','accent') else pairs(g,rng)
        for _ in range(24 if tiny else n):
            for attempt in range(500):
                pair=next(stream)
                duo=[encode(a) for a in pair]
                if any(not t or sha(t[0]) in blocked for t in duo):continue
                if any(RESERVED.search(norm(str(a[:2]))) or norm(a[1].split('\n')[-1]) in held for a in pair):continue
                rows.extend((*t,g) for t in duo);break
            else:raise ValueError(g)
    assert not {sha(x) for x,y,g in rows}&blocked
    report=dict(seed=seed,tiny=tiny,sources=sources,filter=dict(counter),eligible={k:len(v) for k,v in pools.items()},reserved=digest(reserved),legacy=digest(legacy/'challenge.jsonl'),tokenizer=tokenizer().get_vocab_size())
    for split,items in [('train',rows),('dev',dev)]:
        f=out/(split+'.jsonl')
        with f.open('w',encoding='utf8',newline='\n') as file:
            for row in items:file.write(json.dumps(row,separators=(',',':'))+'\n')
        report[split]=dict(rows=len(items),reply=sum(len(y) for x,y,g in items),tokens=sum(len(x)+len(y) for x,y,g in items),sha256=digest(f),
            groups=dict(collections.Counter(g for x,y,g in items)),supervised={k:sum(len(y) for x,y,g in items if g==k) for k in set(g for _,_,g in items)})
    (out/'data.json').write_text(json.dumps(report,indent=2,sort_keys=True)+'\n')
    print(report['filter'],report['eligible'],report['train'],flush=True)
if __name__=='__main__':
    cli=argparse.ArgumentParser()
    for k in ['root','legacy','reserved','out']:cli.add_argument('--'+k,required=True,type=Path)
    cli.add_argument('--tiny',action='store_true')
    args=cli.parse_args()
    build(**vars(args))
