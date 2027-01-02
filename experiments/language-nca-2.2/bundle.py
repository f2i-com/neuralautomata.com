"""Create a deterministic archive without caches, training checkpoints or other experiments."""
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
import subprocess,sys,tempfile
from verify import ROOT,digest,verify
def files(directory):
    for p in sorted(directory.iterdir()):
        if p.is_symlink():raise ValueError(p)
        if p.name=='coordinator-key.json':continue
        if p.name=='__pycache__' or p.name=='runs' or p.name=='checksums.sha256':continue
        if p.is_dir():yield from files(p)
        elif p.suffix not in ('.zip','.pyc','.tmp'):yield p.relative_to(ROOT).as_posix()
def bundle():
    verify(False)
    paths=list(files(ROOT))
    assert all(Path(f).suffix in '.woff2 .txt .md .wasm .svg .png .js .py .json .gz .template .cjs .html .css .bin'.split() or f in ('.gitignore','LICENSE') for f in paths)
    (ROOT/'checksums.sha256').write_text(''.join(digest(f)+'  '+f+'\n' for f in paths),encoding='utf8',newline='\n')
    paths.append('checksums.sha256')
    out=ROOT/'Language-NCA-2.2.zip'
    with ZipFile(out,'w') as z:
        for s in sorted(paths):
            entry=ZipInfo('language-nca-2.2/'+s,(2027,1,2,0,0,0))
            entry.create_system=3
            entry.external_attr=0o100644<<16
            z.writestr(entry,(ROOT/s).read_bytes(),compress_type=ZIP_DEFLATED,compresslevel=8)
    with tempfile.TemporaryDirectory() as tmp, ZipFile(out) as z:
        assert z.testzip() is None and len(z.namelist())==len(paths)
        z.extractall(tmp)
        copy=Path(tmp)/'language-nca-2.2'
        subprocess.run([sys.executable,'-B','-X','utf8','verify.py','--test'],cwd=copy,check=True)
        if '--browser' in sys.argv:
            subprocess.run([sys.executable,'-B','-X','utf8',str(ROOT/'test_study.py'),str(copy)],cwd=ROOT,check=True)
    print(out.name,len(paths),'files',out.stat().st_size,'bytes',digest(out))
if __name__=='__main__':bundle()
