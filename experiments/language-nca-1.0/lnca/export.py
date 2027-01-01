"""Portable FP32 weights with the original byte-level BPE and no optimiser state."""
import base64,json,subprocess
from .tokens import ROOT,WORDS,GROUPS,PERSON,FIELDS
from .runtime import load
from .train import digest

def export(folder,summary=()):
    model=load(folder)
    if model.size!='1M':raise ValueError('The browser implementation supports only the 1M layout')
    tok=ROOT/'data/cache/tokenizer.json'
    cfg=json.loads((folder/'complete.json').read_text())
    assert digest(tok)==cfg['config']['tokenizer']
    bpe=json.loads(tok.read_text(encoding='utf8'))['model']
    metadata=dict(name=folder.name,frozen=cfg['freeze'],words=WORDS,people=PERSON,fields=FIELDS,groups=GROUPS,
                  vocab=bpe['vocab'],merges=bpe['merges'],summary=summary,
                  weights={k:base64.b64encode(t.numpy().astype('<f4').tobytes()).decode('ascii') for k,t in model.state_dict().items()})
    path=ROOT/'viewer/weights.js'
    path.write_text('window.LNCA_DATA='+json.dumps(metadata,separators=(',',':'))+';\n',encoding='utf8')
    if (path.parent/'engine.js').exists():
        subprocess.run(['node','viewer/build.mjs'],cwd=ROOT,check=True)
    return path
