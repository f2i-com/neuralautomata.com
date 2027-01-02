"""Assemble the frozen passage worker used by both book readers."""
import base64,hashlib,json,struct
from pathlib import Path
ROOT=Path(__file__).resolve().parent
VIEW=ROOT/'viewer'
def b64(data):return base64.b64encode(data).decode('ascii')
def inline(f):
    text=(VIEW/f).read_text('utf8')
    if f not in ('weights.js','motion-weights.js','semantic-weights.js','event-weights.js','scope-weights.js','speech-weights.js'): return text
    prefix,data=text.split('=',1)
    obj=json.loads(data.strip().rstrip(';'))
    weights=obj['weights']
    for k,w in weights.items():weights[k]=b64(struct.pack('<%df'%len(w),*w))
    return prefix+'='+json.dumps(obj,separators=(',',':'))+';\n'+(
        "for(const [k,v] of Object.entries("+prefix+".weights)){const bytes=Uint8Array.from(atob(v),c=>c.charCodeAt(0));"+
        "const data=new DataView(bytes.buffer);"+prefix+".weights[k]=Float32Array.from({length:data.byteLength/4},(_,j)=>data.getFloat32(j*4,true))}\n")
def worker():
    files=['reader.js','saved.js','weights.js','order.js','motion-weights.js','motion.js','semantic-weights.js','semantic.js','walk.js','replies.js','event-weights.js','events.js','lessons.js','scope-weights.js','scope.js','attribution.js','speech-weights.js','discourse.js','worker.js']

    def source(f):
        if f=='events.js':return (ROOT/'kit'/f).read_text('utf8')
        if f=='discourse.js':
            text=(ROOT/'paths'/f).read_text('utf8')
            guard="if(op==='blocked'||op==='other')continue;"
            text=text.replace(guard,guard+"\n   if(!speakers.length&&!listeners.length)continue;")
            return text.replace('predict,readFrame,tokens,lexical};','predict,readFrame,tokens,lexical,reply};')+'\n;\n'+(ROOT/'reader/conversation.js').read_text('utf8')
        return inline(f)
    return '\n;\n'.join(source(f) for f in files).split("if(typeof module!=='undefined'&&module.exports)module.exports={createDispatch};")[0]
