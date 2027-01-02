"""Load the browser export from plain data. Does not require the corpus cache."""
import base64,json,subprocess
import numpy as np
import torch
from tokenizers import Tokenizer, models, pre_tokenizers, decoders
from .tokens import Codec,ROOT,WORDS,I
from .model import Model
from .runtime import Reader,demo

def portable():
    js=(ROOT/'viewer/weights.js').read_text(encoding='utf8').splitlines()[0].strip()
    data=json.loads(js.removeprefix('window.LNCA_DATA=').removesuffix(';'))
    assert data['words']==WORDS
    m=Model()
    m.load_state_dict({k:torch.from_numpy(np.frombuffer(base64.b64decode(data['weights'][k]),
                    dtype='<f4').copy().reshape(tuple(w.shape))) for k,w in m.state_dict().items()})
    t=Tokenizer(models.BPE(vocab=data['vocab'],merges=[tuple(v) for v in data['merges']]))
    t.pre_tokenizer=pre_tokenizers.ByteLevel(add_prefix_space=False)
    t.decoder=decoders.ByteLevel()
    return Reader(m.eval().requires_grad_(False),Codec(t)),data
