"""Package the complete reproducible study. Use the manifest to exclude unrelated local files."""
from pathlib import Path
import hashlib,zipfile,sys
root=Path(__file__).resolve().parent
archive=root/'Language-NCA-2.8.zip'
manifest=root/'checksums.sha256'
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def files():
    return sorted(p for p in root.rglob('*') if p.is_file() and p!=manifest
        and p.suffix not in ('.zip','.tmp','.pyc','.log') and not set(p.relative_to(root).parts)&{'__pycache__','runs','.git'})
def main():
    if '--manifest' in sys.argv:
        manifest.write_text(''.join(digest(p)+'  '+p.relative_to(root).as_posix()+'\n' for p in files()),encoding='utf8',newline='\n')
    rows=[line.split('  ',1) for line in manifest.read_text().splitlines()]
    for sha,path in rows:assert digest(root/path)==sha,path
    with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED) as z:
        for name in [p for h,p in rows]+[manifest.name]:
            meta=zipfile.ZipInfo('Language-NCA-2.8/'+name,date_time=(2027,1,2,0,0,0))
            meta.create_system=3
            meta.external_attr=0o100644<<16
            z.writestr(meta,(root/name).read_bytes(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    print(archive.name,len(rows)+1,'files',archive.stat().st_size,digest(archive))
if __name__=='__main__':main()
