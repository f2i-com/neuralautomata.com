"""Build seed 1 with the same grammar as the Python reference implementation."""
from pathlib import Path
import json
from language import PAT,FORMS,TYPED
from dialogue import LIMIT,REASON
from previous.previous.export import convert

ROOT=Path(__file__).resolve().parent
def build():
    def read(k):return (ROOT/k).read_text(encoding='utf8')
    def regex(s):return convert(s).replace("\\'","'")
    js=read('previous/viewer/engine.js')
    cfg=dict(patterns={k:regex(v) for k,v in PAT.items()},forms=[[regex(r),k] for r,k in FORMS],
             typed=TYPED,reason=REASON,limit=LIMIT)
    extra='const config111='+json.dumps(cfg,separators=(',',':'))+';\n'+read('grammar.js')+'\n'
    boundary='  for(const [turn,input] of text.split'
    assert js.count(boundary)==js.count('function run(')==js.count('of run110(input,turn)')==1
    js=js.replace('of run110(input,turn)','of run111(input,turn)').replace(boundary,read('links.js')+'\n'+boundary)
    js=js.replace('function run(',extra+'function run(').replace('const base={answer:', 'const base={pendingLinks:[],answer:')
    js=js.replace('window.Recall110','window.Recall111')
    return js.encode('utf8')
if __name__=='__main__':(ROOT/'viewer/engine.js').write_bytes(build())
