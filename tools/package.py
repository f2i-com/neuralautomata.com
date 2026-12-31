"""Build separate source and upload archives from a checked build."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root=Path(__file__).resolve().parent.parent
dest=root/'release'
dest.mkdir(exist_ok=True)

def archive(name,base,inputs):
    path=dest/('neuralautomata.com-'+name+'.zip')
    files=[]
    for item in inputs:
        entry=base/item
        if not entry.exists():
            raise FileNotFoundError(entry)
        files.extend([entry] if entry.is_file() else sorted(
            p for p in entry.rglob('*') if p.is_file()
            and not {'checks', '__pycache__', 'node_modules', '.venv'}.intersection(p.relative_to(base).parts)
            and not (p.is_relative_to(root/'experiments'/'recall-conversation')
                     and ('dist' in p.parts or p.suffix=='.pt' or p.name in {'trial.js','cells-local.json'}))
        ))
    with ZipFile(path,'w',compression=ZIP_DEFLATED,compresslevel=9) as z:
        for file in files:
            z.write(file,file.relative_to(base).as_posix())
    with ZipFile(path) as z:
        assert z.testzip() is None
        assert all(z.read(f.relative_to(base).as_posix())==f.read_bytes() for f in files)
    print(path.name,len(files),'files,',path.stat().st_size,'bytes')

assert (root/'site'/'index.html').is_file()
archive('upload-ready',root/'site',['.'])
archive('source',root,['README.md','LICENSE','.gitattributes','.gitignore','package.json','package-lock.json','src','public','engine','texture','zipp','tools','experiments'])
