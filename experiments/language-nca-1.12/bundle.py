"""Create a deterministic, network-free copy of the study, excluding all corpus and training caches."""
import hashlib,json,zipfile,re
from pathlib import Path
from urllib.parse import unquote
ROOT=Path(__file__).resolve().parent
ZIP=ROOT/'Language-NCA-1.12.zip'
def build():
    files={}
    for f in sorted(ROOT.rglob('*')):
        key=f.relative_to(ROOT)
        if any(k.startswith('.') or k in ('runs','__pycache__','cache','node_modules') for k in key.parts):continue
        if not f.is_file() or f.is_symlink():continue
        if f.name=='SHA256SUMS' or f.suffix in ('.zip','.tmp','.pyc'):continue
        assert f.suffix in {'.txt','.md','.py','.mjs','.cjs','.js','.png','.jsonl','.gz','.html','.csv','.json','.css','.woff2','.svg','.npz','.sha256'},f
        if f.suffix=='.json':
            obj=json.loads(f.read_bytes())
            if isinstance(obj,dict) and obj.get('format') in ('lnca-chat-1.8','lnca-xdb-1.8'):
                raise ValueError('Keep chat files and XDB exports outside the study directory.')
        files[f]=key.as_posix()
    for f in files:
        if f.suffix!='.md':continue
        for link in re.findall(r'\]\(([^)]+)\)',f.read_text(encoding='utf8')):
            if link.startswith(('https://','http://')):continue
            dest=(f.parent/unquote(link.split('#')[0])).resolve()
            if dest.is_relative_to(ROOT):assert dest in files or dest.is_dir(),(f,link)
    hashes=''.join(hashlib.sha256(f.read_bytes()).hexdigest()+'  '+k+'\n' for f,k in files.items())
    temp=ZIP.with_suffix('.tmp')
    with zipfile.ZipFile(temp,'w') as archive:
        def add(k,b):
            archive.writestr(zipfile.ZipInfo('language-nca-1.12/'+k),b,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
        for f,k in files.items():add(k,f.read_bytes())
        add('SHA256SUMS',hashes.encode())
    with zipfile.ZipFile(temp) as archive:
        assert archive.testzip() is None
        for f,k in files.items():assert archive.read('language-nca-1.12/'+k)==f.read_bytes()
    temp.replace(ZIP)
    print(len(files)+1,ZIP.stat().st_size,hashlib.sha256(ZIP.read_bytes()).hexdigest())
if __name__=='__main__':build()
