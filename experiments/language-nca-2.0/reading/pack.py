"""Ship a worker and exactly one locally trained model, without remote assets."""
import json,base64,shutil,hashlib,sys
from .schema import *
VIEW=ROOT/'viewer'
OUT=VIEW/'Language NCA 2.0.html'
def encoded(p):return base64.b64encode(p.read_bytes()).decode('ascii')
def assemble(model):
    text=lambda f:(VIEW/f).read_text(encoding='utf8')
    html=text('index.html')
    style=text('style.css')
    for f,t in [('mark.svg','image/svg+xml'),('plex.woff2','font/woff2'),('geist.woff2','font/woff2')]:
        data='data:'+t+';base64,'+encoded(VIEW/'assets'/f)
        html=html.replace('assets/'+f,data);style=style.replace('assets/'+f,data)
    content={k:encoded(p) for k,p in [('kernels.wasm',VIEW/'kernels.wasm'),('model.bin',model)]}
    js='self.resources20='+json.dumps(content)+';\n'+'\n;\n'.join(text(f) for f in ['net.js','reader.js','logic.js','saved.js','presentation.js','worker.js'])
    loader='window.createReadingWorker=()=>{const url=URL.createObjectURL(new Blob(['+json.dumps(js,ensure_ascii=True).replace('</','<\\/')+'],{type:"text/javascript"}));const worker=new Worker(url);URL.revokeObjectURL(url);return worker;};'
    licences='\n'.join(f.read_text(encoding='utf8') for f in sorted((VIEW/'assets').glob('*.txt')))
    html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+style+'</style>')
    html=html.replace('<script src="app.js"></script>','<script>'+loader+'\n'+text('app.js')+'</script>')
    html=html.replace('</body>','<!--\n'+licences+'\n-->\n</body>')
    assert 'src="app.js"' not in html
    return html.encode()
def build(size='5m',precision='int8'):
    source=RUN/'main'/f'{size}-11'/f'{precision}.bin'
    shutil.copyfile(source,VIEW/'model.bin')
    OUT.write_bytes(assemble(source))
    print(size,precision,OUT.stat().st_size,sha(OUT))
if __name__=='__main__':build(*sys.argv[1:])
