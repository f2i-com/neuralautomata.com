"""Package the study after checking its browser build and all internal documentation links."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib
import re
from urllib.parse import unquote
from export import build
from viewer.pack import render,OUTPUT

ROOT=Path(__file__).resolve().parent
OUT=ROOT/'Recall-NCA-1.6.zip'
PARTS={'runs','viewer','heldout','finalpanel','frozen','transition','results'}


def bundle():
    assert build()==(ROOT/'viewer/engine.js').read_bytes()
    assert render()==OUTPUT.read_bytes()
    files={}
    for f in sorted(ROOT.rglob('*')):
        local=f.relative_to(ROOT)
        if not f.is_file() or any(k.startswith('.') or k=='__pycache__' for k in local.parts):continue
        if len(local.parts)>1 and local.parts[0] not in PARTS:continue
        if len(local.parts)==1 and f.suffix.lower() not in ('.py','.js','.md'):continue
        if f.suffix.lower() not in ('.py','.js','.html','.css','.md','.csv','.npz','.json','.woff2','.svg','.txt','.png'):continue
        files[f]=local.as_posix()
    for page in files:
        if page.suffix!='.md':continue
        for link in re.findall(r'\]\(([^)]+)\)',page.read_text(encoding='utf8')):
            if link.startswith(('https://','http://')):continue
            dest=(page.parent/unquote(link.split('#')[0])).resolve()
            assert dest.is_relative_to(ROOT) and (dest.is_dir() or dest in files),(page,link)
    assert len([k for k in files if k.parent==ROOT/'runs'])==6
    manifest=''.join(hashlib.sha256(k.read_bytes()).hexdigest()+'  '+v+'\n' for k,v in files.items())
    temp=OUT.with_suffix('.tmp.zip')
    prefix='recall-nca-1.6/'
    with ZipFile(temp,'w',ZIP_DEFLATED,compresslevel=9) as z:
        for f,path in files.items():z.write(f,prefix+path)
        z.writestr(prefix+'SHA256SUMS',manifest)
    with ZipFile(temp) as z:
        assert z.testzip() is None
        for f,path in files.items():assert z.read(prefix+path)==f.read_bytes()
    temp.replace(OUT)
    print(len(files)+1,'verified entries,',OUT.stat().st_size,'bytes')


if __name__=='__main__':bundle()
