"""Add the same comparison grammar to the seed 1 browser reader."""
from pathlib import Path
import json
from comparison import PAT, FORMS, VERB
from dialogue import REASONS
from previous.export import convert

ROOT=Path(__file__).resolve().parent
def build():
    def read(k):return (ROOT/k).read_text(encoding='utf8')
    js=read('previous/viewer/engine.js')
    config=dict(patterns={k:convert(v) for k,v in PAT.items()},
                rules=[[convert(p),*args] for p,*args in FORMS],verb=VERB,reasons=REASONS)
    extra='const config110='+json.dumps(config,separators=(',',':'))+';\n'+read('reference.js')+'\n'
    boundary='  for(const [turn,input] of text.split'
    assert js.count(boundary)==js.count('function run(')==js.count('of run19(input,turn)')==1
    js=js.replace('of run19(input,turn)','of run110(input,turn)').replace(boundary,read('route.js')+'\n'+boundary)
    js=js.replace('function run(',extra+'function run(')
    js=js.replace('window.Recall19','window.Recall110')
    return js.encode('utf8')
if __name__=='__main__':(ROOT/'viewer/engine.js').write_bytes(build())
