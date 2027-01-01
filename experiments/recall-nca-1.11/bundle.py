"""Create a portable study archive, verify links and compare every compressed file."""
import hashlib,re
from urllib.parse import unquote
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
from export import build
from viewer.pack import render,OUTPUT
from export import ROOT

OUT=ROOT/'Recall-NCA-1.11.zip'
TYPES={'.py','.js','.html','.css','.md','.csv','.npz','.json','.woff2','.svg','.txt','.png'}
DIRS={'previous','scored','holdout','results','viewer','chainblind','controllers','first_path','replication'}

def bundle():
    assert build()==(ROOT/'viewer/engine.js').read_bytes()
    assert render()==OUTPUT.read_bytes()
    files={}
    for f in sorted(ROOT.rglob('*')):
        local=f.relative_to(ROOT)
        if not f.is_file() or f.is_symlink() or any(k.startswith('.') or k=='__pycache__' for k in local.parts):continue
        if len(local.parts)>1 and local.parts[0] not in DIRS:continue
        if f.suffix.lower() not in TYPES:continue
        files[f]=local.as_posix()
    for page in files:
        if page.suffix!='.md':continue
        for link in re.findall(r'\]\(([^)]+)\)',page.read_text(encoding='utf8')):
            if link.startswith(('https://','http://')):continue
            dest=(page.parent/unquote(link.split('#')[0])).resolve()
            assert dest.is_relative_to(ROOT) and (dest.is_dir() or dest in files),(page,link)
    assert len([k for k in files if k.parent==ROOT/'previous/previous/runs'])==6
    manifest=''.join(hashlib.sha256(k.read_bytes()).hexdigest()+'  '+v+'\n' for k,v in files.items())
    temp=OUT.with_suffix('.tmp.zip')
    prefix='recall-nca-1.11/'
    with ZipFile(temp,'w') as z:
        for f,path in files.items():
            z.writestr(ZipInfo(prefix+path),f.read_bytes(),compress_type=ZIP_DEFLATED,compresslevel=9)
        z.writestr(ZipInfo(prefix+'SHA256SUMS'),manifest,compress_type=ZIP_DEFLATED,compresslevel=9)
    with ZipFile(temp) as z:
        assert z.testzip() is None
        for f,path in files.items():assert z.read(prefix+path)==f.read_bytes()
    temp.replace(OUT)
    print(len(files)+1,'verified entries,',OUT.stat().st_size,'bytes',hashlib.sha256(OUT.read_bytes()).hexdigest())

if __name__=='__main__':bundle()
