"""Compare an independently supplied conversational check with the training transcript."""
import json
from train import prompts,tokenize,ROOT

rows,vocab,_=prompts(65043)
all_user=set()
for prefix,reply in rows:
    start=None
    for i,w in enumerate(prefix):
        if w=='<u>':start=i+1
        if w=='<a>' and start is not None:
            all_user.add(tuple(prefix[start:i]))
            start=None
tests=json.loads((ROOT.parent/'adapting/fresh-results.json').read_text(encoding='utf-8-sig'))
known=set(vocab)

def encode(words):
    return tuple(w if w in known else '<unk>' for w in words[-38:])

train={encode(prefix) for prefix,_ in rows}
print('Unique user messages in training',len(all_user))
for t in tests:
    words=tuple(tokenize(t['prompt']))
    prefix=[]
    for turn in t['history'][-4:]:
        prefix.extend(['<u>',*tokenize(turn['user'])[-28:],'<a>',*tokenize(turn['reply'])[:33],'<end>'])
    prefix.extend(['<u>',*words[-28:],'<a>'])
    print(t['topic'],'user message seen',words in all_user,'full prompt seen',encode(prefix) in train)
