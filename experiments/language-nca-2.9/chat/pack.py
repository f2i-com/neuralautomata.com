"""Build the standalone conversation lab. All code, fonts and artwork are local."""
import base64
import hashlib
import json
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'book'))
from assemble import worker_source as book_source


def worker_source():
    book = book_source().rsplit("if(typeof module==='undefined'){",1)[0]+"\n})(globalThis);"
    names = ['vectors','continual','profiles','controller','store','policies','policy','learning']
    names += ['words','writer','intent-weights','intent','conversation','contrast-weights','contrast','composer-weights','composer','slots','conditions','context-weights','context','pair-weights','pair','meaning']
    return book+'\n;\n'+'\n;\n'.join((HERE/(x+'.js')).read_text('utf8') for x in names+['worker'])


HERE = Path(__file__).resolve().parent
OUT = HERE / 'Language NCA 2.9 Chat.html'


def assemble():
    html = (HERE / 'index.html').read_text(encoding='utf8')
    css = (HERE / 'style.css').read_text(encoding='utf8')
    app = (HERE / 'app.js').read_text(encoding='utf8')
    assets = HERE.parent / 'viewer' / 'assets'
    for name, mime in [('mark.svg','image/svg+xml'), ('plex.woff2','font/woff2'), ('geist.woff2','font/woff2')]:
        data = 'data:' + mime + ';base64,' + base64.b64encode((assets / name).read_bytes()).decode('ascii')
        css = css.replace('../viewer/assets/' + name, data)
        html = html.replace('../viewer/assets/' + name, data)
    worker = json.dumps(worker_source(),ensure_ascii=True).replace('</','<\\/')
    launch = ('window.createChatWorker=()=>{const url=URL.createObjectURL(new Blob([' + worker +
              '],{type:"text/javascript"}));try{return new Worker(url)}finally{URL.revokeObjectURL(url)}};')
    html = html.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>')
    html = html.replace('<script src="app.js"></script>','<script>'+launch+'\n'+app+'</script>')
    licenses = '\n'.join(p.read_text(encoding='utf8') for p in sorted(assets.glob('*.txt')))
    for name in ('NOTICE-2.9','NOTICE','LICENSE'):
        licenses += '\n'+(HERE.parent/name).read_text('utf8')
    html = html.replace('</body>','<!--\n'+licenses+'\n-->\n</body>')
    assert 'src="app.js"' not in html and '../viewer/assets/' not in html
    return html.encode()


if __name__ == '__main__':
    data=assemble()
    OUT.write_bytes(data)
    print(OUT.name,len(data),hashlib.sha256(data).hexdigest())
