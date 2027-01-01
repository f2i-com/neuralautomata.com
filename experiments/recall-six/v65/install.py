"""Validate then bind an explicit selected export to its local decoder."""
import argparse,json,hashlib,shutil
from pathlib import Path
def digest(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
cli=argparse.ArgumentParser()
cli.add_argument('source',type=Path)
cli.add_argument('edition',choices=['compact','large','ternary'])
cli.add_argument('--dest',type=Path,default=Path(__file__).resolve().parent)
cli.add_argument('--same-model',action='store_true',help='Allow binding a rebuilt decoder with identical model')
a=cli.parse_args()
target=a.dest if a.edition=='compact' else a.dest/a.edition
spec=json.loads((a.source/'writer.json').read_text())
kind,n,size,arm={'compact':('int8',49750400,50050848,'distilled'),'large':('q4-128',249073920,132449280,'large'),'ternary':('trit-128',249073920,62546944,'qat')}[a.edition]
model=a.source/'recall.bin'
assert spec.get('format','int8')==kind and spec['parameters']==n and spec['recipe']['arm']==arm
assert model.stat().st_size==size and digest(model)==spec['sha256']
assert not spec['recipe']['data']['tiny']
if a.edition!='compact':spec['wasm']=digest(target/'recall.wasm')
if (target/'recall.bin').exists():
    assert a.same_model and digest(target/'recall.bin')==spec['sha256'],'Install to a fresh staging directory'
else:shutil.copyfile(model,target/'recall.bin')
(target/'writer.json').write_text(json.dumps(spec,indent=2,sort_keys=True)+'\n',encoding='utf8',newline='\n')
print(a.edition,spec['sha256'],spec.get('wasm','original'))
