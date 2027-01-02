"""Portable lab and study. Large model runs, private rating key and raw traces stay outside git."""
from .schema import *
from zipfile import ZipFile,ZIP_DEFLATED,ZipInfo
import shutil,sys,stat
RESULT=ROOT/'results'
def archive():
    for file in ['manifest','selection','summary','smoke','streams','sizes-browser','browser-chromium','browser-firefox','browser-webkit','browser-chromium-source']:
        shutil.copyfile(RUN/(file+'.json'),RESULT/(file+'.json'))
    for key,filename in [('data/manifest','splits'),('pilot/10m-11/done','pilot')]:
        shutil.copyfile(RUN/(key+'.json'),RESULT/(filename+'.json'))
    for src in ['legacy-dev','legacy']:
        x=read(RUN/(src+'.json'))
        x.pop('traces',None)
        write(RESULT/(src+'.json'),x)
    from .report import render
    (ROOT/'study.html').write_text(render(RESULT/'manifest.json'),encoding='utf8',newline='\n')
def portable():
    for f in sorted(ROOT.rglob('*')):
        p=f.relative_to(ROOT)
        if p.parts[0] in ['runs','node_modules'] or '__pycache__' in p.parts:continue
        if p.parts[0]=='review' and f.name not in ('reviewer-1.html','reviewer-2.html','rubric.md','manifest.json'):continue
        if not f.is_file() or f.suffix in ('.pyc','.zip','.tmp') or f.name.startswith('.') or f.name=='checksums.sha256':continue
        yield p.as_posix(),f
def traces():
    for group in ('main','control','secondary','deployment'):
        for p in sorted((RUN/group).glob('*/*')):
            if p.name.endswith(('.gz','.json')) and p.name!='cache.json':yield p.relative_to(ROOT).as_posix(),p
    for p in [DATA/'dev.jsonl',DATA/'test.jsonl',RUN/'vocab.json',RUN/'data/manifest.json',RUN/'legacy-dev.json',RUN/'legacy.json']:
        yield p.relative_to(ROOT).as_posix(),p
def save(name,pairs):
    path=ROOT/(name+'.zip')
    with ZipFile(path,'w',ZIP_DEFLATED) as z:
        for rel,f in pairs:
            info=ZipInfo(rel,(2027,1,2,0,0,0))
            info.external_attr=0o100644<<16
            z.writestr(info,f.read_bytes(),compress_type=ZIP_DEFLATED,compresslevel=6)
    with ZipFile(path) as z:
        assert z.testzip() is None
        assert not any('coordinator-key' in x or 'blind-source' in x for x in z.namelist())
    print(name,path.stat().st_size,sha(path))
if __name__=='__main__':
    archive()
    manifest=ROOT/'checksums.sha256'
    manifest.write_text(''.join(sha(f)+'  '+rel+'\n' for rel,f in portable()),encoding='utf8',newline='\n')
    save('Language-NCA-2.0',[*portable(),(manifest.name,manifest)])
    if '--traces' in sys.argv:save('Language-NCA-2.0-traces',traces())
