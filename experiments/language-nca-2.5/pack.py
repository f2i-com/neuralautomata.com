"""Pack the 2.5 offline reader and six FP32 neural heads."""
import base64,hashlib,json,struct
from pathlib import Path
ROOT=Path(__file__).resolve().parent
VIEW=ROOT/'viewer'
OUT=VIEW/'Language NCA 2.5.html'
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
def assemble():
    html=inline('index.html')
    style=inline('style.css')
    for f,t in [('mark.svg','image/svg+xml'),('plex.woff2','font/woff2'),('geist.woff2','font/woff2')]:
        data='data:'+t+';base64,'+b64((VIEW/'assets'/f).read_bytes())
        html=html.replace('assets/'+f,data);style=style.replace('assets/'+f,data)
    files=['reader.js','saved.js','weights.js','order.js','motion-weights.js','motion.js','semantic-weights.js','semantic.js','walk.js','replies.js','event-weights.js','events.js','lessons.js','scope-weights.js','scope.js','attribution.js','speech-weights.js','discourse.js','worker.js']
    js='\n;\n'.join(inline(f) for f in files)
    loader='window.createReadingWorker=()=>{const url=URL.createObjectURL(new Blob(['+json.dumps(js,ensure_ascii=True).replace('</','<\\/')+'],{type:"text/javascript"}));const worker=new Worker(url);URL.revokeObjectURL(url);return worker;};'
    licences='\n'.join(f.read_text(encoding='utf8') for f in sorted((VIEW/'assets').glob('*.txt')))
    html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+style+'</style>')
    html=html.replace('<script src="app.js"></script>','<script>'+loader+'\n'+inline('app.js')+'</script>')
    html=html.replace('</body>','<!--\n'+licences+'\n-->\n</body>')
    assert 'src="app.js"' not in html and 'window.createReadingWorker=' in html
    return html.encode()
if __name__=='__main__':
    data=assemble()
    OUT.write_bytes(data)
    print(OUT.name,len(data),hashlib.sha256(data).hexdigest())
