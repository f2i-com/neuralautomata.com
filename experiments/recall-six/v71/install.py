"""Bind only the full learned 7.1 export to the verified direct decoder."""
from pathlib import Path
import argparse,json,hashlib,shutil
ROOT=Path(__file__).resolve().parent
def digest(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def install(src,dest):
    spec=json.loads((src/'writer.json').read_text(encoding='utf8'))
    recipe=spec['recipe'];w=src/'recall.bin'
    assert recipe['arm']=='learned' and not recipe['smoke']
    assert spec['selection']['step']==recipe['steps']==spec['progress'][-1]['step']
    assert spec['progress'][-1]['mix']==1 and spec['scales']['changed']>0
    assert recipe['base']=='31ba0a125a9d12f6a804c665484a3bc9867c37c48470a372d8691327a789fba4'
    assert spec['progress'][-1]['tokens']==recipe['trainData']['train']['tokens']==400000000
    assert spec['progress'][-1]['targets']==recipe['trainData']['train']['supervised']
    assert spec['experimental'] and spec['format']=='trit-128' and spec['parameters']==249073920
    assert w.stat().st_size==62546944 and digest(w)==spec['sha256']
    for file,expected in recipe['source'].items():assert digest(ROOT/file)==expected,file
    spec['wasm']=digest(ROOT.parent/'v66/recall.wasm')
    assert spec['wasm']=='0318610ec9220d995face16ab7de18bd3c8fdb4d33d91399fc2f8cf5e8858097'
    if any((dest/f).exists() for f in ['recall.bin','writer.json']):raise FileExistsError('Install in a fresh staging directory')
    shutil.copyfile(w,dest/'recall.bin')
    (dest/'writer.json').write_text(json.dumps(spec,indent=2,sort_keys=True)+'\n',encoding='utf8',newline='\n')
    print(spec['sha256'],spec['wasm'])
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('source',type=Path)
    p.add_argument('--dest',type=Path,default=ROOT)
    a=p.parse_args();install(a.source,a.dest)
