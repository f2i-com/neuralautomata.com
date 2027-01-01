"""Load the browser export from plain data. Does not require the corpus cache."""
import base64,json,subprocess
import numpy as np
import torch
from tokenizers import Tokenizer, models, pre_tokenizers, decoders
from .tokens import Codec,ROOT,WORDS,I
from .model import Model
from .runtime import Reader,demo

def portable():
    js=(ROOT/'viewer/weights.js').read_text(encoding='utf8').strip()
    data=json.loads(js.removeprefix('window.LNCA_DATA=').removesuffix(';'))
    assert data['words']==WORDS
    m=Model()
    m.load_state_dict({k:torch.from_numpy(np.frombuffer(base64.b64decode(data['weights'][k]),
                    dtype='<f4').copy().reshape(tuple(w.shape))) for k,w in m.state_dict().items()})
    t=Tokenizer(models.BPE(vocab=data['vocab'],merges=[tuple(v) for v in data['merges']]))
    t.pre_tokenizer=pre_tokenizers.ByteLevel(add_prefix_space=False)
    t.decoder=decoders.ByteLevel()
    return Reader(m.eval().requires_grad_(False),Codec(t)),data

def parity():
    torch.set_num_threads(2)
    r,data=portable()
    payload=subprocess.check_output(['node','-e',"""
    global.window=global; require('./viewer/weights.js'); require('./viewer/engine.js');
    const all=[];
    for(const ticks of [1,4,7,14])for(const [city,disputed] of [['Perth',false],['Hobart',false],[null,false],['Perth',true]]){
      const x=LNCA.run({ticks,city,disputed});all.push([ticks,city,disputed,x]);
    }
    console.log(JSON.stringify([all,LNCA.encode('Where does Maël live? 1993 😃 <READ> Hobart.',{})]));
    """],cwd=ROOT)
    results,ids=json.loads(payload)
    assert ids==r.c.text('Where does Maël live? 1993 😃 <READ> Hobart.')
    peak=0
    total=0
    for ticks,city,disputed,js in results:
        reference=demo(r,city,disputed,ticks)
        assert reference['commands']==js['commands'] and reference['plan']==js['query']
        for k in ['grid','exact']:
            ref=reference[k]
            inv={'P7':'Lance','P2':'Alice','S0':'Mia','S1':'Jin'}
            assert [{key:([inv.get(s,s) for s in value] if key=='sources' else inv.get(value,value)) for key,value in step.items()}
                    for step in ref]==js[k]['trace']
            if ref:
                item=ref[-1]
                row=[item['person'],item['field'],item['value']]
                draft=r.c.string(r.draft([row])[0],inv)
                assert draft==js[k]['draft'],(draft,js[k]['draft'])
        frame=np.array(reference['frames'])
        diff=float(np.abs(frame-np.asarray(js['grid']['frames']).reshape(frame.shape)).max())
        peak=max(peak,diff);total+=len(frame)
    assert peak<.001,peak
    print('Browser / Python parity',data['name'],len(results),'cases',total,'ticks, max channel error',peak)
    return dict(name=data['name'],cases=len(results),frames=total,max_error=peak,threshold=.001)
