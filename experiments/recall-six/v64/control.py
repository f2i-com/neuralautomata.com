"""Explicit, isolated frozen-writer diagnostic build. Never changes the active player."""
import argparse,hashlib,json,shutil,zipfile
from pathlib import Path
from study import stage,dispatch,SITE,LAB,write,read,sha

def build(destination):
    root=destination.resolve()
    root.mkdir(parents=True,exist_ok=False)
    candidate=root/'candidate'
    stage(candidate)
    lab=candidate/LAB
    original=lab.parent/'v63/recall.bin'
    parent=sha(original)
    if parent!='867be574415e5e6892d1b63d5fe9b1817b31f0b018d5f5bf2d85bc5d6f7176a2':
        raise RuntimeError('Unexpected control writer')
    # Keep the full candidate manifest and reference vectors out of the control.
    selection=next(r for r in read(lab/'writer.json')['candidates'] if r['arm']=='frozen')
    assert selection['sha256']==parent and selection['alpha']==0
    write(lab/'writer.json',dict(experimental=True,parameters=49750400,control=True,sha256=parent,
                                 recipe=dict(base=parent,smoke=False),selection=selection))
    (lab/'writer-reference.json').unlink()
    shutil.copyfile(original,lab/'recall.bin')
    npm=shutil.which('npm.cmd') or shutil.which('npm')
    dispatch(npm,'ci','--offline',cwd=candidate)
    dispatch(npm,'run','build',cwd=candidate)
    package=candidate/'site/downloads/recall-six-four.softn'
    with zipfile.ZipFile(package) as app:
        edition=json.loads(app.read('manifest.json'))['recall']
        assert 'Frozen 6.3 writer' in edition['label'] and edition['arm']=='frozen'
        assert hashlib.sha256(app.read('recall.bin')).hexdigest()==edition['writer']==parent
        assert edition['reader']==sha(SITE/LAB/'parser/reader.json')
        assert json.loads(app.read('permission.json'))==dict(permissions={})
    write(root/'control.json',dict(edition=edition,package=sha(package)))
    shutil.copyfile(package,root/'recall-six-four-frozen.softn')
    print('Control verified',sha(package))

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--out',required=True,type=Path)
    build(cli.parse_args().out)
